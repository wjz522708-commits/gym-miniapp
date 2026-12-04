// 探测：真实云服务的手机号验证码与微信登录是否已开通（用无效号码/无效 code，不产生真实短信）
const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const { cloud } = require('../utils/cloud');

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function brief(result) {
    if (!result) return 'undefined';
    if (result.error) {
        return JSON.stringify({ error: result.error.message || result.error.code || result.error, status: result.status });
    }
    return JSON.stringify({ ok: true, hasData: Boolean(result.data), status: result.status });
}

(async () => {
    console.log('=== 手机号验证码 ===');
    let phoneResult;
    try {
        phoneResult = await Promise.race([
            cloud.auth.sendOtp({ phone: '10000000000' }),
            sleep(15000).then(() => ({ error: { message: 'timeout' } })),
        ]);
    } catch (error) {
        phoneResult = { error: { message: error.message } };
    }
    console.log('sendOtp(10000000000) =>', brief(phoneResult));

    console.log('\n=== 微信登录 ===');
    let wechatResult;
    try {
        wechatResult = await Promise.race([
            cloud.auth.signInWithWechat('probe-invalid-code', 'touristappid'),
            sleep(15000).then(() => ({ error: { message: 'timeout' } })),
        ]);
    } catch (error) {
        wechatResult = { error: { message: error.message } };
    }
    console.log('signInWithWechat =>', brief(wechatResult));

    console.log('\n网络日志:');
    wxMock.take().forEach((item) => console.log(' ', item.type, JSON.stringify(item.detail)));
    process.exit(0);
})();
