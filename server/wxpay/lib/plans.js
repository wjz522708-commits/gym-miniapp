'use strict';

// 服务端价格表：金额以服务端为准，客户端传什么都不影响实付金额。
// 改价必须同步改小程序 data/plans.js，两边的 code 与价格要一致。
const PLANS = {
    trial1: { name: '1 日体验卡', days: 1, priceCents: 990 },
    day: { name: '单日卡', days: 1, priceCents: 1580 },
    newmonth: { name: '新人月卡 30 天', days: 30, priceCents: 9900 },
    month: { name: '月卡 30 天', days: 30, priceCents: 15900 },
    quarter: { name: '季卡 90 天', days: 90, priceCents: 39900 },
    year: { name: '年卡 365 天', days: 365, priceCents: 119900 },
};

function getPlan(code) {
    return PLANS[String(code || '')] || null;
}

function amountOf(code) {
    const plan = getPlan(code);
    return plan ? plan.priceCents : 0;
}

module.exports = { PLANS, getPlan, amountOf };
