'use strict';

// 微信支付 APIv3 签名：商户私钥 RSA-SHA256，Authorization 头按官方拼装。
// 文档：https://pay.weixin.qq.com/wiki/doc/apiv3/wechatpay/wechatpay4_0.shtml
const crypto = require('crypto');

function nonceStr() {
    return crypto.randomBytes(16).toString('hex');
}

// 待签名串：方法\nURL\n时间戳\n随机串\n请求体\n（GET 请求体为空字符串，但换行不能少）
function buildMessage(method, urlPath, timestamp, nonce, body) {
    return `${String(method).toUpperCase()}\n${urlPath}\n${timestamp}\n${nonce}\n${body || ''}\n`;
}

function signWithPrivateKey(message, privateKey) {
    return crypto.createSign('RSA-SHA256').update(message).sign(privateKey, 'base64');
}

// 构造 Authorization 头
function authorization(options) {
    const method = String(options.method || 'GET').toUpperCase();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = options.nonce || nonceStr();
    const message = buildMessage(method, options.urlPath, timestamp, nonce, options.body);
    const signature = signWithPrivateKey(message, options.privateKey);
    return 'WECHATPAY2-SHA256-RSA2048 '
        + `mchid="${options.mchid}",`
        + `nonce_str="${nonce}",`
        + `signature="${signature}",`
        + `timestamp="${timestamp}",`
        + `serial_no="${options.serialNo}"`;
}

// 小程序调起支付的 paySign：appId\ntimeStamp\nnonceStr\npackage\n
function paySign(appid, timestamp, nonce, pkg, privateKey) {
    const message = `${appid}\n${timestamp}\n${nonce}\n${pkg}\n`;
    return signWithPrivateKey(message, privateKey);
}

// 回调验签：timestamp\nnonce\nbody\n，用微信支付平台证书公钥验证
function verifySignature(options) {
    const message = `${options.timestamp}\n${options.nonce}\n${options.body}\n`;
    try {
        return crypto.createVerify('RSA-SHA256')
            .update(message)
            .verify(options.publicKey, options.signature, 'base64');
    } catch (error) {
        return false;
    }
}

module.exports = { nonceStr, buildMessage, signWithPrivateKey, authorization, paySign, verifySignature };
