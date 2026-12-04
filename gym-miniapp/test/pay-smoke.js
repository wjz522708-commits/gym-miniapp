// 网关冒烟测试：用假凭证把 server/wxpay 真启起来，验证路由、鉴权与参数校验。
// 不会调用微信接口（不带合法 code / 套餐），所以不需要真实商户号。
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const PORT = 3199;
const TOKEN = 'smoke-token-123456';
const SERVER = path.resolve(__dirname, '../../server/wxpay/index.js');
const LEDGER = path.join(__dirname, 'tmp-smoke-ledger.json');

const results = [];
function check(name, ok, detail) {
    results.push({ name: name, ok: Boolean(ok) });
    console.log(ok ? '[PASS]' : '[FAIL]', name, detail === undefined ? '' : '->', typeof detail === 'string' ? detail : JSON.stringify(detail));
}

function request(options, body) {
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: '127.0.0.1',
            port: PORT,
            path: options.path,
            method: options.method || 'GET',
            headers: Object.assign({ 'content-type': 'application/json' }, options.headers || {}),
            timeout: 5000,
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => { raw += chunk; });
            res.on('end', () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(raw);
                } catch (error) {
                    parsed = null;
                }
                resolve({ status: res.statusCode, body: parsed });
            });
        });
        req.on('timeout', () => req.destroy(new Error('超时')));
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

function waitReady(child) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('网关启动超时')), 8000);
        child.stdout.on('data', (chunk) => {
            if (String(chunk).indexOf('listening') >= 0) {
                clearTimeout(timer);
                resolve();
            }
        });
        child.stderr.on('data', (chunk) => {
            const text = String(chunk);
            if (text.trim()) {
                clearTimeout(timer);
                reject(new Error(text.trim()));
            }
        });
        child.on('exit', (code) => {
            clearTimeout(timer);
            reject(new Error('网关提前退出，code=' + code));
        });
    });
}

(async () => {
    const env = Object.assign({}, process.env, {
        PORT: String(PORT),
        GATEWAY_TOKEN: TOKEN,
        WX_APPID: 'wxtestappid123456',
        WX_APPSECRET: 'test-secret',
        WX_MCHID: '1900000001',
        WX_SERIAL_NO: 'TEST-SERIAL',
        WX_APIV3_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
        WX_NOTIFY_URL: 'https://pay.test/notify',
        LEDGER_PATH: LEDGER,
    });

    const child = spawn(process.execPath, [SERVER], { env: env, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
        await waitReady(child);

        const health = await request({ path: '/health' });
        check('网关启动并响应 /health', health.status === 200 && health.body.ok === true, health.status);
        check('/health 正确反映配置齐全', health.body.configured.appid && health.body.configured.mchid && health.body.configured.apiV3Key, health.body.configured);
        check('/health 列出可用套餐', Array.isArray(health.body.plans) && health.body.plans.indexOf('month') >= 0, health.body.plans);

        const noAuth = await request({ path: '/jsapi', method: 'POST' }, { planCode: 'month' });
        check('不带令牌被拒', noAuth.status === 401, noAuth.status);

        const badToken = await request({ path: '/jsapi', method: 'POST', headers: { authorization: 'Bearer wrong' } }, { planCode: 'month' });
        check('令牌不对被拒', badToken.status === 401, badToken.status);

        const auth = { authorization: 'Bearer ' + TOKEN };
        const badPlan = await request({ path: '/jsapi', method: 'POST', headers: auth }, { outTradeNo: 'WT20261203220000000001', planCode: 'nope', code: 'c1' });
        check('套餐不存在被拒', badPlan.status === 400 && String(badPlan.body.message).indexOf('套餐') >= 0, badPlan.body);

        const badTradeNo = await request({ path: '/jsapi', method: 'POST', headers: auth }, { outTradeNo: 'x', planCode: 'month', code: 'c1' });
        check('订单号格式不对被拒', badTradeNo.status === 400 && String(badTradeNo.body.message).indexOf('订单号') >= 0, badTradeNo.body);

        const noCode = await request({ path: '/jsapi', method: 'POST', headers: auth }, { outTradeNo: 'WT20261203220000000001', planCode: 'month' });
        check('缺 code 被拒', noCode.status === 400 && String(noCode.body.message).indexOf('code') >= 0, noCode.body);

        const badQuery = await request({ path: '/query?outTradeNo=bad', headers: auth });
        check('查单订单号非法被拒', badQuery.status === 400, badQuery.status);

        const notFound = await request({ path: '/nope', headers: auth });
        check('未知路由返回 404', notFound.status === 404, notFound.status);
    } catch (error) {
        check('网关冒烟测试执行', false, error.message);
    } finally {
        child.kill();
        if (fs.existsSync(LEDGER)) fs.unlinkSync(LEDGER);
    }

    const failed = results.filter((item) => !item.ok);
    console.log('\n网关冒烟：', results.length, '通过:', results.length - failed.length, '失败:', failed.length);
    process.exit(failed.length > 0 ? 1 : 0);
})();
