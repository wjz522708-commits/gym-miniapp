// 模式判断集中在这里，页面不要直接读 config/mode。
const config = require('../config/mode');

const REVIEW = 'review';
const FULL = 'full';

function mode() {
    return config.MODE === REVIEW ? REVIEW : FULL;
}

// 个人主体审核版：无价格、无交易入口
function isReview() {
    return mode() === REVIEW;
}

// 完整商业版：价格、收银台、订单、支付链路
function isFull() {
    return mode() === FULL;
}

// 审核演示登录：假的短信通道 + 本机数据层
function demoLogin() {
    return isReview() && config.DEMO_LOGIN !== false;
}

// 演示登录时数据不进云端，避免用假 uid 触发 RLS 拒绝
function useDemoCloud() {
    return demoLogin();
}

// 是否展示价格与购买入口
function showTrade() {
    return !isReview();
}

// 演示账号登录用的固定验证码（任意 6 位数字也放行，这个只是提示文案用）
function demoCode() {
    return '123456';
}

module.exports = {
    mode,
    isReview,
    isFull,
    demoLogin,
    useDemoCloud,
    showTrade,
    demoCode,
};
