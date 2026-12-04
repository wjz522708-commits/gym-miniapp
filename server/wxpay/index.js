'use strict';

// 微信支付网关：小程序只调这里，商户密钥与证书全部留在服务端。
//
// 启动示例：
//   WX_APPID=wx1234567890abcdef \
//   WX_APPSECRET=小程序 AppSecret \
//   WX_MCHID=1900000001 \
//   WX_SERIAL_NO=商户证书序列号 \
//   WX_PRIVATE_KEY_PATH=./cert/apiclient_key.pem \
//   WX_APIV3_KEY=32位APIv3密钥 \
//   WX_NOTIFY_URL=https://你的域名/notify \
//   GATEWAY_TOKEN=换一个随机串 \
//   node index.js
//
// 小程序侧把 utils/pay-config.js 的 PAY_ENDPOINT 指到这里，PAY_ENABLED 改 true。
// 注意：小程序只能请求已在「开发管理-服务器域名」备案过的 https 域名。

const http = require('http');
const fs = require('fs');
const path = require('path');
const { createClient } = require('./lib/wxpay');
const { loadEnvFile } = require('./lib/env');
const plans = require('./lib/plans');

// 支持同目录的 .env：不用记一堆环境变量，填好文件直接 node index.js
loadEnvFile(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 3100);
const TOKEN = process.env.GATEWAY_TOKEN || '';
const LEDGER_PATH = process.env.LEDGER_PATH || path.join(__dirname, 'data', 'paid.json');

function readPrivateKey() {
    if (process.env.WX_PRIVATE_KEY) {
        return String(process.env.WX_PRIVATE_KEY).replace(/\\n/g, '\n');
    }
    const file = process.env.WX_PRIVATE_KEY_PATH;
    if (!file) return '';
    try {
        return fs.readFileSync(file, 'utf8');
    } catch (error) {
        console.error('[wxpay] 读不到商户私钥:', error.message);
        return '';
    }
}

const client = createClient({
    appid: process.env.WX_APPID || '',
    appsecret: process.env.WX_APPSECRET || '',
    mchid: process.env.WX_MCHID || '',
    serialNo: process.env.WX_SERIAL_NO || '',
    privateKey: readPrivateKey(),
    apiV3Key: process.env.WX_APIV3_KEY || '',
    notifyUrl: process.env.WX_NOTIFY_URL || '',
});

/* ---------- 已支付台账：回调落盘，查单时兜底 ---------- */

function readLedger() {
    try {
        return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
    } catch (error) {
        return {};
    }
}

function writeLedger(ledger) {
    fs.mkdirSync(path.dirname(LEDGER_PATH), { recursive: true });
    const tmp = `${LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2));
    fs.renameSync(tmp, LEDGER_PATH);
}

function markLedger(entry) {
    const ledger = readLedger();
    ledger[entry.outTradeNo] = Object.assign({}, ledger[entry.outTradeNo], entry, { updatedAt: new Date().toISOString() });
    writeLedger(ledger);
    return ledger[entry.outTradeNo];
}

/* ---------- HTTP 基础 ---------- */

function readRawBody(req, limit) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > (limit || 64 * 1024)) {
                reject(new Error('请求体过大'));
                req.destroy();
            }
        });
        req.on('end', () => resolve(raw));
        req.on('error', reject);
    });
}

function reply(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(body),
    });
    res.end(body);
}

function replyWechat(res, status, code, message) {
    reply(res, status, { code: code, message: message });
}

/* ---------- 业务 ---------- */

function tradeNoValid(value) {
    return /^[A-Za-z0-9_-]{8,32}$/.test(String(value || ''));
}

async function handleJsapi(payload) {
    const outTradeNo = String(payload.outTradeNo || '');
    const planCode = String(payload.planCode || '');
    const code = String(payload.code || '');
    if (!tradeNoValid(outTradeNo)) return { status: 400, body: { ok: false, message: '订单号格式不对' } };
    if (!code) return { status: 400, body: { ok: false, message: '缺少登录凭证 code' } };

    const plan = plans.getPlan(planCode);
    if (!plan) return { status: 400, body: { ok: false, message: '套餐不存在' } };

    try {
        const session = await client.code2Session(code);
        const prepayId = await client.jsapiOrder({
            description: `温哥健身-${plan.name}`,
            outTradeNo: outTradeNo,
            amountCents: plan.priceCents,
            openid: session.openid,
            attach: planCode,
            expireMinutes: 15,
        });
        const payParams = client.buildPayParams(prepayId);
        markLedger({ outTradeNo: outTradeNo, planCode: planCode, amountCents: plan.priceCents, status: 'created' });
        return {
            status: 200,
            body: {
                ok: true,
                payParams: payParams,
                amountCents: plan.priceCents,
                planName: plan.name,
            },
        };
    } catch (error) {
        return {
            status: 200,
            body: { ok: false, code: error.code || 'WXPAY_ERROR', message: error.message || '下单失败' },
        };
    }
}

async function handleQuery(outTradeNo) {
    if (!tradeNoValid(outTradeNo)) return { status: 400, body: { ok: false, message: '订单号格式不对' } };
    try {
        const result = await client.queryOrder(outTradeNo);
        if (result.tradeState === 'SUCCESS') {
            markLedger({
                outTradeNo: outTradeNo,
                transactionId: result.transactionId,
                amountCents: result.amountCents,
                status: 'paid',
                paidAt: result.successTime || new Date().toISOString(),
            });
        }
        return {
            status: 200,
            body: {
                ok: true,
                tradeState: result.tradeState,
                tradeStateDesc: result.tradeStateDesc,
                transactionId: result.transactionId,
                amountCents: result.amountCents,
            },
        };
    } catch (error) {
        // 查单失败时用台账兜底，避免回调已到但查询接口抖动导致误判
        const ledger = readLedger()[outTradeNo];
        if (ledger && ledger.status === 'paid') {
            return {
                status: 200,
                body: {
                    ok: true,
                    tradeState: 'SUCCESS',
                    transactionId: ledger.transactionId || '',
                    amountCents: ledger.amountCents || 0,
                    fromLedger: true,
                },
            };
        }
        return { status: 200, body: { ok: false, code: error.code || 'WXPAY_ERROR', message: error.message || '查单失败' } };
    }
}

async function handleNotify(req, raw) {
    let result;
    try {
        result = await client.parseNotify(req.headers, raw);
    } catch (error) {
        return { status: 401, body: { code: 'FAIL', message: error.message || '验签失败' } };
    }
    if (result.tradeState === 'SUCCESS') {
        markLedger({
            outTradeNo: result.outTradeNo,
            transactionId: result.transactionId,
            amountCents: result.amountCents,
            status: 'paid',
            paidAt: result.successTime || new Date().toISOString(),
            eventType: result.eventType,
        });
    }
    return { status: 200, body: { code: 'SUCCESS', message: '成功' } };
}

/* ---------- 路由 ---------- */

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname;

    if (req.method === 'GET' && route === '/health') {
        reply(res, 200, {
            ok: true,
            configured: {
                appid: Boolean(process.env.WX_APPID),
                mchid: Boolean(process.env.WX_MCHID),
                serialNo: Boolean(process.env.WX_SERIAL_NO),
                privateKey: Boolean(client.config.privateKey),
                apiV3Key: Boolean(process.env.WX_APIV3_KEY),
                notifyUrl: Boolean(process.env.WX_NOTIFY_URL),
            },
            plans: Object.keys(plans.PLANS),
        });
        return;
    }

    // 回调不带 token：微信不认我们的鉴权头，靠签名验证身份
    if (req.method === 'POST' && route === '/notify') {
        const raw = await readRawBody(req, 256 * 1024);
        const result = await handleNotify(req, raw);
        reply(res, result.status, result.body);
        return;
    }

    if (TOKEN) {
        const auth = String(req.headers.authorization || '');
        if (auth !== `Bearer ${TOKEN}`) {
            reply(res, 401, { ok: false, message: '未授权' });
            return;
        }
    }

    if (req.method === 'POST' && route === '/jsapi') {
        let payload;
        try {
            payload = JSON.parse(await readRawBody(req) || '{}');
        } catch (error) {
            reply(res, 400, { ok: false, message: '请求体不是合法 JSON' });
            return;
        }
        const result = await handleJsapi(payload);
        reply(res, result.status, result.body);
        return;
    }

    if (req.method === 'GET' && route === '/query') {
        const result = await handleQuery(url.searchParams.get('outTradeNo'));
        reply(res, result.status, result.body);
        return;
    }

    reply(res, 404, { ok: false, message: 'Not Found' });
});

if (require.main === module) {
    server.listen(PORT, () => {
        console.log(`wxpay gateway listening on :${PORT}`);
        console.log('已配置：', {
            appid: Boolean(process.env.WX_APPID),
            mchid: Boolean(process.env.WX_MCHID),
            privateKey: Boolean(client.config.privateKey),
            apiV3Key: Boolean(process.env.WX_APIV3_KEY),
        });
    });
}

module.exports = { server, client, handleJsapi, handleQuery, readLedger, LEDGER_PATH };
