'use strict';

// 门店券核销网关：小程序 POST /redeem，这里代调抖音 / 美团官方接口。
//
// 启动：
//   DOUYIN_CLIENT_KEY=xxx DOUYIN_CLIENT_SECRET=xxx DOUYIN_POI_ID=xxx \
//   MEITUAN_APP_KEY=xxx MEITUAN_APP_SECRET=xxx MEITUAN_SESSION=xxx MEITUAN_SHOP_UUID=xxx \
//   GATEWAY_TOKEN=换一个随机串 node index.js
//
// 小程序侧把 utils/voucher.js 的 REDEEM_ENDPOINT 指到 https://你的域名/redeem，
// REDEEM_TOKEN 填 GATEWAY_TOKEN，就能真实核销。
// 注意：小程序只能请求已在「开发管理-服务器域名」里备案过的 https 域名。

const http = require('http');
const douyin = require('./providers/douyin');
const meituan = require('./providers/meituan');

const PORT = Number(process.env.PORT || 3000);
const TOKEN = process.env.GATEWAY_TOKEN || '';

// 门店代号 → 各平台的门店标识
const STORES = {
    'gzlg-01': {
        name: '温哥健身（广州理工店）',
        douyinPoiId: process.env.DOUYIN_POI_ID || '',
        meituanShopUuid: process.env.MEITUAN_SHOP_UUID || '',
    },
};

function readBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 64 * 1024) {
                reject(new Error('请求体过大'));
                req.destroy();
            }
        });
        req.on('end', () => {
            try {
                resolve(raw ? JSON.parse(raw) : {});
            } catch (error) {
                reject(new Error('请求体不是合法 JSON'));
            }
        });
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

async function handleRedeem(payload) {
    const platform = String(payload.platform || '');
    const code = String(payload.code || '').trim();
    const store = STORES[String(payload.store || '')];

    if (!store) return { status: 400, body: { ok: false, message: '门店不存在' } };
    if (!code) return { status: 400, body: { ok: false, message: '缺少券码' } };

    try {
        if (platform === 'douyin') {
            const result = await douyin.redeem(code, store.douyinPoiId);
            return {
                status: 200,
                body: {
                    ok: true,
                    platform: 'douyin',
                    couponName: result.couponName,
                    faceCents: result.amountCents,
                    message: result.alreadyVerified ? '这张券之前已核销，已按核销处理' : '核销成功',
                    operator: '抖音来客',
                },
            };
        }
        if (platform === 'meituan') {
            const result = await meituan.redeem(code, store.meituanShopUuid);
            return {
                status: 200,
                body: {
                    ok: true,
                    platform: 'meituan',
                    couponName: result.couponName,
                    faceCents: result.amountCents,
                    message: '核销成功',
                    operator: '美团点评',
                },
            };
        }
        return { status: 400, body: { ok: false, message: `不支持的平台：${platform}` } };
    } catch (error) {
        return { status: 200, body: { ok: false, message: error.message || '核销失败' } };
    }
}

const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];

    if (req.method === 'GET' && url === '/health') {
        reply(res, 200, {
            ok: true,
            platforms: {
                douyin: Boolean(process.env.DOUYIN_CLIENT_KEY && process.env.DOUYIN_POI_ID),
                meituan: Boolean(process.env.MEITUAN_APP_KEY && process.env.MEITUAN_SESSION),
            },
        });
        return;
    }

    if (req.method !== 'POST' || url !== '/redeem') {
        reply(res, 404, { ok: false, message: 'Not Found' });
        return;
    }

    if (TOKEN) {
        const auth = String(req.headers.authorization || '');
        if (auth !== `Bearer ${TOKEN}`) {
            reply(res, 401, { ok: false, message: '未授权' });
            return;
        }
    }

    let payload;
    try {
        payload = await readBody(req);
    } catch (error) {
        reply(res, 400, { ok: false, message: error.message });
        return;
    }

    const result = await handleRedeem(payload);
    reply(res, result.status, result.body);
});

server.listen(PORT, () => {
    console.log(`voucher gateway listening on :${PORT}`);
});
