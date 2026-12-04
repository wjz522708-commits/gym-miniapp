// 新人视角全链路：从首次打开到开卡、入场、体测、训练、预约、退出登录。
// 用内存云模拟登录态，逐个触发页面上每个可点元素对应的方法。

const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const mockCloud = require('./mock-cloud');
mockCloud.install();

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

(async () => {
    mockCloud.reset();
    wxMock.reset();
    const app = runtime.createApp();

    /* ============ A. 未登录首屏 ============ */
    console.log('\n===== A. 新人首次打开（未登录） =====');
    let logs;
    const home = runtime.createPage('pages/home/home.js');
    home.onShow();
    await sleep(30);

    check('首页渲染 3 张推荐卡', home.data.plans.length === 3, home.data.plans.map((p) => p.title));
    check('未登录状态正确', home.data.signedIn === false && home.data.memberName === '未登录');
    check('会员状态为未开通', home.data.membership.active === false && home.data.membership.has === false);
    check('入场码为 6 位数字', /^\d{6}$/.test(home.data.codeHead + home.data.codeTail), home.data.codeHead + home.data.codeTail);
    check('入场码倒计时在 1-60 之间', home.data.codeRemain >= 1 && home.data.codeRemain <= 60, home.data.codeRemain);
    check('底部导航高亮到首页', home.tabBar.data.selected === 0, home.tabBar.data.selected);

    home.goProfile();
    await sleep(10);
    logs = wxMock.take();
    check('首页有进个人中心的入口', hasAction(logs, 'switchTab', (d) => d.url === '/pages/profile/profile'), logs.filter((l) => l.type === 'switchTab').map((l) => l.detail.url));

    /* ---- 首次进店引导 ---- */
    check('首次打开自动弹出进店引导', home.data.showWelcome === true);
    check('引导推荐新人月卡', home.data.welcomePlan.code === 'newmonth' && home.data.welcomePlan.priceText === '99.00', home.data.welcomePlan && home.data.welcomePlan.name);
    check('引导推荐 3 位助教', home.data.welcomeCoaches.length === 3, home.data.welcomeCoaches.map((c) => c.name));
    check('推荐助教带适配理由', home.data.welcomeCoaches.every((c) => Boolean(c.reason)), home.data.welcomeCoaches.map((c) => c.reason));

    home.closeWelcome();
    check('关闭引导后写入已看标记', home.data.showWelcome === false && wxMock.storage.get('welcomeSeen') === 1, wxMock.storage.get('welcomeSeen'));

    home.handleFirstVisit();
    check('「首次进店」可再次打开引导', home.data.showWelcome === true);

    home.welcomeGoCoach({ currentTarget: { dataset: { id: 'c-chenye' } } });
    await sleep(10);
    logs = wxMock.take();
    check('引导里点助教进入详情页', hasAction(logs, 'navigateTo', (d) => d.url.indexOf('/pages/coach/coach?id=c-chenye') >= 0), logs.filter((l) => l.type === 'navigateTo').map((l) => l.detail.url));
    check('跳转后引导已关闭', home.data.showWelcome === false);

    home.handleFirstVisit();
    home.welcomeBuyPlan();
    await sleep(10);
    logs = wxMock.take();
    check('引导里买卡跳到会员卡页并带套餐', wxMock.storage.get('preferPlan') === 'newmonth' && hasAction(logs, 'switchTab', (d) => d.url === '/pages/member/member'), wxMock.storage.get('preferPlan'));

    wxMock.ui.modalAnswers.push(true);
    home.handleGuide();
    await sleep(20);
    logs = wxMock.take();
    check('「到店指引」弹出地址弹窗', hasAction(logs, 'modal', (d) => d.title.indexOf('温哥健身') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));
    check('「到店指引」确认后复制地址', hasAction(logs, 'clipboard'));

    home.handleFace();
    await sleep(10);
    logs = wxMock.take();
    check('「录入人脸」提示到店完成', hasAction(logs, 'toast', (d) => d.title.indexOf('人脸') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));

    home.handleVoucher();
    await sleep(10);
    logs = wxMock.take();
    check('「验券核销」进入核销页', hasAction(logs, 'navigateTo', (d) => d.url === '/pages/voucher/voucher'), logs.filter((l) => l.type === 'navigateTo').map((l) => l.detail.url));

    await home.handleEnter();
    await sleep(20);
    logs = wxMock.take();
    check('未登录点「记录入场」被拦到登录页', hasAction(logs, 'toast') && hasAction(logs, 'switchTab', (d) => d.url === '/pages/profile/profile'));

    home.buyPlan({ currentTarget: { dataset: { code: 'month' } } });
    await sleep(10);
    logs = wxMock.take();
    check('首页买卡把套餐带到会员卡页', wxMock.storage.get('preferPlan') === 'month' && hasAction(logs, 'switchTab', (d) => d.url === '/pages/member/member'), wxMock.storage.get('preferPlan'));

    home.callGym();
    await sleep(10);
    logs = wxMock.take();
    check('「联系门店」发起拨号', hasAction(logs, 'call'));
    home.stopTicker();

    /* ============ A2. 未登录直达深层页面 ============ */
    console.log('\n===== A2. 未登录直达深层页面 =====');
    const exercisesData = require('../data/exercises');
    const trainingsData = require('../data/trainings');
    const anyMove = exercisesData.CATEGORIES[0].moves[0];
    const anyPlan = trainingsData.trainingsByGoal('全部')[0];

    const guestDetail = runtime.createPage('pages/exercise-detail/exercise-detail.js', { query: { id: anyMove.id } });
    await guestDetail.onShow();
    await sleep(10);
    check('未登录进动作详情仍可看内容', guestDetail.data.move && guestDetail.data.move.id === anyMove.id);
    await guestDetail.handleRecord();
    await sleep(10);
    logs = wxMock.take();
    check('未登录记录动作被拦并引导登录', hasAction(logs, 'toast') && hasAction(logs, 'switchTab', (d) => d.url === '/pages/profile/profile'));
    check('未登录不会写入训练记录', mockCloud.state.tables.checkins.length === 0);

    const guestPlan = runtime.createPage('pages/training-detail/training-detail.js', { query: { id: anyPlan.id } });
    await sleep(10);
    await guestPlan.handleStart();
    await sleep(10);
    logs = wxMock.take();
    check('未登录开始训练被拦并引导登录', hasAction(logs, 'toast') && hasAction(logs, 'switchTab', (d) => d.url === '/pages/profile/profile'));
    check('未登录时训练不会开始计时', guestPlan.data.started === false);

    const guestBody = runtime.createPage('pages/body/body.js');
    guestBody.onShow();
    await sleep(20);
    check('未登录进体测页显示去登录', guestBody.data.signedIn === false);
    guestBody.onWeightInput({ detail: { value: '70' } });
    await guestBody.handleSave();
    await sleep(10);
    check('未登录保存体测被拦', hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('登录') >= 0));
    check('未登录不会写入体测', mockCloud.state.tables.body_tests.length === 0);

    /* ============ B. 会员卡（未登录） ============ */
    console.log('\n===== B. 会员卡页（未登录） =====');
    const member = runtime.createPage('pages/member/member.js');
    member.onShow();
    await sleep(30);
    check('首页选的套餐已带到会员卡页', member.data.selectedCode === 'month', member.data.selectedCode);
    check('未登录时会员卡页显示未开通', member.data.membership.has === false && member.data.signedIn === false);
    check('套餐共 6 档', member.data.plans.length === 6, member.data.plans.map((p) => p.name + '¥' + p.priceText));
    check('底部按钮文案为开通', member.data.buyText === (member.data.payReady ? '开通月卡 30 天' : '到店开卡'), member.data.buyText);
    check('底部导航高亮到会员卡', member.tabBar.data.selected === 2, member.tabBar.data.selected);

    member.selectPlan({ currentTarget: { dataset: { code: 'year' } } });
    await sleep(10);
    check('切换套餐后价格与文案更新', member.data.selectedCode === 'year' && member.data.selectedPlan.code === 'year', member.data.selectedPlan && member.data.selectedPlan.name);

    await member.handleBuy();
    await sleep(20);
    logs = wxMock.take();
    check('未登录点「开通」被拦到登录页', hasAction(logs, 'toast') && hasAction(logs, 'switchTab', (d) => d.url === '/pages/profile/profile'));
    check('未登录不会产生订单', mockCloud.state.tables.orders.length === 0, mockCloud.state.tables.orders.length);

    /* ============ C. 个人中心（未登录） ============ */
    console.log('\n===== C. 个人中心（未登录） =====');
    const profile = runtime.createPage('pages/profile/profile.js');
    profile.onShow();
    await sleep(30);
    check('未登录显示「未登录」', profile.data.memberName === '未登录' && profile.data.signedIn === false);
    check('未登录不显示开卡信息', profile.data.cardType === '未开卡');
    check('底部导航高亮到个人中心', profile.tabBar.data.selected === 3, profile.tabBar.data.selected);
    check('未接支付时宫格首项为我的会员卡', profile.data.entries[0].text === '我的会员卡', profile.data.entries[0].text);

    const entries = [
        ['member', 'switchTab', '/pages/member/member'],
        ['order', 'navigateTo', '/pages/orders/orders'],
        ['entries', 'navigateTo', '/pages/entries/entries'],
        ['body', 'navigateTo', '/pages/body/body'],
        ['coach', 'navigateTo', '/pages/coaches/coaches'],
        ['training', 'navigateTo', '/pages/training/training'],
        ['agreement', 'navigateTo', '/pages/agreement/agreement'],
        ['store', 'navigateTo', '/pages/store/store'],
        ['student', 'navigateTo', '/pages/student/student'],
        ['more', 'navigateTo', '/pages/more/more'],
    ];
    for (const [key, type, url] of entries) {
        wxMock.take();
        profile.onTapEntry({ currentTarget: { dataset: { key: key } } });
        await sleep(10);
        logs = wxMock.take();
        check(`个人中心「${key}」跳转正确`, hasAction(logs, type, (d) => d.url === url), logs.filter((l) => l.url).map((l) => l.url));
    }

    // 客服：先给电话与营业时间，确认后才拨号
    wxMock.ui.modalAnswers.push(true);
    wxMock.take();
    profile.onTapEntry({ currentTarget: { dataset: { key: 'service' } } });
    await sleep(20);
    logs = wxMock.take();
    check('「联系客服」先弹电话确认', hasAction(logs, 'modal', (d) => d.title.indexOf('联系客服') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));
    check('「联系客服」确认后拨号', hasAction(logs, 'call'));

    profile.onTapEntry({ currentTarget: { dataset: { key: 'auth' } } });
    await sleep(10);
    check('未登录点「退出登录」改为展开登录框', profile.data.showLogin === true);

    profile.toggleLogin();
    check('登录框可以收起', profile.data.showLogin === false);
    profile.toggleLogin();
    check('登录框可以再次展开', profile.data.showLogin === true);

    /* ============ D. 手机号验证码登录 ============ */
    console.log('\n===== D. 手机号验证码登录 =====');
    const panel = runtime.createComponent('components/login-panel/login-panel.js');
    panel.attached();

    // 打字过程中不能有 setData：任何一次重渲染都会把光标拨回开头
    panel.onPhoneInput({ detail: { value: '138' } });
    check('输入值只记在实例字段', panel.phoneValue === '138' && panel.data.phone === undefined, { value: panel.phoneValue, phone: panel.data.phone });
    check('输入过程中界面状态不变', panel.data.error === '' && panel.data.tip === '' && panel.data.cooldown === false);

    panel.onPhoneFocus();
    check('聚焦只记标记不重渲染', panel.focusedField === 'phone' && panel.data.phone === undefined, panel.focusedField);
    panel.onPhoneBlur();
    check('失焦后清掉聚焦标记', panel.focusedField === '', panel.focusedField);

    await panel.sendCode();
    await sleep(10);
    check('手机号位数不对不能发验证码', panel.data.error.indexOf('11 位') >= 0, panel.data.error);

    panel.onPhoneInput({ detail: { value: '13800138000' } });
    await panel.sendCode();
    await sleep(20);
    check('合法手机号发送成功并进入冷却', panel.data.tip.indexOf('已发送') >= 0 && panel.data.cooldown === true, { tip: panel.data.tip, cooldown: panel.data.cooldown });
    check('发送验证码用的是手机号而非邮箱', mockCloud.state.pending && mockCloud.state.pending.phone === '13800138000', mockCloud.state.pending);

    const sendCalls = mockCloud.state.calls.filter((c) => c.op === 'sendOtp').length;
    await panel.sendCode();
    check('冷却期内不会重复发码', mockCloud.state.calls.filter((c) => c.op === 'sendOtp').length === sendCalls);

    await panel.submit();
    await sleep(10);
    check('没填验证码时提示', panel.data.error.indexOf('验证码') >= 0, panel.data.error);

    panel.onCodeInput({ detail: { value: '000000' } });
    await panel.submit();
    await sleep(10);
    check('验证码错误时提示失败', panel.data.error.indexOf('不正确') >= 0, panel.data.error);
    check('验证码错误不会触发登录', panel.events.length === 0);

    panel.onCodeInput({ detail: { value: '123456' } });
    await panel.submit();
    await sleep(20);
    check('验证码正确触发 signedin', panel.events.some((e) => e.name === 'signedin'), panel.events.map((e) => e.name));
    check('登录后云端 uid 已建立', mockCloud.state.uid === 'user-13800138000', mockCloud.state.uid);
    panel.detached();

    await profile.onSignedIn();
    await sleep(30);
    check('个人中心昵称为脱敏手机号', profile.data.signedIn === true && profile.data.memberName === '138****8000', profile.data.memberName);
    check('个人中心手机号已脱敏展示', profile.data.phoneText === '138****8000', profile.data.phoneText);

    /* ============ E. 开卡（在线支付未开通 -> 到店付款） ============ */
    console.log('\n===== E. 购卡流程 =====');
    const member2 = runtime.createPage('pages/member/member.js');
    member2.onShow();
    await sleep(30);
    check('登录后会员卡页进入已登录态', member2.data.signedIn === true);
    member2.selectPlan({ currentTarget: { dataset: { code: 'month' } } });
    await sleep(10);

    // 未接在线支付：点「开通」只做到店引导，不跳收银台、不出现支付字样
    wxMock.ui.modalAnswers.push(false);
    member2.handleBuy();
    await sleep(20);
    logs = wxMock.take();
    check('未接支付时点开通弹到店引导', hasAction(logs, 'modal', (d) => d.title.indexOf('到店开卡') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));
    check('未接支付时不再跳收银台', !hasAction(logs, 'navigateTo'));
    check('未接支付时按钮文案为到店开卡', member2.data.buyText === '到店开卡', member2.data.buyText);

    // 即使直接进收银台，也只显示到店办理，不出现支付入口
    const offlineCheckout = runtime.createPage('pages/checkout/checkout.js');
    offlineCheckout.onLoad({ plan: 'month', start: '2026-12-03', expires: '2027-01-01' });
    await sleep(30);
    check('无支付模式收银台为到店办理', offlineCheckout.data.offlineMode === true && offlineCheckout.data.payReady === false);
    check('无支付模式仍明码标价', offlineCheckout.data.amountText === '159.00', offlineCheckout.data.amountText);
    await offlineCheckout.pay();
    await sleep(20);
    logs = wxMock.take();
    check('无支付模式不生成订单', (mockCloud.state.tables.orders || []).length === 0, mockCloud.state.tables.orders);
    check('无支付模式不发放会员卡', (mockCloud.state.tables.memberships || []).length === 0, mockCloud.state.tables.memberships);
    check('无支付模式提示到店办理', hasAction(logs, 'modal', (d) => d.title.indexOf('暂不支持在线付款') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));

    // 打桩成「支付已就绪」，验证跳收银台与支付成功后的完整链路
    const payment = require('../utils/payment');
    const realIsReady = payment.isReady;
    const realRequest = payment.requestPayment;
    const realConfirm = payment.confirmPaid;
    payment.isReady = () => true;
    payment.requestPayment = async () => ({ ok: true });
    payment.confirmPaid = async () => ({ paid: true, pending: false, transactionId: 'mock-tx-0001', tradeState: 'SUCCESS' });

    member2.setData({ payReady: true });
    member2.refreshBuyText(member2.data.membership);
    member2.handleBuy();
    await sleep(20);
    logs = wxMock.take();
    const checkoutNav = logs.filter((l) => l.type === 'navigateTo').map((l) => l.detail.url)[0] || '';
    check('支付就绪后点开通跳转收银台', checkoutNav.indexOf('/pages/checkout/checkout') === 0, checkoutNav);
    check('收银台带上套餐与起止日期', /plan=month/.test(checkoutNav) && /start=\d{4}-\d{2}-\d{2}/.test(checkoutNav) && /expires=\d{4}-\d{2}-\d{2}/.test(checkoutNav), checkoutNav);
    check('支付就绪后不再弹到店引导', !hasAction(logs, 'modal'));

    const checkoutQuery = {};
    checkoutNav.split('?')[1].split('&').forEach((pair) => {
        const kv = pair.split('=');
        checkoutQuery[kv[0]] = kv[1];
    });
    const checkout = runtime.createPage('pages/checkout/checkout.js');
    checkout.onLoad(checkoutQuery);
    await sleep(30);
    check('收银台展示金额', checkout.data.amountText === '159.00', checkout.data.amountText);
    check('收银台展示套餐天数', checkout.data.plan.days === 30, checkout.data.plan && checkout.data.plan.days);
    check('收银台展示有效期', /\d+ 月 \d+ 日 至 \d+ 月 \d+ 日/.test(checkout.data.rangeText), checkout.data.rangeText);
    check('支付就绪时退出到店模式', checkout.data.offlineMode === false && checkout.data.payReady === true);

    await checkout.pay();
    await sleep(60);
    logs = wxMock.take();
    const orders = mockCloud.state.tables.orders;
    const memberships = mockCloud.state.tables.memberships;
    check('支付成功生成订单', orders.length === 1, orders.map((o) => ({ no: o.out_trade_no, amount: o.amount_cents, status: o.status })));
    check('订单号 22 位且格式合法', /^[A-Za-z0-9_-]{8,32}$/.test(orders[0].out_trade_no) && orders[0].out_trade_no.length === 22, orders[0].out_trade_no);
    check('订单金额与套餐一致（月卡 159 元）', orders[0].amount_cents === 15900, orders[0].amount_cents);
    check('订单状态为已支付', orders[0].status === 'paid' && orders[0].pay_channel === 'wxpay', orders[0].status);
    check('开卡记录已生成', memberships.length === 1, memberships.map((m) => m.plan_name + ' ' + m.started_at + '~' + m.expires_at));
    check('收银台进入开卡成功态', checkout.data.done === true && checkout.data.doneText.indexOf('月卡 30 天') === 0, checkout.data.doneText);
    check('成功态展示订单号', checkout.data.orderNo === orders[0].out_trade_no, checkout.data.orderNo);
    check('提示文案为支付成功', hasAction(logs, 'toast', (d) => d.title.indexOf('支付成功') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));

    // 回到会员卡页应看到生效中的卡
    member2.onShow();
    await sleep(40);
    check('页面会员状态变为生效中', member2.data.membership.active === true, member2.data.membership.statusText);
    check('开卡后按钮变为续费', member2.data.buyText.indexOf('续费') === 0, member2.data.buyText);
    check('订单记录展示在页面上', member2.data.orders.length === 1 && member2.data.orders[0].amountText === '159.00', member2.data.orders);

    const firstExpire = memberships[0].expires_at;
    member2.handleBuy();
    await sleep(20);
    logs = wxMock.take();
    const renewNav = logs.filter((l) => l.type === 'navigateTo').map((l) => l.detail.url)[0] || '';
    const renewQuery = {};
    renewNav.split('?')[1].split('&').forEach((pair) => {
        const kv = pair.split('=');
        renewQuery[kv[0]] = kv[1];
    });
    const checkout2 = runtime.createPage('pages/checkout/checkout.js');
    checkout2.onLoad(renewQuery);
    await sleep(30);
    await checkout2.pay();
    await sleep(60);
    const memberships2 = mockCloud.state.tables.memberships;
    check('续费生成第二张卡', memberships2.length === 2, memberships2.map((m) => m.started_at + '~' + m.expires_at));
    const nextDay = new Date(new Date(firstExpire + 'T00:00:00').getTime() + 86400000);
    const expectStart = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;
    check('续费从上一张到期次日起算', memberships2.some((m) => m.started_at === expectStart), { expectStart: expectStart, got: memberships2.map((m) => m.started_at) });

    payment.isReady = realIsReady;
    payment.requestPayment = realRequest;
    payment.confirmPaid = realConfirm;

    /* ============ F. 首页入场 ============ */
    console.log('\n===== F. 首页入场码 =====');
    const home2 = runtime.createPage('pages/home/home.js');
    home2.onShow();
    await sleep(30);
    check('登录后首页显示昵称', home2.data.signedIn === true && home2.data.memberName === '138****8000', home2.data.memberName);
    check('首页同步到会员有效期', home2.data.membership.active === true, home2.data.membership.statusText);

    await home2.handleEnter();
    await sleep(30);
    logs = wxMock.take();
    check('有会员时记录入场成功', mockCloud.state.tables.entries.length === 1 && hasAction(logs, 'toast', (d) => d.title === '已记录入场'), mockCloud.state.tables.entries.map((e) => e.gate_name));
    check('入场记录带入场码与门店', mockCloud.state.tables.entries[0].code_digest === home2.data.codeRaw && Boolean(mockCloud.state.tables.entries[0].gate_name), mockCloud.state.tables.entries[0]);
    home2.stopTicker();

    const member3 = runtime.createPage('pages/member/member.js');
    member3.onShow();
    await sleep(30);
    check('会员卡页显示入场记录', member3.data.entries.length === 1, member3.data.entries);
    wxMock.ui.modalAnswers.push(true);
    await member3.handleDeleteEntry({ currentTarget: { dataset: { id: member3.data.entries[0].id } } });
    await sleep(30);
    check('长按删除入场记录生效', mockCloud.state.tables.entries.length === 0, mockCloud.state.tables.entries.length);

    /* ============ G. 体测 ============ */
    console.log('\n===== G. 体测记录 =====');
    const body = runtime.createPage('pages/body/body.js');
    body.onShow();
    await sleep(30);
    check('体测页进入已登录态', body.data.signedIn === true);
    check('体测页初始为空', body.data.history.length === 0 && body.data.latest === null);

    body.toggleForm();
    check('展开录入表单', body.data.formOpen === true);

    body.onWeightInput({ detail: { value: '10' } });
    await body.handleSave();
    await sleep(10);
    logs = wxMock.take();
    check('体重低于 20 被拦', hasAction(logs, 'toast', (d) => d.title.indexOf('20') >= 0), logs.filter((l) => l.type === 'toast').map((l) => l.detail.title));

    body.onWeightInput({ detail: { value: '72.5' } });
    body.onFatInput({ detail: { value: '99' } });
    await body.handleSave();
    await sleep(10);
    logs = wxMock.take();
    check('体脂超范围被拦', hasAction(logs, 'toast', (d) => d.title.indexOf('体脂') >= 0));

    body.onFatInput({ detail: { value: '18.2' } });
    body.onMuscleInput({ detail: { value: '32.4' } });
    body.onNoteInput({ detail: { value: '早上空腹' } });
    body.onDateChange({ detail: { value: '2026-12-03' } });
    await body.handleSave();
    await sleep(30);
    check('体测保存成功', mockCloud.state.tables.body_tests.length === 1, mockCloud.state.tables.body_tests[0]);
    check('保存后表单收起并清空', body.data.formOpen === false && body.data.form.weight === '');
    check('列表出现记录并计算图表', body.data.history.length === 1 && body.data.chart.length === 1, body.data.chart);
    check('最新体重正确', body.data.latest.weight === 72.5, body.data.latest);

    wxMock.ui.modalAnswers.push(true);
    await body.handleDelete({ currentTarget: { dataset: { id: body.data.history[0].id } } });
    await sleep(30);
    check('删除体测记录生效', mockCloud.state.tables.body_tests.length === 0, mockCloud.state.tables.body_tests.length);

    /* ============ H. 动作库 ============ */
    console.log('\n===== H. 动作指导 =====');
    const exercise = runtime.createPage('pages/exercise/exercise.js');
    exercise.onShow();
    await sleep(10);
    check('动作库默认分类有动作', exercise.data.moves.length >= 3, exercise.data.moves.length);
    check('底部导航高亮到动作指导', exercise.tabBar.data.selected === 1, exercise.tabBar.data.selected);

    const secondCat = exercise.data.categories[1].key;
    exercise.switchCat({ currentTarget: { dataset: { key: secondCat } } });
    check('切换分类生效', exercise.data.activeCat === secondCat, exercise.data.activeName);

    exercise.onSearch({ detail: { value: '深蹲' } });
    check('搜索「深蹲」有结果', exercise.data.searching === true && exercise.data.moves.length > 0, exercise.data.moves.map((m) => m.name));
    exercise.onSearch({ detail: { value: '不存在的动作xyz' } });
    check('搜索无结果时列表为空', exercise.data.moves.length === 0, exercise.data.resultCount);
    exercise.clearSearch();
    check('清空搜索回到分类列表', exercise.data.searching === false && exercise.data.keyword === '');

    exercise.goTraining();
    await sleep(10);
    check('「去训练」进入训练计划', hasAction(wxMock.take(), 'navigateTo', (d) => d.url === '/pages/training/training'));

    const moveId = exercise.data.moves[0].id;
    exercise.openMove({ currentTarget: { dataset: { id: moveId } } });
    await sleep(10);
    check('点击动作进入详情', hasAction(wxMock.take(), 'navigateTo', (d) => d.url.indexOf('/pages/exercise-detail/exercise-detail?id=') === 0));

    const detail = runtime.createPage('pages/exercise-detail/exercise-detail.js', { query: { id: moveId } });
    await detail.onShow();
    await sleep(20);
    check('动作详情加载到动作数据', detail.data.move && detail.data.move.id === moveId, detail.data.move && detail.data.move.name);
    await detail.handleRecord();
    await sleep(20);
    check('动作详情「记录一次」写入训练记录', mockCloud.state.tables.checkins.length === 1, mockCloud.state.tables.checkins[0]);

    const detailBad = runtime.createPage('pages/exercise-detail/exercise-detail.js', { query: { id: 'not-exist' } });
    await sleep(10);
    check('无效动作 id 给出提示并返回', hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('不存在') >= 0));

    /* ============ I. 训练计划 ============ */
    console.log('\n===== I. 训练计划 =====');
    const training = runtime.createPage('pages/training/training.js');
    training.onShow();
    await sleep(30);
    check('训练计划默认显示全部', training.data.activeGoal === '全部' && training.data.list.length > 0, training.data.list.length);
    training.selectGoal({ currentTarget: { dataset: { goal: training.data.goals[1] } } });
    check('切换训练目标生效', training.data.activeGoal === training.data.goals[1], training.data.activeGoal);

    training.goDetail({ currentTarget: { dataset: { id: training.data.list[0].id } } });
    await sleep(10);
    check('点击计划进入详情', hasAction(wxMock.take(), 'navigateTo', (d) => d.url.indexOf('/pages/training-detail/training-detail?id=') === 0));

    const planId = training.data.list[0].id;
    const tDetail = runtime.createPage('pages/training-detail/training-detail.js', { query: { id: planId } });
    await sleep(20);
    check('训练详情加载动作清单', tDetail.data.moves.length > 0, tDetail.data.moves.length);

    await tDetail.toggleMove({ currentTarget: { dataset: { index: 0 } } });
    await sleep(10);
    check('未开始训练时勾选被拦', hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('开始训练') >= 0));

    await tDetail.handleStart();
    await sleep(10);
    check('开始训练进入计时', tDetail.data.started === true && tDetail.data.elapsedText === '00:00');
    tDetail.stopTimer();

    tDetail.toggleMove({ currentTarget: { dataset: { index: 0 } } });
    tDetail.toggleMove({ currentTarget: { dataset: { index: 1 } } });
    await sleep(10);
    check('勾选动作计数正确', tDetail.data.doneCount === 2 && tDetail.data.moves[0].done === true, tDetail.data.doneCount);
    tDetail.toggleMove({ currentTarget: { dataset: { index: 1 } } });
    check('取消勾选计数回退', tDetail.data.doneCount === 1, tDetail.data.doneCount);

    wxMock.ui.modalAnswers.push(true);
    const beforeCheckins = mockCloud.state.tables.checkins.length;
    await tDetail.handleFinish();
    await sleep(40);
    check('结束训练写入记录', mockCloud.state.tables.checkins.length === beforeCheckins + 1, mockCloud.state.tables.checkins.map((c) => c.workout_type + '/' + c.duration_min + '分钟'));
    check('训练记录时长至少 1 分钟', mockCloud.state.tables.checkins[mockCloud.state.tables.checkins.length - 1].duration_min >= 1);

    /* ============ J. 私教预约 ============ */
    console.log('\n===== J. 私教预约 =====');
    const coaches = runtime.createPage('pages/coaches/coaches.js');
    check('教练列表有数据', coaches.data.coaches.length > 0, coaches.data.coaches.map((c) => c.name));
    coaches.goDetail({ currentTarget: { dataset: { id: coaches.data.coaches[0].id } } });
    await sleep(10);
    check('点击教练进入详情', hasAction(wxMock.take(), 'navigateTo', (d) => d.url.indexOf('/pages/coach/coach?id=') === 0));

    const coach = runtime.createPage('pages/coach/coach.js', { query: { id: coaches.data.coaches[0].id } });
    coach.onShow();
    await sleep(40);
    check('教练详情加载未来 7 天', coach.data.days.length === 7, coach.data.days.map((d) => d.date));
    check('时段列表已生成', coach.data.slots.length > 0, coach.data.slots.map((s) => s.time));

    // 今天可能已经过了全部时段，切到明天再测预约
    coach.selectDay({ currentTarget: { dataset: { date: coach.data.days[1].date } } });
    const freeSlot = coach.data.slots.filter((s) => !s.passed)[0];
    if (!freeSlot) {
        check('存在可预约时段', false, '今天所有时段都已过');
    } else {
        await coach.handleSlot({ currentTarget: { dataset: { time: freeSlot.time, booked: false, bookingid: '', passed: false } } });
        await sleep(40);
        check('预约私教课成功', mockCloud.state.tables.bookings.length === 1, mockCloud.state.tables.bookings[0] && mockCloud.state.tables.bookings[0].start_time);
        const booked = coach.data.slots.filter((s) => s.booked);
        check('预约后时段变为已约', booked.length === 1, booked.map((s) => s.time));

        wxMock.ui.modalAnswers.push(true);
        await coach.handleSlot({ currentTarget: { dataset: { time: freeSlot.time, booked: true, bookingid: mockCloud.state.tables.bookings[0].id, passed: false } } });
        await sleep(40);
        check('取消预约成功', mockCloud.state.tables.bookings.length === 0, mockCloud.state.tables.bookings.length);
    }

    coach.selectDay({ currentTarget: { dataset: { date: coach.data.days[2].date } } });
    check('切换预约日期生效', coach.data.activeDate === coach.data.days[2].date);

    /* ============ K. 退出登录 ============ */
    console.log('\n===== K. 退出登录 =====');
    wxMock.ui.modalAnswers.push(true);
    await profile.handleSignOut();
    await sleep(40);
    check('退出登录清空会话', mockCloud.state.uid === null);
    check('退出后个人中心回到未登录', profile.data.signedIn === false && profile.data.memberName === '未登录');
    check('退出后会员信息清空', profile.data.cardType === '未开卡');

    const homeAfter = runtime.createPage('pages/home/home.js');
    homeAfter.onShow();
    await sleep(30);
    check('退出后首页回到未登录', homeAfter.data.signedIn === false);
    await homeAfter.handleEnter();
    await sleep(20);
    check('退出后入场再次被拦', hasAction(wxMock.take(), 'switchTab', (d) => d.url === '/pages/profile/profile'));
    homeAfter.stopTicker();

    /* ============ L. 微信一键登录 ============ */
    console.log('\n===== L. 微信一键登录 =====');
    const wxPanel = runtime.createComponent('components/login-panel/login-panel.js');
    wxPanel.attached();

    mockCloud.state.wechatShouldFail = true;
    await wxPanel.wechatLogin();
    await sleep(20);
    check('微信登录失败时给出提示', wxPanel.data.error.length > 0 && wxPanel.data.wechatLoading === false, wxPanel.data.error);
    check('微信登录失败不产生会话', mockCloud.state.uid === null, mockCloud.state.uid);

    mockCloud.state.wechatShouldFail = false;
    await wxPanel.wechatLogin();
    await sleep(20);
    check('微信登录成功触发 signedin', wxPanel.events.some((e) => e.name === 'signedin'), wxPanel.events.map((e) => e.name));
    check('微信登录后建立会话', mockCloud.state.uid === 'wx-mock-code', mockCloud.state.uid);
    check('微信登录带上当前小程序 appid', mockCloud.state.calls.some((c) => c.op === 'signInWithWechat' && c.appid === 'touristappid'));
    wxPanel.detached();

    getApp().resetSession();
    const profileWx = runtime.createPage('pages/profile/profile.js');
    profileWx.onShow();
    await sleep(30);
    check('微信登录后显示微信昵称', profileWx.data.memberName === '微信用户', profileWx.data.memberName);
    check('微信登录无手机号时标明登录方式', profileWx.data.phoneText === '微信登录', profileWx.data.phoneText);

    /* ============ M. 抖音 / 美团券核销 ============ */
    console.log('\n===== M. 抖音 / 美团券核销 =====');
    const voucherUtil = require('../utils/voucher');
    check('核销网关默认未配置', voucherUtil.isReady() === false);
    check('券码清洗去掉空格与横线', voucherUtil.normalize(' 1234 5678-9012 ') === '123456789012', voucherUtil.normalize(' 1234 5678-9012 '));
    check('全角券码转半角', voucherUtil.normalize('１２３４５６７８９０１２') === '123456789012', voucherUtil.normalize('１２３４５６７８９０１２'));
    check('二维码短链能取出券码', voucherUtil.extractCode('https://v.douyin.com/abc?code=998877665544') === '998877665544');
    check('抖音券码格式校验通过', voucherUtil.validate('douyin', '123456789012').ok === true);
    check('券码过短被拦下', voucherUtil.validate('douyin', '123').ok === false);
    check('没选平台被拦下', voucherUtil.validate('', '123456789012').ok === false);

    mockCloud.state.uid = 'user-13800138000';
    mockCloud.state.phone = '+8613800138000';
    getApp().resetSession();

    const voucherPage = runtime.createPage('pages/voucher/voucher.js');
    voucherPage.onLoad();
    await sleep(30);
    check('核销页进入已登录态', voucherPage.data.signedIn === true);
    check('核销页默认选中抖音', voucherPage.data.platformKey === 'douyin' && voucherPage.data.platform.name === '抖音', voucherPage.data.platform.name);
    check('未配网关时按钮为登记', voucherPage.data.gatewayReady === false);

    voucherPage.switchPlatform({ currentTarget: { dataset: { key: 'meituan' } } });
    check('切换平台生效', voucherPage.data.platformKey === 'meituan' && voucherPage.data.platform.name === '美团', voucherPage.data.platform.name);
    voucherPage.switchPlatform({ currentTarget: { dataset: { key: 'douyin' } } });

    voucherPage.onCodeInput({ detail: { value: '123' } });
    await voucherPage.registerOnly();
    check('券码不合法时不落库', voucherPage.data.result.ok === false && (mockCloud.state.tables.vouchers || []).length === 0, voucherPage.data.result);

    voucherPage.onCodeInput({ detail: { value: '1234 5678 9012' } });
    await voucherPage.registerOnly();
    await sleep(30);
    let voucherRows = mockCloud.state.tables.vouchers || [];
    check('网关未配置时降级为登记', voucherPage.data.result.ok === true && voucherRows.length === 1, voucherPage.data.result);
    check('登记记录状态为待核销', voucherRows[0].status === 'pending' && voucherRows[0].platform === 'douyin', voucherRows[0]);
    check('登记时券码已去掉空格', voucherRows[0].code === '123456789012', voucherRows[0].code);
    check('登记后记录出现在页面', voucherPage.data.records.length === 1 && voucherPage.data.records[0].statusText === '待核销', voucherPage.data.records);

    // 登记成功会清空输入框，重复提交要先重新输入同一张券
    voucherPage.onCodeInput({ detail: { value: '123456789012' } });
    await voucherPage.registerOnly();
    await sleep(20);
    check('同一张券不能重复登记', voucherPage.data.result.ok === false && voucherPage.data.result.desc.indexOf('登记过') >= 0, voucherPage.data.result);

    voucherPage.onCodeInput({ detail: { value: '123456789012' } });
    await voucherPage.submit();
    await sleep(20);
    logs = wxMock.take();
    check('未配网关时点核销给出接入说明', hasAction(logs, 'modal', (d) => d.title.indexOf('不能直接核销') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));

    voucherPage.switchPlatform({ currentTarget: { dataset: { key: 'meituan' } } });
    voucherPage.onCodeInput({ detail: { value: '998877665544' } });
    await voucherPage.registerOnly();
    await sleep(30);
    voucherRows = mockCloud.state.tables.vouchers || [];
    check('美团券独立登记', voucherRows.length === 2 && voucherRows.some((r) => r.platform === 'meituan'), voucherRows.map((r) => r.platform + ':' + r.status));
    check('记录列表按平台区分', voucherPage.data.records.length === 2 && voucherPage.data.records.some((r) => r.platformName === '美团'), voucherPage.data.records.map((r) => r.platformName));

    mockCloud.state.uid = null;
    getApp().resetSession();
    const voucherGuest = runtime.createPage('pages/voucher/voucher.js');
    voucherGuest.onLoad();
    await sleep(20);
    check('未登录进入核销页为未登录态', voucherGuest.data.signedIn === false && voucherGuest.data.records.length === 0);
    voucherGuest.onCodeInput({ detail: { value: '123456789012' } });
    await voucherGuest.registerOnly();
    await sleep(20);
    check('未登录核销被引导去登录', hasAction(wxMock.take(), 'switchTab', (d) => d.url === '/pages/profile/profile'));

    /* ============ N. 个人中心 12 项功能落地页 ============ */
    console.log('\n===== N. 个人中心功能页 =====');
    mockCloud.state.uid = 'user-13800138000';
    mockCloud.state.phone = '+8613800138000';
    getApp().resetSession();

    /* ---- 我的订单 ---- */
    const seedOrders = mockCloud.state.tables.orders || [];
    const paidSeed = seedOrders.filter((row) => row.status === 'paid');
    const expectTotal = (paidSeed.reduce((sum, row) => sum + Number(row.amount_cents || 0), 0) / 100).toFixed(2);
    const ordersPage = runtime.createPage('pages/orders/orders.js');
    ordersPage.onShow();
    await sleep(40);
    check('订单页展示全部订单', ordersPage.data.all.length === seedOrders.length, { got: ordersPage.data.all.length, seed: seedOrders.length });
    check('累计消费只统计已支付', ordersPage.data.totalText === expectTotal, { got: ordersPage.data.totalText, expect: expectTotal });
    check('已支付笔数正确', ordersPage.data.paidCount === paidSeed.length, ordersPage.data.paidCount);
    check('订单展示有效期区间', ordersPage.data.all.every((item) => !item.rangeText || /\d+ 月 \d+ 日 至 \d+ 月 \d+ 日/.test(item.rangeText)), ordersPage.data.all.map((item) => item.rangeText));

    ordersPage.switchFilter({ currentTarget: { dataset: { key: 'pending' } } });
    check('筛选待支付为空', ordersPage.data.orders.length === 0, ordersPage.data.orders.length);
    ordersPage.switchFilter({ currentTarget: { dataset: { key: 'paid' } } });
    check('筛选已支付条数与累计一致', ordersPage.data.orders.length === paidSeed.length, ordersPage.data.orders.length);
    ordersPage.switchFilter({ currentTarget: { dataset: { key: 'all' } } });

    wxMock.ui.modalAnswers.push(false);
    wxMock.take();
    ordersPage.showDetail({ currentTarget: { dataset: { id: ordersPage.data.all[0].id } } });
    await sleep(20);
    logs = wxMock.take();
    check('点订单弹出详情', hasAction(logs, 'modal', (d) => d.title.indexOf('订单详情') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));

    wxMock.take();
    ordersPage.copyNo({ currentTarget: { dataset: { no: ordersPage.data.all[0].tradeNo } } });
    await sleep(10);
    check('订单号可复制', hasAction(wxMock.take(), 'clipboard'));

    /* ---- 入场记录 ---- */
    // 造两条跨月的记录，验证分组与统计（前面的用例把入场记录删干净了）
    const nowDate = new Date();
    const thisMonthAt = new Date(nowDate.getFullYear(), nowDate.getMonth(), 3, 9, 15).toISOString();
    const lastMonthAt = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 28, 20, 5).toISOString();
    mockCloud.state.tables.entries = [
        { id: 1, owner_id: 'user-13800138000', entered_at: thisMonthAt, gate_name: '正门闸机', code_digest: '123456' },
        { id: 2, owner_id: 'user-13800138000', entered_at: lastMonthAt, gate_name: '正门闸机', code_digest: '654321' },
    ];
    mockCloud.state.seq.entries = 2;
    const entriesPage = runtime.createPage('pages/entries/entries.js');
    entriesPage.onShow();
    await sleep(40);
    check('入场记录总数与库一致', entriesPage.data.total === 2, entriesPage.data.total);
    check('入场记录按月分组', entriesPage.data.groups.length === 2, entriesPage.data.groups.map((g) => g.label + ':' + g.count));
    check('分组次数之和等于总数', entriesPage.data.groups.reduce((sum, g) => sum + g.count, 0) === entriesPage.data.total, entriesPage.data.groups.map((g) => g.count));
    check('本月次数单独统计', entriesPage.data.monthCount === 1, entriesPage.data.monthCount);
    check('记录带星期与时间', /\d{2}:\d{2}/.test(entriesPage.data.groups[0].items[0].timeText) && entriesPage.data.groups[0].items[0].weekText.indexOf('周') === 0, entriesPage.data.groups[0].items[0]);
    check('连续天数为非负整数', Number.isInteger(entriesPage.data.streak) && entriesPage.data.streak >= 0, entriesPage.data.streak);

    /* ---- 学生认证 ---- */
    const studentPage = runtime.createPage('pages/student/student.js');
    studentPage.onLoad();
    studentPage.onShow();
    await sleep(40);
    check('未提交时显示表单', studentPage.data.hasRecord === false, studentPage.data.hasRecord);

    studentPage.onRealNameInput({ detail: { value: '温' } });
    studentPage.onSchoolInput({ detail: { value: '广州理工学院' } });
    studentPage.onStudentNoInput({ detail: { value: '2024' } });
    wxMock.take();
    await studentPage.submit();
    await sleep(20);
    check('姓名太短不能提交', hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('真实姓名') >= 0));

    studentPage.onRealNameInput({ detail: { value: '温家正' } });
    studentPage.onStudentNoInput({ detail: { value: '20-24#0001' } });
    wxMock.take();
    await studentPage.submit();
    await sleep(40);
    const studentRows = mockCloud.state.tables.students || [];
    check('学生认证落库', studentRows.length === 1 && studentRows[0].status === 'pending', studentRows);
    check('学号只保留字母数字', studentRows[0] && studentRows[0].student_no === '20240001', studentRows[0] && studentRows[0].student_no);
    check('提交后进入审核中状态', studentPage.data.hasRecord === true && studentPage.data.statusText === '审核中', studentPage.data.statusText);

    wxMock.take();
    await studentPage.submit();
    await sleep(30);
    check('重复提交被唯一索引拦住', studentRows.length === 1 && hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('提交过') >= 0), mockCloud.state.tables.students.length);

    /* ---- 更多功能 / 意见反馈 ---- */
    const morePage = runtime.createPage('pages/more/more.js');
    morePage.onLoad();
    morePage.onShow();
    await sleep(40);
    check('更多页已登录', morePage.data.signedIn === true, morePage.data.signedIn);

    morePage.onContentInput({ detail: { value: '好' } });
    wxMock.take();
    await morePage.submit();
    await sleep(20);
    check('反馈太短不提交', hasAction(wxMock.take(), 'toast', (d) => d.title.indexOf('5 个字') >= 0));

    morePage.switchCategory({ currentTarget: { dataset: { key: 'equipment' } } });
    morePage.onContentInput({ detail: { value: '深蹲架的卡扣有点松，建议检查一下' } });
    check('反馈内容只记在实例字段', morePage.content.length > 5 && morePage.data.content === undefined, morePage.content);
    await morePage.submit();
    await sleep(40);
    const feedbackRows = mockCloud.state.tables.feedback || [];
    check('意见反馈落库', feedbackRows.length === 1 && feedbackRows[0].category === 'equipment', feedbackRows);
    check('提交后清空输入', morePage.content === '', morePage.content);
    check('我的反馈列表刷新', morePage.data.feedbacks.length === 1 && morePage.data.feedbacks[0].statusText === '待处理', morePage.data.feedbacks);

    wxMock.ui.modalAnswers.push(true);
    wxMock.take();
    morePage.clearCache();
    await sleep(20);
    logs = wxMock.take();
    check('清缓存先确认再执行', hasAction(logs, 'modal', (d) => d.title.indexOf('缓存') >= 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.title));

    /* ---- 会员协议 / 门店信息 ---- */
    const agreementPage = runtime.createPage('pages/agreement/agreement.js');
    agreementPage.onLoad();
    check('会员协议分 7 节', agreementPage.data.sections.length === 7, agreementPage.data.sections.map((s) => s.title));
    check('每节都有条款', agreementPage.data.sections.every((s) => s.items.length >= 2), agreementPage.data.sections.map((s) => s.items.length));
    agreementPage.markRead();
    check('阅读协议写入标记', wxMock.storage.get('agreementRead') === 1 && agreementPage.data.agreed === true);

    const storePage = runtime.createPage('pages/store/store.js');
    storePage.onLoad();
    check('门店电话分段展示', storePage.data.phoneText === '134 3806 5561', storePage.data.phoneText);
    check('门店区域数据完整', storePage.data.gym.areas.length === 3, storePage.data.gym.areas.map((a) => a.name));
    wxMock.take();
    storePage.copyAddress();
    await sleep(10);
    check('门店地址可复制', hasAction(wxMock.take(), 'clipboard'));
    wxMock.take();
    storePage.callGym();
    await sleep(10);
    check('门店页可拨号', hasAction(wxMock.take(), 'call'));

    /* ---- 未登录时三个列表页都回到登录引导 ---- */
    mockCloud.state.uid = null;
    getApp().resetSession();
    const ordersGuest = runtime.createPage('pages/orders/orders.js');
    ordersGuest.onShow();
    await sleep(30);
    check('未登录订单页为空态', ordersGuest.data.signedIn === false && ordersGuest.data.all.length === 0);
    const entriesGuest = runtime.createPage('pages/entries/entries.js');
    entriesGuest.onShow();
    await sleep(30);
    check('未登录入场记录页为空态', entriesGuest.data.signedIn === false && entriesGuest.data.groups.length === 0);
    const studentGuest = runtime.createPage('pages/student/student.js');
    studentGuest.onLoad();
    studentGuest.onShow();
    await sleep(30);
    check('未登录学生认证提示登录', studentGuest.data.signedIn === false && studentGuest.data.hasRecord === false);

    /* ============ P. 门店导航（不申请定位权限） ============ */
    console.log('\n===== P. 门店导航 =====');
    const geo = require('../utils/geo');
    const { GYM: GYM_INFO } = require('../data/gym');

    // 球面距离算法保留（备用）
    check('同一点距离为 0', Math.round(geo.haversine(23.2, 113.4, 23.2, 113.4)) === 0);
    const oneDegree = geo.haversine(23, 113, 24, 113);
    check('纬度 1 度约 111km', Math.abs(oneDegree - 111195) < 800, Math.round(oneDegree));
    check('门店坐标已配置', GYM_INFO.position.lat > 20 && GYM_INFO.position.lng > 100, GYM_INFO.position);
    check('距离展示函数保留', geo.formatDistance(1234) === '1.2km', geo.formatDistance(1234));

    // app.json 不再声明任何定位接口，提审不会被拦
    const appCfg = require('../app.json');
    check('未声明 getLocation 权限', (appCfg.requiredPrivateInfos || []).indexOf('getLocation') < 0, appCfg.requiredPrivateInfos);
    check('未声明 getFuzzyLocation 权限', (appCfg.requiredPrivateInfos || []).indexOf('getFuzzyLocation') < 0, appCfg.requiredPrivateInfos);

    // 代码不调用任何系统定位接口
    wxMock.take();
    const homeGeo = runtime.createPage('pages/home/home.js');
    homeGeo.onShow();
    await sleep(40);
    check('首页不调用系统定位', !hasAction(wxMock.take(), 'getFuzzyLocation') && !hasAction(wxMock.take(), 'getLocation'));
    check('距离标签改为导航到店', homeGeo.data.distanceText === '导航到店', homeGeo.data.distanceText);
    homeGeo.stopTicker();

    wxMock.take();
    homeGeo.onTapDistance();
    await sleep(20);
    logs = wxMock.take();
    check('首页点标签打开微信地图', hasAction(logs, 'openLocation', (d) => d.latitude === GYM_INFO.position.lat && d.longitude === GYM_INFO.position.lng), logs.filter((l) => l.type === 'openLocation').map((l) => l.detail));

    wxMock.ui.modalAnswers.push(false);
    wxMock.take();
    homeGeo.handleGuide();
    await sleep(20);
    logs = wxMock.take();
    check('到店指引不再显示实时距离', hasAction(logs, 'modal', (d) => String(d.content).indexOf('距你约') < 0), logs.filter((l) => l.type === 'modal').map((l) => l.detail.content));

    // 门店页同样
    const storeGeo = runtime.createPage('pages/store/store.js');
    storeGeo.onLoad();
    storeGeo.onShow();
    await sleep(30);
    check('门店页标签为导航到店', storeGeo.data.distanceText === '导航到店', storeGeo.data.distanceText);
    wxMock.take();
    storeGeo.onTapDistance();
    await sleep(20);
    check('门店页点标签打开地图', hasAction(wxMock.take(), 'openLocation', (d) => d.latitude === GYM_INFO.position.lat));

    // 拒绝授权/定位失败都不影响（根本不调用定位）
    wxMock.ui.location = 'deny';
    const homeDenied = runtime.createPage('pages/home/home.js');
    homeDenied.onShow();
    await sleep(30);
    check('拒绝定位权限也能正常显示导航', homeDenied.data.distanceText === '导航到店', homeDenied.data.distanceText);
    homeDenied.stopTicker();

    wxMock.ui.location = { lat: 23.2685, lng: 113.4621 };
    // 位置信息不写云端
    check('导航不写云端表', !Object.keys(mockCloud.state.calls).some((key) => String(key).indexOf('location') >= 0));

    /* ============ Q. 真实微信支付链路（网关打桩） ============ */
    console.log('\n===== Q. 微信支付链路 =====');
    const payConfig = require('../utils/pay-config');
    const payModule = require('../utils/payment');

    mockCloud.state.uid = 'user-13800138000';
    mockCloud.state.phone = '+8613800138000';
    getApp().resetSession();

    const realWxRequest = wxMock.wx.request;
    const realWxPay = wxMock.wx.requestPayment;
    let payMode = 'ok';
    let queryMode = 'success';
    let lastPayParams = null;
    let jsapiCalls = 0;

    wxMock.wx.request = function stubRequest(options) {
        const url = String(options.url || '');
        if (url.indexOf('https://pay.test/jsapi') === 0) {
            jsapiCalls += 1;
            setTimeout(() => options.success({
                statusCode: 200,
                data: {
                    ok: true,
                    amountCents: 15900,
                    planName: '月卡 30 天',
                    payParams: {
                        timeStamp: '1700000000',
                        nonceStr: 'nonce-abc',
                        package: 'prepay_id=wx-prepay-0001',
                        signType: 'RSA',
                        paySign: 'signed-pay-sign',
                    },
                },
            }), 0);
            return;
        }
        if (url.indexOf('https://pay.test/query') === 0) {
            const map = {
                success: { statusCode: 200, data: { ok: true, tradeState: 'SUCCESS', transactionId: '4200001234567890', amountCents: 15900 } },
                notpay: { statusCode: 200, data: { ok: true, tradeState: 'NOTPAY', transactionId: '', amountCents: 15900 } },
                down: { statusCode: 500, data: { ok: false } },
            };
            const picked = map[queryMode] || map.down;
            setTimeout(() => options.success(picked), 0);
            return;
        }
        return realWxRequest.call(wxMock.wx, options);
    };
    wxMock.wx.requestPayment = function stubPay(options) {
        lastPayParams = options;
        setTimeout(() => {
            if (payMode === 'ok') {
                if (options.success) options.success({ errMsg: 'requestPayment:ok' });
                return;
            }
            if (options.fail) options.fail({ errMsg: 'requestPayment:fail cancel' });
        }, 0);
    };

    // 1) 开关打开后收银台可用
    payConfig.PAY_ENABLED = true;
    payConfig.PAY_ENDPOINT = 'https://pay.test';
    payConfig.PAY_TOKEN = 'test-token';
    payConfig.CONFIRM_INTERVAL = 10;

    const payQuery = { plan: 'month', start: '2026-12-04', expires: '2027-01-02' };
    const payCheckout = runtime.createPage('pages/checkout/checkout.js');
    payCheckout.onLoad(payQuery);
    await sleep(30);
    check('配置齐备后收银台可用', payCheckout.data.payReady === true, payCheckout.data.payReady);

    const ordersBefore = (mockCloud.state.tables.orders || []).length;
    const membersBefore = (mockCloud.state.tables.memberships || []).length;
    await payCheckout.pay();
    await sleep(120);
    const payOrders = mockCloud.state.tables.orders || [];
    const payOrder = payOrders[payOrders.length - 1];
    check('支付时向网关取参数', jsapiCalls === 1, jsapiCalls);
    check('支付参数原样透传给微信', lastPayParams && lastPayParams.package === 'prepay_id=wx-prepay-0001' && lastPayParams.signType === 'RSA' && lastPayParams.paySign === 'signed-pay-sign', lastPayParams && lastPayParams.package);
    check('查单确认后才标记已支付', payOrder.status === 'paid' && payOrder.transaction_id === '4200001234567890', { status: payOrder.status, tx: payOrder.transaction_id });
    check('支付成功后开卡', (mockCloud.state.tables.memberships || []).length === membersBefore + 1);
    check('收银台进入成功态', payCheckout.data.done === true && payCheckout.data.orderNo === payOrder.out_trade_no, payCheckout.data.doneText);

    // 2) 用户取消：关单、不开卡
    payMode = 'cancel';
    const cancelCheckout = runtime.createPage('pages/checkout/checkout.js');
    cancelCheckout.onLoad(payQuery);
    await sleep(30);
    const ordersBeforeCancel = (mockCloud.state.tables.orders || []).length;
    await cancelCheckout.pay();
    await sleep(80);
    const cancelOrders = mockCloud.state.tables.orders || [];
    const cancelOrder = cancelOrders[cancelOrders.length - 1];
    check('取消支付后关闭订单', cancelOrders.length === ordersBeforeCancel + 1 && cancelOrder.status === 'closed', cancelOrder.status);
    check('取消支付不开卡', cancelCheckout.data.done === false && cancelCheckout.data.error.indexOf('取消') >= 0, cancelCheckout.data.error);

    // 3) 查不到结果：进入待确认，不关单也不开卡
    payMode = 'ok';
    queryMode = 'down';
    const pendingCheckout = runtime.createPage('pages/checkout/checkout.js');
    pendingCheckout.onLoad(payQuery);
    await sleep(30);
    await pendingCheckout.pay();
    await sleep(150);
    const pendingOrders = mockCloud.state.tables.orders || [];
    const pendingOrder = pendingOrders[pendingOrders.length - 1];
    check('查不到结果时进入待确认', pendingCheckout.data.pending === true && pendingCheckout.data.done === false, pendingCheckout.data.error);
    check('待确认时订单保持待支付', pendingOrder.status === 'pending', pendingOrder.status);
    check('待确认时不会重复下单', (await (async () => {
        const before = jsapiCalls;
        await pendingCheckout.pay();
        await sleep(20);
        return jsapiCalls === before;
    })()));

    // 4) 明确未支付：关单
    queryMode = 'notpay';
    const notpayCheckout = runtime.createPage('pages/checkout/checkout.js');
    notpayCheckout.onLoad(payQuery);
    await sleep(30);
    await notpayCheckout.pay();
    await sleep(150);
    const notpayOrders = mockCloud.state.tables.orders || [];
    const notpayOrder = notpayOrders[notpayOrders.length - 1];
    check('明确未支付时关闭订单', notpayOrder.status === 'closed' && notpayCheckout.data.done === false, notpayOrder.status);

    // 5) 网关报错：订单关闭并提示
    queryMode = 'success';
    wxMock.wx.request = function failingRequest(options) {
        const url = String(options.url || '');
        if (url.indexOf('https://pay.test/jsapi') === 0) {
            setTimeout(() => options.success({ statusCode: 200, data: { ok: false, code: 'ORDERPAID', message: '订单已支付' } }), 0);
            return;
        }
        return realWxRequest.call(wxMock.wx, options);
    };
    const failCheckout = runtime.createPage('pages/checkout/checkout.js');
    failCheckout.onLoad(payQuery);
    await sleep(30);
    await failCheckout.pay();
    await sleep(80);
    check('网关拒绝时给出原因', failCheckout.data.done === false && failCheckout.data.error.indexOf('订单已支付') >= 0, failCheckout.data.error);

    // 恢复
    wxMock.wx.request = realWxRequest;
    wxMock.wx.requestPayment = realWxPay;
    payConfig.PAY_ENABLED = false;
    payConfig.PAY_ENDPOINT = '';
    payConfig.PAY_TOKEN = '';

    /* ============ 汇总 ============ */
    const failed = results.filter((item) => !item.ok);
    console.log('\n\n================ 汇总 ================');
    console.log('总计:', results.length, '通过:', results.length - failed.length, '失败:', failed.length);
    if (failed.length > 0) {
        console.log('\n失败项:');
        failed.forEach((item) => console.log(' -', item.name, JSON.stringify(item.detail)));
    }
    console.log('\n云端调用统计:', JSON.stringify(mockCloud.state.calls.reduce((acc, call) => {
        const key = call.table + '.' + call.op;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
    }, {})));
    process.exit(failed.length > 0 ? 1 : 0);
})().catch((error) => {
    console.error('测试异常中断:', error);
    process.exit(2);
});
