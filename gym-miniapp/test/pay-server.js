// 微信支付服务端单测：v3 签名、paySign、回调解密验签、下单/查单参数。
// 用本地生成的 RSA 密钥对模拟商户私钥与平台证书，不发真实网络请求。
const assert = require('assert');
const crypto = require('crypto');

const sign = require('../../server/wxpay/lib/sign');
const { decryptResource, encryptResource } = require('../../server/wxpay/lib/crypto');
const { createClient } = require('../../server/wxpay/lib/wxpay');
const plans = require('../../server/wxpay/lib/plans');

const results = [];
function check(name, fn) {
    try {
        fn();
        results.push({ name: name, ok: true });
        console.log('[PASS]', name);
    } catch (error) {
        results.push({ name: name, ok: false, message: error.message });
        console.log('[FAIL]', name, '->', error.message);
    }
}

/* ---------- 密钥与配置 ---------- */

const merchant = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const platform = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const API_V3_KEY = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6'; // 32 位
const SERIAL = 'MCH-SERIAL-0001';
const PLATFORM_SERIAL = 'PLATFORM-SERIAL-0001';

const calls = [];
let certServed = false;

const transport = async (url, payload, headers, method) => {
    calls.push({ url: url, payload: payload, headers: headers, method: method });
    if (url.indexOf('/sns/jscode2session') >= 0) {
        return { status: 200, body: { openid: 'o-test-openid', session_key: 'sk' } };
    }
    if (url.indexOf('/v3/certificates') >= 0) {
        certServed = true;
        return {
            status: 200,
            body: {
                data: [{
                    serial_no: PLATFORM_SERIAL,
                    encrypt_certificate: encryptResource(API_V3_KEY, { public_key: platform.publicKey }, 'certificate', '123456789012'),
                }],
            },
        };
    }
    if (url.indexOf('/v3/pay/transactions/jsapi') >= 0) {
        return { status: 200, body: { prepay_id: 'wx-prepay-0001' } };
    }
    if (/\/close$/.test(url)) {
        return { status: 204, body: null };
    }
    if (url.indexOf('/v3/pay/transactions/out-trade-no/') >= 0) {
        return {
            status: 200,
            body: {
                trade_state: 'SUCCESS',
                trade_state_desc: '支付成功',
                transaction_id: '4200001234567890',
                out_trade_no: 'WT20261203220000000001',
                amount: { total: 9900 },
                payer: { openid: 'o-test-openid' },
                success_time: '2026-12-03T22:10:00+08:00',
            },
        };
    }
    return { status: 404, body: { message: 'not found' } };
};

const client = createClient({
    appid: 'wxtestappid123456',
    appsecret: 'test-secret',
    mchid: '1900000001',
    serialNo: SERIAL,
    privateKey: merchant.privateKey,
    apiV3Key: API_V3_KEY,
    notifyUrl: 'https://pay.test/notify',
}, { transport: transport });

/* ---------- 签名 ---------- */

check('待签名串格式符合官方要求', () => {
    const message = sign.buildMessage('POST', '/v3/pay/transactions/jsapi', '1700000000', 'abc', '{"a":1}');
    assert.strictEqual(message, 'POST\n/v3/pay/transactions/jsapi\n1700000000\nabc\n{"a":1}\n');
});

check('GET 请求签名串末尾换行保留', () => {
    const message = sign.buildMessage('GET', '/v3/certificates', '1700000000', 'abc', '');
    assert.strictEqual(message, 'GET\n/v3/certificates\n1700000000\nabc\n\n');
});

check('Authorization 头结构正确且可验签', () => {
    const header = sign.authorization({
        mchid: '1900000001',
        serialNo: SERIAL,
        privateKey: merchant.privateKey,
        method: 'POST',
        urlPath: '/v3/pay/transactions/jsapi',
        body: '{"x":1}',
        nonce: 'fixednonce',
    });
    assert.ok(header.indexOf('WECHATPAY2-SHA256-RSA2048 ') === 0, header);
    const parts = {};
    header.replace('WECHATPAY2-SHA256-RSA2048 ', '').split(',').forEach((pair) => {
        const kv = pair.split('=');
        parts[kv[0]] = kv[1].replace(/"/g, '');
    });
    assert.strictEqual(parts.mchid, '1900000001');
    assert.strictEqual(parts.serial_no, SERIAL);
    assert.strictEqual(parts.nonce_str, 'fixednonce');
    const message = sign.buildMessage('POST', '/v3/pay/transactions/jsapi', parts.timestamp, 'fixednonce', '{"x":1}');
    const ok = crypto.createVerify('RSA-SHA256').update(message).verify(merchant.publicKey, parts.signature, 'base64');
    assert.ok(ok, '签名应能用商户公钥验证通过');
});

check('paySign 可被微信侧公钥验证', () => {
    const timestamp = '1700000000';
    const nonce = 'nonce123';
    const pkg = 'prepay_id=wx-prepay-0001';
    const paySign = sign.paySign('wxtestappid123456', timestamp, nonce, pkg, merchant.privateKey);
    const message = `wxtestappid123456\n${timestamp}\n${nonce}\n${pkg}\n`;
    assert.ok(crypto.createVerify('RSA-SHA256').update(message).verify(merchant.publicKey, paySign, 'base64'));
});

/* ---------- 回调解密 ---------- */

check('AES-256-GCM 解密还原明文', () => {
    const plain = { out_trade_no: 'WT20261203220000000001', trade_state: 'SUCCESS', transaction_id: '4200001234567890' };
    const resource = encryptResource(API_V3_KEY, plain, 'transaction', 'abcdef123456');
    const back = decryptResource(API_V3_KEY, resource);
    assert.deepStrictEqual(back, plain);
});

check('密钥长度不对时明确报错', () => {
    assert.throws(() => decryptResource('short', { ciphertext: 'AAAA', nonce: '123456789012', associated_data: '' }), /32 位/);
});

/* ---------- 价格表 ---------- */

check('金额由服务端价格表决定', () => {
    assert.strictEqual(plans.amountOf('trial1'), 990);
    assert.strictEqual(plans.amountOf('month'), 15900);
    assert.strictEqual(plans.amountOf('year'), 119900);
    assert.strictEqual(plans.amountOf('不存在的套餐'), 0);
});

/* ---------- 客户端能力 ---------- */

(async () => {
    const session = await client.code2Session('mock-code');
    check('code 换 openid 成功', () => {
        assert.strictEqual(session.openid, 'o-test-openid');
        const call = calls.filter((item) => item.url.indexOf('jscode2session') >= 0)[0];
        assert.ok(call.url.indexOf('appid=wxtestappid123456') >= 0, call.url);
        assert.ok(call.url.indexOf('js_code=mock-code') >= 0, call.url);
    });

    const prepayId = await client.jsapiOrder({
        description: '温哥健身-新人月卡 30 天',
        outTradeNo: 'WT20261203220000000001',
        amountCents: 9900,
        openid: session.openid,
        attach: 'newmonth',
        expireMinutes: 15,
    });
    check('JSAPI 下单返回 prepay_id', () => assert.strictEqual(prepayId, 'wx-prepay-0001'));

    check('下单请求带 Authorization 且金额单位为分', () => {
        const call = calls.filter((item) => item.url.indexOf('/v3/pay/transactions/jsapi') >= 0)[0];
        assert.ok(call.headers.authorization.indexOf('WECHATPAY2-SHA256-RSA2048') === 0);
        assert.strictEqual(call.payload.amount.total, 9900);
        assert.strictEqual(call.payload.amount.currency, 'CNY');
        assert.strictEqual(call.payload.payer.openid, 'o-test-openid');
        assert.strictEqual(call.payload.notify_url, 'https://pay.test/notify');
        assert.ok(call.payload.time_expire, '应带 15 分钟过期时间');
    });

    const params = client.buildPayParams(prepayId);
    check('支付参数齐全且签名可验证', () => {
        assert.strictEqual(params.signType, 'RSA');
        assert.strictEqual(params.package, 'prepay_id=wx-prepay-0001');
        assert.ok(/^\d{10}$/.test(params.timeStamp));
        const message = `wxtestappid123456\n${params.timeStamp}\n${params.nonceStr}\n${params.package}\n`;
        assert.ok(crypto.createVerify('RSA-SHA256').update(message).verify(merchant.publicKey, params.paySign, 'base64'));
    });

    const query = await client.queryOrder('WT20261203220000000001');
    check('查单解析出交易状态', () => {
        assert.strictEqual(query.tradeState, 'SUCCESS');
        assert.strictEqual(query.transactionId, '4200001234567890');
        assert.strictEqual(query.amountCents, 9900);
    });

    await client.closeOrder('WT20261203220000000001');
    check('关单请求路径与参数正确', () => {
        const call = calls.filter((item) => /\/close$/.test(item.url))[0];
        assert.ok(call.url.indexOf('/v3/pay/transactions/out-trade-no/WT20261203220000000001/close') >= 0, call.url);
        assert.strictEqual(call.payload.mchid, '1900000001');
    });

    /* ---------- 回调 ---------- */

    const notifyBody = JSON.stringify({
        id: 'EV-20261203',
        event_type: 'TRANSACTION.SUCCESS',
        resource_type: 'encrypt-resource',
        resource: encryptResource(API_V3_KEY, {
            out_trade_no: 'WT20261203220000000001',
            trade_state: 'SUCCESS',
            transaction_id: '4200001234567890',
            amount: { total: 9900 },
            success_time: '2026-12-03T22:10:00+08:00',
        }, 'transaction', 'notifynonce01'),
    });
    const notifyTs = '1700000001';
    const notifyNonce = 'notifynonce02';
    const notifySignature = crypto.createSign('RSA-SHA256')
        .update(`${notifyTs}\n${notifyNonce}\n${notifyBody}\n`)
        .sign(platform.privateKey, 'base64');

    const parsed = await client.parseNotify({
        'wechatpay-serial': PLATFORM_SERIAL,
        'wechatpay-timestamp': notifyTs,
        'wechatpay-nonce': notifyNonce,
        'wechatpay-signature': notifySignature,
    }, notifyBody);
    check('回调验签通过并解出支付结果', () => {
        assert.ok(certServed, '应先拉平台证书');
        assert.strictEqual(parsed.tradeState, 'SUCCESS');
        assert.strictEqual(parsed.outTradeNo, 'WT20261203220000000001');
        assert.strictEqual(parsed.transactionId, '4200001234567890');
        assert.strictEqual(parsed.amountCents, 9900);
    });

    const badSignature = await client.parseNotify({
        'wechatpay-serial': PLATFORM_SERIAL,
        'wechatpay-timestamp': notifyTs,
        'wechatpay-nonce': notifyNonce,
        'wechatpay-signature': 'ZmFrZQ==',
    }, notifyBody).then(() => null).catch((error) => error);
    check('回调签名不对时拒绝', () => {
        assert.ok(badSignature && /验签失败/.test(badSignature.message), badSignature && badSignature.message);
    });

    const unknownCert = await client.parseNotify({
        'wechatpay-serial': 'UNKNOWN-SERIAL',
        'wechatpay-timestamp': notifyTs,
        'wechatpay-nonce': notifyNonce,
        'wechatpay-signature': notifySignature,
    }, notifyBody).then(() => null).catch((error) => error);
    check('证书序列号不认识时拒绝', () => {
        assert.ok(unknownCert && /证书/.test(unknownCert.message), unknownCert && unknownCert.message);
    });

    const missingConfig = createClient({}, { transport: transport });
    const configError = await missingConfig.queryOrder('WT20261203220000000001').then(() => null).catch((error) => error);
    check('缺配置时给出明确错误', () => {
        assert.ok(configError && configError.code === 'WXPAY_CONFIG_MISSING', configError && configError.code);
        assert.ok(/缺少配置/.test(configError.message), configError.message);
    });

    const failed = results.filter((item) => !item.ok);
    console.log('\n服务端支付测试：', results.length, '通过:', results.length - failed.length, '失败:', failed.length);
    process.exit(failed.length > 0 ? 1 : 0);
})();
