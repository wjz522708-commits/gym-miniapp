// 统一的登录态读取：错误或没有会话时清掉缓存，让页面回到未登录状态。
async function readSession() {
    const app = getApp();
    const result = await app.ensureSession();
    const error = result ? result.error : null;
    const session = result ? result.data : null;
    if (error || !session) {
        app.resetSession();
        return { session: null, error: error || null };
    }
    return { session: session, error: null };
}

// 云服务会把大陆号码规范成「+86 1xxxxxxxxxx」，展示前统一去掉国家码和分隔符
function normalizePhone(phone) {
    return String(phone || '').replace(/[\s-]/g, '').replace(/^\+?86/, '');
}

// 手机号是个人敏感信息，界面上只显示前三位和后四位
function maskPhone(phone) {
    const text = normalizePhone(phone);
    if (text.length < 7) return text;
    return `${text.slice(0, 3)}****${text.slice(-4)}`;
}

function displayName(session) {
    if (!session || !session.user) return '健身会员';
    const user = session.user;
    if (user.name) return user.name;
    if (user.phone) return maskPhone(user.phone);
    if (user.email) return String(user.email).split('@')[0];
    return '健身会员';
}

function initialOf(name) {
    const text = String(name || '').trim();
    return text === '' ? '健' : text.slice(0, 1).toUpperCase();
}

module.exports = { readSession, displayName, initialOf, maskPhone, normalizePhone };
