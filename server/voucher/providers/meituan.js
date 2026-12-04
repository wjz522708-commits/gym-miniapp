'use strict';

// 美团 / 大众点评团购券核销。
// 官方接口：验券准备 POST /router/tuangou/receipt/prepare → 核销 POST /router/tuangou/receipt/consume
// 签名：md5(appSecret + 按 key 升序拼接的 key1value1key2value2... + appSecret)，结果转大写。
// 凭证：每个商家单独授权，app_key + app_secret + session，门店用 open_shop_uuid 区分。

const crypto = require('crypto');
const { form } = require('../lib/http');

const HOST = 'https://openapi.dianping.com';

function sign(params, secret) {
    const raw = Object.keys(params)
        .sort()
        .map((key) => `${key}${params[key]}`)
        .join('');
    return crypto
        .createHash('md5')
        .update(secret + raw + secret, 'utf8')
        .digest('hex')
        .toUpperCase();
}

function baseParams() {
    const appKey = process.env.MEITUAN_APP_KEY;
    const session = process.env.MEITUAN_SESSION;
    const secret = process.env.MEITUAN_APP_SECRET;
    if (!appKey || !secret) throw new Error('缺少 MEITUAN_APP_KEY / MEITUAN_APP_SECRET');
    return {
        app_key: appKey,
        session: session || '',
        timestamp: String(Math.floor(Date.now() / 1000)),
        format: 'json',
        v: '1',
        sign_method: 'md5',
        secret: secret,
    };
}

async function call(path, bizParams) {
    const params = baseParams();
    const secret = params.secret;
    delete params.secret;
    Object.assign(params, bizParams);
    params.sign = sign(params, secret);

    const res = await form(`${HOST}${path}`, params);
    const body = res.body || {};
    if (body.error && body.error.code) {
        throw new Error(`美团接口失败(${body.error.code})：${body.error.msg || body.error.message || ''}`);
    }
    if (body.status === 'ERROR') {
        throw new Error(`美团接口失败：${body.error_msg || body.msg || '未知原因'}`);
    }
    return body;
}

async function prepare(code, shopUuid) {
    if (!shopUuid) throw new Error('缺少美团门店 open_shop_uuid');
    const body = await call('/router/tuangou/receipt/prepare', {
        receipt_code: code,
        open_shop_uuid: shopUuid,
    });
    const deal = body.deal || body.data || {};
    return {
        couponName: deal.deal_title || deal.dealTitle || deal.title || '美团团购券',
        receiptCode: deal.receipt_code || code,
        amountCents: Number(deal.pay_amount || deal.payAmount || 0),
        validUntil: deal.receipt_end_date || deal.receiptEndDate || null,
    };
}

async function consume(code, shopUuid) {
    const body = await call('/router/tuangou/receipt/consume', {
        receipt_code: code,
        open_shop_uuid: shopUuid,
    });
    return body;
}

async function redeem(code, shopUuid) {
    const prepared = await prepare(code, shopUuid);
    await consume(code, shopUuid);
    return {
        couponName: prepared.couponName,
        amountCents: prepared.amountCents,
        alreadyVerified: false,
    };
}

module.exports = { redeem, prepare, consume, sign };
