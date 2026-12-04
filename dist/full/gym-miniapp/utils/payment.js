// 支付服务：建单、取支付参数、调起微信支付、查单确认、状态流转。
//
// 真实收款需要三件事同时就位，缺一件都收不到钱：
//   1. 小程序绑定真实 AppID（当前工程是 touristappid，游客模式拉不起支付）；
//   2. 微信支付商户号 + APIv3 密钥 + 商户证书（apiclient_key.pem、证书序列号），
//      并且在商户平台把小程序 AppID 与商户号关联、开通 JSAPI 支付；
//   3. 服务端下单接口（server/wxpay）—— 用商户私钥签 APIv3 请求，返回 payParams。
//
// 三项齐备后：utils/pay-config.js 填 PAY_ENDPOINT、PAY_TOKEN，PAY_ENABLED 改 true。
// 在此之前：下单会正常写入订单表，支付环节明确抛 PAY_NOT_READY，绝不伪造成功。

const api = require('./api');
const config = require('./pay-config');
const { formatDateTime } = require('./date');

const PAY_CHANNEL = 'wxpay';

const STATUS_TEXT = {
    pending: '待支付',
    paid: '已支付',
    closed: '已关闭',
    refunded: '已退款',
};

function pad(value, size) {
    let text = String(value);
    while (text.length < size) text = '0' + text;
    return text;
}

// 商户订单号：22 位，字母数字组成，符合 8–32 位且不含非法字符的约束
function buildOutTradeNo() {
    const now = new Date();
    const stamp = [
        now.getFullYear(),
        pad(now.getMonth() + 1, 2),
        pad(now.getDate(), 2),
        pad(now.getHours(), 2),
        pad(now.getMinutes(), 2),
        pad(now.getSeconds(), 2),
    ].join('');
    return 'WT' + stamp + pad(Math.floor(Math.random() * 1000000), 6);
}

function isReady() {
    return Boolean(config.PAY_ENABLED) && String(config.PAY_ENDPOINT || '').trim() !== '';
}

function statusText(status) {
    return STATUS_TEXT[status] || status || '';
}

/* ---------- 错误 ---------- */

function payError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function notReadyError() {
    return payError('PAY_NOT_READY', '微信支付尚未开通');
}

/* ---------- 建单 ---------- */

// 金额、套餐、有效期都落在订单上；服务端会按 planCode 重新算金额，客户端改不了价
async function createOrder(options) {
    const plan = options.plan;
    const payload = {
        out_trade_no: buildOutTradeNo(),
        plan_code: plan.code,
        plan_name: plan.name,
        days: plan.days,
        amount_cents: Math.round(plan.price * 100),
        status: 'pending',
        pay_channel: PAY_CHANNEL,
        start_date: options.start,
        expire_date: options.expires,
        owner_name: options.ownerName || null,
    };
    const result = await api.createOrder(payload);
    if (result.error) {
        return { order: null, error: result.error };
    }
    return { order: result.data, error: null };
}

/* ---------- 网关调用 ---------- */

function gatewayUrl(path) {
    return String(config.PAY_ENDPOINT || '').replace(/\/+$/, '') + path;
}

function callGateway(path, options) {
    return new Promise((resolve, reject) => {
        if (!isReady()) {
            reject(notReadyError());
            return;
        }
        wx.request({
            url: gatewayUrl(path),
            method: (options && options.method) || 'GET',
            data: options && options.data,
            header: {
                'content-type': 'application/json',
                authorization: config.PAY_TOKEN ? `Bearer ${config.PAY_TOKEN}` : '',
            },
            timeout: 15000,
            success: (res) => resolve(res),
            fail: (error) => reject(payError('PAY_NETWORK', (error && error.errMsg) || '网络异常，请重试')),
        });
    });
}

// JSAPI 支付必须有 openid：拿 wx.login 的 code 去服务端换
function loginCode() {
    return new Promise((resolve, reject) => {
        if (typeof wx.login !== 'function') {
            reject(payError('PAY_LOGIN_FAIL', '当前环境不支持微信登录'));
            return;
        }
        wx.login({
            success: (res) => {
                if (res && res.code) {
                    resolve(res.code);
                    return;
                }
                reject(payError('PAY_LOGIN_FAIL', '微信登录态失效，请重进小程序'));
            },
            fail: (error) => reject(payError('PAY_LOGIN_FAIL', (error && error.errMsg) || '微信登录失败')),
        });
    });
}

// 取 wx.requestPayment 需要的参数（timeStamp/nonceStr/package/signType/paySign）
async function fetchPayParams(order) {
    const code = await loginCode();
    const res = await callGateway('/jsapi', {
        method: 'POST',
        data: {
            code: code,
            outTradeNo: order.out_trade_no,
            planCode: order.plan_code,
        },
    });
    const body = (res && res.data) || {};
    if (!res || res.statusCode !== 200 || !body.ok || !body.payParams) {
        throw payError(body.code || 'PAY_ORDER_FAIL', body.message || '下单失败，请稍后重试');
    }
    return body;
}

/* ---------- 支付 ---------- */

function requestPayment(order) {
    if (!isReady()) {
        return Promise.reject(notReadyError());
    }
    return fetchPayParams(order).then((body) => new Promise((resolve, reject) => {
        wx.requestPayment(Object.assign({}, body.payParams, {
            success: () => resolve({ ok: true }),
            fail: (error) => {
                const message = String((error && (error.errMsg || error.message)) || '');
                if (/cancel/i.test(message)) {
                    reject(payError('PAY_CANCELLED', '已取消支付'));
                    return;
                }
                reject(payError('PAY_FAIL', '支付未完成，请重试'));
            },
        }));
    }));
}

/* ---------- 查单 ---------- */

// 查单失败返回 null，让调用方区分「查不到」和「明确没付」
async function queryTrade(outTradeNo) {
    try {
        const res = await callGateway(`/query?outTradeNo=${encodeURIComponent(outTradeNo)}`);
        const body = (res && res.data) || {};
        if (!res || res.statusCode !== 200 || !body.ok) return null;
        return body;
    } catch (error) {
        return null;
    }
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// 支付回调可能比 wx.requestPayment 的 success 稍晚到，这里轮询几次确认
async function confirmPaid(order, options) {
    const attempts = (options && options.attempts) || config.CONFIRM_ATTEMPTS || 3;
    const interval = (options && options.interval) || config.CONFIRM_INTERVAL || 1200;
    let last = null;
    for (let index = 0; index < attempts; index += 1) {
        last = await queryTrade(order.out_trade_no);
        if (last && last.tradeState === 'SUCCESS') {
            return { paid: true, pending: false, transactionId: last.transactionId || '', tradeState: 'SUCCESS' };
        }
        if (last && /^(NOTPAY|CLOSED|REVOKED|PAYERROR)$/.test(last.tradeState)) {
            return { paid: false, pending: false, tradeState: last.tradeState };
        }
        if (index < attempts - 1) await wait(interval);
    }
    return { paid: false, pending: true, tradeState: last ? last.tradeState : '' };
}

/* ---------- 订单状态 ---------- */

function markPaid(orderId, transactionId) {
    return api.updateOrder(orderId, {
        status: 'paid',
        transaction_id: transactionId || null,
        paid_at: new Date().toISOString(),
    });
}

function closeOrder(orderId) {
    return api.updateOrder(orderId, { status: 'closed' });
}

function listOrders() {
    return api.listOrders();
}

function orderView(row) {
    const yuan = ((Number(row.amount_cents) || 0) / 100).toFixed(2);
    return {
        id: row.id,
        tradeNo: row.out_trade_no,
        planName: row.plan_name,
        amountText: yuan,
        status: row.status,
        statusText: statusText(row.status),
        isPaid: row.status === 'paid',
        isPending: row.status === 'pending',
        channel: '微信支付',
        // 数据库存的是 UTC 的 timestamptz，必须转成本地时间再显示，否则会比实际早 8 小时
        createdText: formatDateTime(row.created_at) || '—',
    };
}

module.exports = {
    PAY_CHANNEL,
    isReady,
    statusText,
    buildOutTradeNo,
    createOrder,
    fetchPayParams,
    requestPayment,
    queryTrade,
    confirmPaid,
    markPaid,
    closeOrder,
    listOrders,
    orderView,
    payError,
};
