// 唯一的云服务客户端：所有页面共用，不在别处再次初始化。
// 审核版 + 演示登录时切到本机演示层，其余情况一律连真实云端。
const { createMiniProgramWorkBuddyCloud } = require('@tencent-ai/workbuddy-cloud-sdk/miniprogram');
const { createDiagnosticWx } = require('./workbuddy-cloud-diagnostics');
const mode = require('./mode');

const publicConfig = {
    endpoint: 'https://mp-api.app.workbuddy.host',
    publishableKey: 'wbpk_HH3SgwK5uso1Nj0jybQMhE_Q0Y4jqAHHxUyEzleJSlPWwVTHwK1UClq',
};

const realCloud = createMiniProgramWorkBuddyCloud({
    endpoint: publicConfig.endpoint,
    publishableKey: publicConfig.publishableKey,
    wx: createDiagnosticWx(wx),
});

const cloud = mode.useDemoCloud() ? require('./demo-cloud') : realCloud;

module.exports = { cloud, publicConfig };
