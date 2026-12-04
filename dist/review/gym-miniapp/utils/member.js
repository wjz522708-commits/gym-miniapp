// 会员卡状态计算：从记录里挑出当前生效的卡，算出剩余天数和进度。
const { todayString, daysBetween } = require('./date');

function dateOnly(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
}

function monthDay(dateText) {
    const parts = String(dateText).split('-');
    if (parts.length < 3) return dateText;
    return `${Number(parts[1])} 月 ${Number(parts[2])} 日`;
}

// 到期日最晚的一条就是当前卡；已退卡的记录不参与。
function resolveMembership(rows) {
    const list = (rows || []).filter((row) => row.status !== 'cancelled' && row.expires_at);
    if (list.length === 0) return null;
    let best = list[0];
    list.forEach((row) => {
        if (dateOnly(row.expires_at) > dateOnly(best.expires_at)) best = row;
    });
    return best;
}

const EMPTY_VIEW = {
    has: false,
    active: false,
    planName: '未开通',
    planCode: '',
    statusText: '未开通',
    expireText: '',
    remainDays: 0,
    totalDays: 0,
    progress: 0,
    startedText: '',
    expiresAt: '',
};

function membershipView(row) {
    if (!row) return Object.assign({}, EMPTY_VIEW);
    const today = todayString();
    const started = dateOnly(row.started_at);
    const expires = dateOnly(row.expires_at);
    // 含今天与到期当天，所以 +1
    const remainDays = Math.max(0, daysBetween(today, expires) + 1);
    const totalDays = Math.max(1, daysBetween(started, expires) + 1);
    const active = remainDays > 0;
    return {
        has: true,
        active: active,
        planName: row.plan_name || '会员卡',
        planCode: row.plan_code || '',
        statusText: active ? '生效中' : '已过期',
        expireText: `${monthDay(expires)}到期`,
        remainDays: remainDays,
        totalDays: totalDays,
        progress: Math.min(100, Math.round((remainDays / totalDays) * 100)),
        startedText: `${monthDay(started)}开通`,
        expiresAt: expires,
    };
}

module.exports = { resolveMembership, membershipView, dateOnly, monthDay };
