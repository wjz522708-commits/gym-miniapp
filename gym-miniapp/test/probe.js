// 探测：真实云服务连通性 + 未登录新人进入首页的第一屏表现
const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const runtime = require('./runtime');

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

(async () => {
    console.log('=== 1. 云服务会话探测 ===');
    const app = runtime.createApp();
    let sessionResult;
    try {
        sessionResult = await Promise.race([
            app.ensureSession(),
            sleep(15000).then(() => ({ timeout: true })),
        ]);
    } catch (error) {
        sessionResult = { thrown: error.message };
    }
    console.log('getSession 返回:', JSON.stringify(sessionResult, null, 2));
    console.log('网络日志:', JSON.stringify(wxMock.take(), null, 2));

    console.log('\n=== 2. 未登录新人打开首页 ===');
    const page = runtime.createPage('pages/home/home.js');
    page.onShow();
    await sleep(6000);
    page.stopTicker();
    console.log('signedIn:', page.data.signedIn);
    console.log('memberName:', page.data.memberName);
    console.log('loading:', page.data.loading);
    console.log('membership:', JSON.stringify(page.data.membership));
    console.log('codeHead/codeTail:', page.data.codeHead, page.data.codeTail, 'remain:', page.data.codeRemain);
    console.log('plans 数量:', page.data.plans.length, page.data.plans.map((p) => p.title + '¥' + p.priceText).join(' / '));
    console.log('tabBar selected:', page.tabBar.data.selected);
    console.log('网络日志:', JSON.stringify(wxMock.take(), null, 2));
    process.exit(0);
})();
