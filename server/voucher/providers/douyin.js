'use strict';

// 抖音生活服务（抖音来客）团购券核销。
// 官方接口：验券准备 GET /goodlife/v1/fulfilment/certificate/prepare/ → 验券 POST /goodlife/v1/fulfilment/certificate/verify/
// 注意路径结尾的 / 不能省略。
// 凭证：应用级 client_token（client_key + client_secret 换），门店用 poi_id 区分。

const { json, send } = require('../lib/http');

const HOST = 'https://open.douyin.com';
let cachedToken = { value: '', expireAt: 0 };

async function clientToken() {
    if (cachedToken.value && Date.now() < cachedToken.expireAt) return cachedToken.value;
    const clientKey = process.env.DOUYIN_CLIENT_KEY;
    const clientSecret = process.env.DOUYIN_CLIENT_SECRET;
    if (!clientKey || !clientSecret) throw new Error('缺少 DOUYIN_CLIENT_KEY / DOUYIN_CLIENT_SECRET');

    const res = await json(`${HOST}/oauth/client_token/`, {
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: 'client_credential',
    });
    const data = (res.body && res.body.data) || {};
    if (!data.access_token) {
        throw new Error(`抖音 client_token 获取失败：${JSON.stringify(res.body).slice(0, 300)}`);
    }
    const ttl = Number(data.expires_in) || 7200;
    cachedToken = { value: data.access_token, expireAt: Date.now() + Math.max(60, ttl - 300) * 1000 };
    return cachedToken.value;
}

// 准备：拿到 verify_token 和加密券码，这一步不改变券状态
async function prepare(code, poiId) {
    if (!poiId) throw new Error('缺少抖音门店 poi_id');
    const token = await clientToken();
    const query = new URLSearchParams({ poi_id: poiId });
    // 扫到的是二维码短链时走 encrypted_data，手输券码时走 code
    if (/^https?:\/\//i.test(code)) query.set('encrypted_data', code);
    else query.set('code', code);

    const res = await send({
        url: `${HOST}/goodlife/v1/fulfilment/certificate/prepare/?${query.toString()}`,
        method: 'GET',
        headers: { 'access-token': token },
    });
    const data = (res.body && res.body.data) || {};
    if (data.error_code) {
        throw new Error(`抖音验券准备失败(${data.error_code})：${data.description || '券不可用'}`);
    }
    const certificates = data.certificates || [];
    if (!certificates.length) throw new Error('抖音没有返回可用券，可能已核销或已过期');
    const first = certificates[0];
    const sku = first.sku || {};
    return {
        verifyToken: data.verify_token,
        encryptedCode: first.encrypted_code,
        certificateId: first.certificate_id,
        couponName: sku.title || first.title || '抖音团购券',
        validUntil: first.certificate_expire_time || null,
        amountCents: Number(sku.actual_amount || sku.origin_amount || 0),
    };
}

// 核销：result 0 成功，2 / 1208 表示已核销（也算成功，避免重复提交报错）
async function verify(prepared, poiId) {
    if (!prepared || !prepared.verifyToken) throw new Error('缺少 verify_token，请重新验券准备');
    const token = await clientToken();
    const res = await json(
        `${HOST}/goodlife/v1/fulfilment/certificate/verify/`,
        {
            verify_token: prepared.verifyToken,
            poi_id: poiId,
            encrypted_codes: [prepared.encryptedCode],
        },
        { 'access-token': token }
    );
    const data = (res.body && res.body.data) || {};
    if (data.error_code) {
        throw new Error(`抖音核销失败(${data.error_code})：${data.description || '未知原因'}`);
    }
    const results = data.verify_results || [];
    const first = results[0] || {};
    const code = Number(first.result);
    if ([0, 2, 1208].indexOf(code) === -1) {
        throw new Error(`抖音核销未成功(${first.result || '无结果'})：${first.message || ''}`);
    }
    return {
        couponName: prepared.couponName,
        amountCents: prepared.amountCents,
        certificateId: prepared.certificateId,
        alreadyVerified: code !== 0,
    };
}

async function redeem(code, poiId) {
    const prepared = await prepare(code, poiId);
    return verify(prepared, poiId);
}

module.exports = { redeem, prepare, verify, clientToken };
