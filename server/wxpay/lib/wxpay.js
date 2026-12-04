'use strict';

// 微信支付 APIv3 客户端：换 openid、JSAPI 下单、查单、关单、回调验签解密。
// 所有密钥只存在于服务端环境变量里，绝不下发到小程序。
const http = require('./http');
const sign = require('./sign');
const { decryptResource } = require('./crypto');

const API_BASE = 'https://api.mch.weixin.qq.com';
const SNS_BASE = 'https://api.weixin.qq.com';

function apiError(message, code, status) {
    const error = new Error(message);
    error.code = code || 'WXPAY_ERROR';
    error.status = status || 0;
    return error;
}

function createClient(config, options) {
    const settings = config || {};
    const transport = (options && options.transport) || http.json;
    let certCache = { at: 0, keys: {} };

    function requireKeys() {
        const missing = [];
        ['appid', 'mchid', 'serialNo', 'privateKey', 'apiV3Key'].forEach((key) => {
            if (!settings[key]) missing.push(key);
        });
        if (missing.length > 0) {
            throw apiError(`微信支付缺少配置：${missing.join(', ')}`, 'WXPAY_CONFIG_MISSING');
        }
    }

    async function call(method, urlPath, payload) {
        requireKeys();
        const body = payload ? JSON.stringify(payload) : '';
        const authorization = sign.authorization({
            mchid: settings.mchid,
            serialNo: settings.serialNo,
            privateKey: settings.privateKey,
            method: method,
            urlPath: urlPath,
            body: body,
        });
        const res = await transport(API_BASE + urlPath, payload || null, {
            authorization: authorization,
            'user-agent': settings.userAgent || 'wenge-gym/1.0',
        }, method);
        if (res.status >= 200 && res.status < 300) {
            return res.body || {};
        }
        const detail = res.body || {};
        throw apiError(detail.message || `微信支付返回 ${res.status}`, detail.code || 'WXPAY_HTTP_ERROR', res.status);
    }

    // 用 wx.login 的 code 换 openid（JSAPI 支付必须有 payer.openid）
    async function code2Session(code) {
        if (!settings.appsecret) {
            throw apiError('缺少 appsecret，无法换取 openid', 'WXPAY_CONFIG_MISSING');
        }
        const url = `${SNS_BASE}/sns/jscode2session?appid=${encodeURIComponent(settings.appid)}`
            + `&secret=${encodeURIComponent(settings.appsecret)}`
            + `&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
        const res = await transport(url, null, {}, 'GET');
        const body = res.body || {};
        if (res.status !== 200 || !body.openid) {
            throw apiError(body.errmsg || '换取 openid 失败', body.errcode || 'WXPAY_SESSION_FAILED', res.status);
        }
        return { openid: body.openid, sessionKey: body.session_key || '' };
    }

    async function jsapiOrder(input) {
        const payload = {
            appid: settings.appid,
            mchid: settings.mchid,
            description: String(input.description || '会员卡').slice(0, 127),
            out_trade_no: input.outTradeNo,
            notify_url: settings.notifyUrl,
            amount: { total: Math.round(input.amountCents), currency: 'CNY' },
            payer: { openid: input.openid },
        };
        if (input.attach) payload.attach = String(input.attach).slice(0, 127);
        if (input.expireMinutes) {
            payload.time_expire = new Date(Date.now() + input.expireMinutes * 60000).toISOString();
        }
        const body = await call('POST', '/v3/pay/transactions/jsapi', payload);
        if (!body.prepay_id) {
            throw apiError('下单没有返回 prepay_id', 'WXPAY_NO_PREPAY_ID');
        }
        return body.prepay_id;
    }

    // 小程序 wx.requestPayment 需要的参数
    function buildPayParams(prepayId) {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const nonce = sign.nonceStr();
        const pkg = `prepay_id=${prepayId}`;
        return {
            timeStamp: timestamp,
            nonceStr: nonce,
            package: pkg,
            signType: 'RSA',
            paySign: sign.paySign(settings.appid, timestamp, nonce, pkg, settings.privateKey),
        };
    }

    async function queryOrder(outTradeNo) {
        const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(settings.mchid)}`;
        const body = await call('GET', path, null);
        return {
            tradeState: body.trade_state || '',
            tradeStateDesc: body.trade_state_desc || '',
            transactionId: body.transaction_id || '',
            outTradeNo: body.out_trade_no || outTradeNo,
            amountCents: body.amount ? Number(body.amount.total || 0) : 0,
            payerOpenid: body.payer ? body.payer.openid || '' : '',
            successTime: body.success_time || '',
        };
    }

    async function closeOrder(outTradeNo) {
        const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}/close`;
        await call('POST', path, { mchid: settings.mchid });
        return true;
    }

    // 平台证书：回调验签要用，按 serial 缓存 12 小时
    async function loadPlatformCerts(force) {
        const now = Date.now();
        if (!force && certCache.at && now - certCache.at < 12 * 3600 * 1000) {
            return certCache.keys;
        }
        const body = await call('GET', '/v3/certificates', null);
        const keys = {};
        (body.data || []).forEach((item) => {
            const plain = decryptResource(settings.apiV3Key, item.encrypt_certificate);
            keys[item.serial_no] = plain.public_key || '';
        });
        certCache = { at: now, keys: keys };
        return keys;
    }

    // 回调验签 + 解密，返回支付结果明文
    async function parseNotify(headers, rawBody) {
        requireKeys();
        const serial = String(headers['wechatpay-serial'] || headers['Wechatpay-Serial'] || '');
        const keys = await loadPlatformCerts(false);
        const publicKey = keys[serial];
        if (!publicKey) {
            throw apiError('回调证书序列号不认识', 'WXPAY_UNKNOWN_CERT');
        }
        const ok = sign.verifySignature({
            timestamp: headers['wechatpay-timestamp'],
            nonce: headers['wechatpay-nonce'],
            signature: headers['wechatpay-signature'],
            body: rawBody,
            publicKey: publicKey,
        });
        if (!ok) {
            throw apiError('回调验签失败', 'WXPAY_BAD_SIGNATURE');
        }
        const parsed = JSON.parse(rawBody);
        const resource = decryptResource(settings.apiV3Key, parsed.resource);
        return {
            eventType: parsed.event_type || '',
            tradeState: resource.trade_state || '',
            outTradeNo: resource.out_trade_no || '',
            transactionId: resource.transaction_id || '',
            amountCents: resource.amount ? Number(resource.amount.total || 0) : 0,
            successTime: resource.success_time || '',
            raw: resource,
        };
    }

    return {
        config: settings,
        code2Session,
        jsapiOrder,
        buildPayParams,
        queryOrder,
        closeOrder,
        loadPlatformCerts,
        parseNotify,
    };
}

module.exports = { createClient, apiError, API_BASE, SNS_BASE };
