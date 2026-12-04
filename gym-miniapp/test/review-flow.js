// 审核版（个人主体 / A 方案）验收：不该出现的交易入口一个都不能留，
// 同时保证审核员点得进、看得见、走得通。

const fs = require('fs');
const path = require('path');

const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const runtime = require('./runtime');

const results = [];

function check(name, ok, detail) {
    results.push({ name: name, ok: Boolean(ok), detail: detail });
    const mark = ok ? 'PASS' : 'FAIL';
    console.log(`[${mark}] ${name}${detail === undefined ? '' : '  ->  ' + JSON.stringify(detail)}`);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function hasAction(logs, type, predicate) {
    return logs.some((item) => item.type === type && (!predicate || predicate(item.detail)));
}

function readFile(relative) {
    return fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
}

(async () => {
    wxMock.reset();

    const mode = require('../utils/mode');
    const api = require('../utils/api');

    /* ============ A. 模式开关 ============ */
    console.log('\n===== A. 模式 =====');
    check('当前是审核版', mode.isReview() === true, mode.mode());
    check('审核版开启演示登录', mode.demoLogin() === true);
    check('审核版数据走本机演示层', mode.useDemoCloud() === true);
    check('审核版不展示价格与购买入口', mode.showTrade() === false);

    /* ============ B. 会员卡页 ============ */
    console.log('\n===== B. 会员卡页 =====');
    runtime.createApp();
    const app = global.getApp();
    const member = runtime.createPage('pages/member/member.js');
    member.onShow();
    await sleep(40);
    check('会员卡页标记为审核版', member.data.review === true);
    check('按钮文案是「到店咨询」', member.data.buyText === '到店咨询', member.data.buyText);
    check('套餐仍然可看（名称与天数）', member.data.plans.length >= 5 && member.data.plans[0].days > 0, member.data.plans.length);

    wxMock.take();
    member.handleBuy();
    await sleep(20);
    let logs = wxMock.take();
    check('未登录点咨询会引导去登录', hasAction(logs, 'toast', (d) => d.title.indexOf('登录') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));
    check('未登录不会跳收银台', !hasAction(logs, 'navigateTo'));

    /* ============ C. 演示登录 ============ */
    console.log('\n===== C. 演示登录 =====');
    const panel = runtime.createComponent('components/login-panel/login-panel.js');
    panel.attached();
    check('登录面板标记为演示模式', panel.data.demo === true);

    panel.onPhoneInput({ detail: { value: '13800138000' } });
    await panel.sendCode();
    await sleep(20);
    check('发码提示说明无需短信', panel.data.tip.indexOf('无需短信') >= 0, panel.data.tip);

    panel.onCodeInput({ detail: { value: '654321' } });
    await panel.submit();
    await sleep(30);
    check('任意 6 位数字都能登录', panel.events.some((e) => e.name === 'signedin'), panel.events.map((e) => e.name));
    panel.detached();

    app.resetSession();
    const session = await app.ensureSession();
    check('演示会话已建立', Boolean(session && session.data && session.data.user), session && session.data && session.data.user);

    /* ============ D. 登录后的会员卡页 ============ */
    console.log('\n===== D. 登录后的会员卡页 =====');
    member.onShow();
    await sleep(50);
    check('显示已登录', member.data.signedIn === true);
    check('演示数据里有一张生效中的卡', member.data.membership.active === true, member.data.membership.statusText);
    check('入场记录读得到', member.data.entries.length === 3, member.data.entries.length);
    check('审核版不加载订单列表', member.data.orders.length === 0, member.data.orders.length);

    wxMock.take();
    member.handleBuy();
    await sleep(20);
    logs = wxMock.take();
    check('点咨询弹出到店办理说明', hasAction(logs, 'modal', (d) => d.title.indexOf('到店办理') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));
    const guideModal = logs.filter((l) => l.type === 'modal')[0];
    check('说明里不出现金额', guideModal && String(guideModal.detail.content).indexOf('¥') < 0, guideModal && guideModal.detail.content);
    check('审核版不跳收银台', !hasAction(logs, 'navigateTo'));

    /* ============ E. 收银台与订单页 ============ */
    console.log('\n===== E. 交易页拦截 =====');
    wxMock.take();
    const checkout = runtime.createPage('pages/checkout/checkout.js');
    checkout.onLoad({ plan: 'month', start: '2026-12-03', expires: '2027-01-01' });
    await sleep(20);
    logs = wxMock.take();
    check('收银台不加载套餐', !checkout.data.plan, checkout.data.plan);
    check('收银台给出提示并返回', hasAction(logs, 'toast', (d) => d.title.indexOf('到店办理') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));

    wxMock.take();
    const orders = runtime.createPage('pages/orders/orders.js');
    orders.onShow();
    await sleep(20);
    logs = wxMock.take();
    check('订单页给出提示并返回', hasAction(logs, 'toast', (d) => d.title.indexOf('到店办理') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));
    check('订单页不发起订单查询', orders.data.orders.length === 0, orders.data.orders.length);

    /* ============ F. 个人中心 ============ */
    console.log('\n===== F. 个人中心 =====');
    const profile = runtime.createPage('pages/profile/profile.js');
    profile.onShow();
    await sleep(50);
    const keys = profile.data.entries.map((item) => item.key);
    check('宫格里没有「我的订单」', keys.indexOf('order') < 0, keys);
    check('第一格叫「我的会员卡」', profile.data.entries[0].text === '我的会员卡', profile.data.entries[0].text);
    check('其余入口保留', keys.length === 11, keys.length);

    /* ============ G. 模板静态检查 ============ */
    console.log('\n===== G. 模板里不能漏出价格 =====');
    const memberWxml = readFile('pages/member/member.wxml');
    check('会员卡套餐价格按模式隐藏', memberWxml.indexOf('class="plan-price" wx:if="{{!review}}"') >= 0);
    check('会员卡底部价格按模式隐藏', memberWxml.indexOf('class="buy-price" wx:if="{{!review}}"') >= 0);
    check('订单记录整块按模式隐藏', memberWxml.indexOf('<block wx:if="{{!review}}">') >= 0);

    const homeWxml = readFile('pages/home/home.wxml');
    check('首页套餐价格按模式隐藏', homeWxml.indexOf('class="plan-price" wx:if="{{!review}}"') >= 0);
    check('首页购买按钮按模式换文案', homeWxml.indexOf("review ? '到店咨询'") >= 0);
    check('首次进店弹层价格按模式隐藏', homeWxml.indexOf('class="welcome-price" wx:if="{{!review}}"') >= 0);

    /* ============ 汇总 ============ */
    const failed = results.filter((item) => !item.ok);
    console.log('\n\n================ 审核版汇总 ================');
    console.log('总计:', results.length, '通过:', results.length - failed.length, '失败:', failed.length);
    if (failed.length > 0) {
        console.log('\n失败项:');
        failed.forEach((item) => console.log(' -', item.name, JSON.stringify(item.detail)));
    }
    process.exit(failed.length > 0 ? 1 : 0);
})().catch((error) => {
    console.error('测试异常中断:', error);
    process.exit(2);
});
