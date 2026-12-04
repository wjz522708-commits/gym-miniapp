// 入场记录：按月分组展示每次刷码进馆，顶部给出本月次数与连续天数。
const api = require('../../utils/api');
const { readSession } = require('../../utils/session');
const { WEEK_LABELS, formatTime, relativeDay, streakDays } = require('../../utils/date');

function pad(value) {
    return value < 10 ? `0${value}` : `${value}`;
}

function toDate(iso) {
    const date = new Date(iso);
    return isNaN(date.getTime()) ? null : date;
}

function dateTextOf(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 按月倒序分组，组内按时间倒序
function groupByMonth(rows) {
    const groups = [];
    let current = null;
    (rows || []).forEach((row) => {
        const date = toDate(row.entered_at);
        if (!date) return;
        const key = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
        if (!current || current.key !== key) {
            current = {
                key: key,
                label: `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`,
                count: 0,
                items: [],
            };
            groups.push(current);
        }
        current.count += 1;
        current.items.push({
            id: row.id,
            dayText: `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`,
            weekText: WEEK_LABELS[date.getDay()],
            timeText: formatTime(row.entered_at),
            gateName: row.gate_name || '闸机',
            relText: relativeDay(dateTextOf(date)),
        });
    });
    return groups;
}

Page({
    data: {
        groups: [],
        total: 0,
        monthCount: 0,
        streak: 0,
        loading: true,
        signedIn: false,
    },

    onShow() {
        this.restore();
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    async restore() {
        const { session } = await readSession();
        if (!session) {
            this.setData({ loading: false, signedIn: false, groups: [], total: 0, monthCount: 0, streak: 0 });
            return;
        }
        const result = await api.listEntries();
        if (result.error) {
            this.setData({ loading: false, signedIn: true });
            wx.showToast({ title: api.friendlyMessage(result.error, '记录加载失败'), icon: 'none' });
            return;
        }
        const rows = (result.data || []).filter((row) => toDate(row.entered_at));
        const groups = groupByMonth(rows);
        const now = new Date();
        const nowKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
        const current = groups.filter((item) => item.key === nowKey)[0];
        const dayList = rows.map((row) => dateTextOf(toDate(row.entered_at)));
        this.setData({
            loading: false,
            signedIn: true,
            groups: groups,
            total: rows.length,
            monthCount: current ? current.count : 0,
            streak: streakDays(dayList),
        });
    },

    goHome() {
        wx.switchTab({ url: '/pages/home/home' });
    },

    goMember() {
        wx.switchTab({ url: '/pages/member/member' });
    },

    goLogin() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});
