'use strict';

// 配置自检：填完 .env 先跑这个，六项逐个验，不用等启动失败才发现问题。
//   node check-config.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadEnvFile } = require('./lib/env');

loadEnvFile(path.join(__dirname, '.env'));

const env = process.env;
const rows = [];

function add(name, ok, detail, fix) {
    rows.push({ name: name, ok: ok, detail: detail, fix: ok ? '' : fix });
}

function readPrivateKey() {
    if (env.WX_PRIVATE_KEY) return String(env.WX_PRIVATE_KEY).replace(/\\n/g, '\n');
    const file = env.WX_PRIVATE_KEY_PATH;
    if (!file) return '';
    const full = path.isAbsolute(file) ? file : path.join(__dirname, file);
    try {
        return fs.readFileSync(full, 'utf8');
    } catch (error) {
        return '';
    }
}

/* ---------- 逐项检查 ---------- */

const appid = String(env.WX_APPID || '').trim();
add('WX_APPID 小程序 AppID', /^wx[0-9a-zA-Z]{16}$/.test(appid),
    appid || '(空)',
    '公众平台 → 开发管理 → 开发设置里的 AppID，形如 wx1234567890abcdef；不能用 touristappid');

const appsecret = String(env.WX_APPSECRET || '').trim();
add('WX_APPSECRET 小程序密钥', appsecret.length === 32,
    appsecret ? `${appsecret.slice(0, 4)}****${appsecret.slice(-4)}（${appsecret.length} 位）` : '(空)',
    '同一页面生成，只显示一次；长度应为 32 位');

const mchid = String(env.WX_MCHID || '').trim();
add('WX_MCHID 商户号', /^\d{8,10}$/.test(mchid),
    mchid || '(空)',
    '商户平台 → 账户中心 → 商户信息里的商户号，纯数字');

const serial = String(env.WX_SERIAL_NO || '').trim();
add('WX_SERIAL_NO 证书序列号', /^[0-9A-Fa-f]{16,64}$/.test(serial),
    serial ? `${serial.slice(0, 8)}…` : '(空)',
    '商户平台 → API 安全 → 申请 API 证书后，证书详情里可见（不是平台证书序列号）');

const privateKey = readPrivateKey();
let keyOk = false;
let keyDetail = '(空)';
if (privateKey) {
    try {
        crypto.createPrivateKey(privateKey);
        keyOk = /BEGIN (RSA )?PRIVATE KEY/.test(privateKey);
        keyDetail = keyOk ? '可解析的 RSA 私钥' : '内容不是 PKCS#8 私钥';
    } catch (error) {
        keyDetail = `解析失败：${error.message}`;
    }
}
add('WX_PRIVATE_KEY_PATH 商户私钥', keyOk, keyDetail,
    '把 apiclient_key.pem 放到 cert/ 目录，.env 里写 ./cert/apiclient_key.pem');

const apiV3Key = String(env.WX_APIV3_KEY || '').trim();
add('WX_APIV3_KEY APIv3 密钥', apiV3Key.length === 32,
    apiV3Key ? `${apiV3Key.slice(0, 4)}****（${apiV3Key.length} 位）` : '(空)',
    '商户平台 → API 安全 → 设置 APIv3 密钥，必须是 32 位；回调解密要用');

const notifyUrl = String(env.WX_NOTIFY_URL || '').trim();
add('WX_NOTIFY_URL 回调地址', /^https:\/\/[^\s]+$/.test(notifyUrl),
    notifyUrl || '(空)',
    '必须公网可访问的 https，例如 https://gym.example.com/notify');

const token = String(env.GATEWAY_TOKEN || '').trim();
add('GATEWAY_TOKEN 网关令牌', token.length >= 16,
    token ? `${token.slice(0, 6)}…（${token.length} 位）` : '(空)',
    '自己生成一串随机字符，同时填到小程序 utils/pay-config.js 的 PAY_TOKEN');

/* ---------- 输出 ---------- */

const nameWidth = 26;
console.log('\n微信支付配置自检\n' + '='.repeat(58));
rows.forEach((row) => {
    const mark = row.ok ? '✓' : '✗';
    const name = row.name + ' '.repeat(Math.max(0, nameWidth - row.name.length));
    console.log(`${mark} ${name} ${row.detail}`);
    if (!row.ok) console.log(`  → ${row.fix}`);
});
console.log('='.repeat(58));

const failed = rows.filter((row) => !row.ok);
if (failed.length === 0) {
    console.log('全部就绪，可以 node index.js 启动网关。');
    process.exit(0);
}
console.log(`还差 ${failed.length} 项，补齐后再启动。`);
process.exit(1);
