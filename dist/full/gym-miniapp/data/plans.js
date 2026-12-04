// 会员套餐：价格为演示数据，正式运营前替换成门店实际价格。
const PLANS = [
    {
        code: 'trial1',
        title: '【新人专享】1 日体验卡',
        name: '1 日体验卡',
        short: '体验卡',
        days: 1,
        price: 9.9,
        origin: 15.8,
        unit: '天',
        tag: '新人专享',
        desc: '第一次来，先练一天看看',
        perks: ['24 小时不限次入场', '全部器械免费使用', '首次进店有人带练'],
    },
    {
        code: 'day',
        title: '单日卡',
        name: '单日卡',
        short: '天卡',
        days: 1,
        price: 15.8,
        origin: 0,
        unit: '天',
        tag: '',
        desc: '临时来一次，当天有效',
        perks: ['24 小时不限次入场', '全部器械免费使用'],
    },
    {
        code: 'newmonth',
        title: '【新人专享】月卡 30 天',
        name: '新人月卡 30 天',
        short: '天卡',
        days: 30,
        price: 99,
        origin: 159,
        unit: '天',
        tag: '新人专享',
        desc: '首月尝鲜价，比单日卡划算得多',
        perks: ['24 小时不限次入场', '全部器械免费使用', '训练计划与动作库'],
    },
    {
        code: 'month',
        title: '月卡 30 天',
        name: '月卡 30 天',
        short: '天卡',
        days: 30,
        price: 159,
        origin: 199,
        unit: '天',
        tag: '',
        desc: '先练一个月，看看能不能坚持',
        perks: ['24 小时不限次入场', '全部器械免费使用', '训练计划与动作库'],
    },
    {
        code: 'quarter',
        title: '季卡 90 天',
        name: '季卡 90 天',
        short: '季卡',
        days: 90,
        price: 399,
        origin: 477,
        unit: '天',
        tag: '最多人买',
        desc: '性价比明显高于单月，适合养成习惯',
        perks: ['24 小时不限次入场', '全部器械免费使用', '训练计划与动作库', '每月 1 次体测'],
    },
    {
        code: 'year',
        title: '年卡 365 天',
        name: '年卡 365 天',
        short: '年卡',
        days: 365,
        price: 1199,
        origin: 1908,
        unit: '天',
        tag: '最划算',
        desc: '长期练下去，单天成本最低',
        perks: ['24 小时不限次入场', '全部器械免费使用', '训练计划与动作库', '每月 1 次体测', '私教体验课 2 节'],
    },
];

function planByCode(code) {
    return PLANS.filter((item) => item.code === code)[0] || null;
}

// 首页横向卡片只展示前三档
function featuredPlans() {
    return PLANS.slice(0, 3);
}

function priceText(value) {
    return Number(value).toFixed(2);
}

function perDayText(plan) {
    if (!plan || !plan.days) return '';
    return `日均 ${(plan.price / plan.days).toFixed(plan.days === 1 ? 2 : 1)} 元`;
}

module.exports = { PLANS, planByCode, featuredPlans, priceText, perDayText };
