const { readSession, displayName, initialOf, maskPhone } = require('../../utils/session');
const { resolveMembership, membershipView } = require('../../utils/member');
const { navMetrics } = require('../../utils/ui');
const { GYM } = require('../../data/gym');
const { cloud } = require('../../utils/cloud');
const api = require('../../utils/api');
const payment = require('../../utils/payment');
const mode = require('../../utils/mode');

const ENTRIES = [
    { key: 'member', icon: 'g-card', text: '在线购卡' },
    { key: 'order', icon: 'g-order', text: '我的订单' },
    { key: 'entries', icon: 'g-door', text: '入场记录' },
    { key: 'body', icon: 'g-scale', text: '体测记录' },
    { key: 'coach', icon: 'g-person', text: '助教预约' },
    { key: 'training', icon: 'g-dumbbell', text: '训练计划' },
    { key: 'agreement', icon: 'g-doc', text: '会员协议' },
    { key: 'store', icon: 'g-store', text: '门店信息' },
    { key: 'service', icon: 'g-phone', text: '联系客服' },
    { key: 'student', icon: 'g-star', text: '学生认证' },
    { key: 'more', icon: 'g-grid', text: '更多功能' },
    { key: 'auth', icon: 'g-logout', text: '退出登录' },
];

// 没接在线支付时，第一格不该叫「在线购卡」，避免审核认为存在未接入支付的交易入口；
// 审核版（个人主体）连「我的订单」也不给，因为线上不产生订单。
function entriesView(payReady) {
    const review = mode.isReview();
    return ENTRIES
        .filter((item) => !(review && item.key === 'order'))
        .map((item) => {
            if (item.key !== 'member') return item;
            if (review || !payReady) return Object.assign({}, item, { text: '我的会员卡' });
            return item;
        });
}

function cardTypeOf(days) {
    if (!days || days <= 1) return '天卡';
    if (days <= 31) return '月卡';
    if (days <= 92) return '季卡';
    return '年卡';
}

Page({
    data: {
        statusBar: navMetrics().statusBar,
        gym: GYM,
        signedIn: false,
        memberName: '未登录',
        memberInitial: '铁',
        phoneText: '登录后同步会员权益',
        membership: membershipView(null),
        cardType: '未开卡',
        cardCount: 0,
        entryCount: 0,
        trainCount: 0,
        entries: entriesView(payment.isReady()),
        showLogin: false,
        signingOut: false,
        loading: true,
    },

    onShow() {
        if (typeof this.getTabBar === 'function' && this.getTabBar()) {
            this.getTabBar().setData({ selected: 3 });
        }
        // 支付开关可能中途改过，每次进页面刷一次宫格文案
        this.setData({ entries: entriesView(payment.isReady()) });
        this.restore();
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    async restore() {
        const { session } = await readSession();
        if (!session) {
            this.setData({
                loading: false,
                signedIn: false,
                memberName: '未登录',
                memberInitial: '铁',
                phoneText: '登录后同步会员权益',
                membership: membershipView(null),
                cardType: '未开卡',
                cardCount: 0,
                entryCount: 0,
                trainCount: 0,
            });
            return;
        }
        const user = session.user || {};
        this.memberName = displayName(session);
        this.setData({
            signedIn: true,
            memberName: this.memberName,
            memberInitial: initialOf(this.memberName),
            phoneText: user.phone ? maskPhone(user.phone) : (user.email || '微信登录'),
            showLogin: false,
        });
        // 三个统计数字都取真实记录，没登录或没数据时就是 0
        const [memResult, entryResult, trainResult] = await Promise.all([
            api.listMemberships(),
            api.listEntries(),
            api.listCheckins(),
        ]);
        if (memResult.error) {
            this.setData({ loading: false });
            return;
        }
        const rows = memResult.data || [];
        const current = resolveMembership(rows);
        const view = membershipView(current);
        this.setData({
            loading: false,
            membership: view,
            cardType: view.has ? cardTypeOf(view.totalDays) : '未开卡',
            cardCount: rows.filter((row) => row.status !== 'cancelled').length,
            entryCount: (entryResult.data || []).length,
            trainCount: (trainResult.data || []).length,
        });
    },

    onTapEntry(event) {
        const key = event.currentTarget.dataset.key;
        if (key === 'member') return wx.switchTab({ url: '/pages/member/member' });
        if (key === 'order') return wx.navigateTo({ url: '/pages/orders/orders' });
        if (key === 'entries') return wx.navigateTo({ url: '/pages/entries/entries' });
        if (key === 'body') return wx.navigateTo({ url: '/pages/body/body' });
        if (key === 'coach') return wx.navigateTo({ url: '/pages/coaches/coaches' });
        if (key === 'training') return wx.navigateTo({ url: '/pages/training/training' });
        if (key === 'agreement') return wx.navigateTo({ url: '/pages/agreement/agreement' });
        if (key === 'store') return wx.navigateTo({ url: '/pages/store/store' });
        if (key === 'service') return this.contactService();
        if (key === 'student') return wx.navigateTo({ url: '/pages/student/student' });
        if (key === 'more') return wx.navigateTo({ url: '/pages/more/more' });
        if (key === 'auth') {
            if (!this.data.signedIn) {
                this.setData({ showLogin: true });
                return;
            }
            return this.handleSignOut();
        }
        return null;
    },

    // 客服：先给出电话与营业时间，确认后再拨号，避免直接跳出系统拨号盘
    contactService() {
        wx.showModal({
            title: '联系客服',
            content: `${GYM.fullName}\n电话：${GYM.phone}\n营业：${GYM.hours}\n\n客服在线时段 09:00–22:00`,
            confirmText: '拨打电话',
            cancelText: '稍后',
            success: (res) => {
                if (!res.confirm) return;
                wx.makePhoneCall({ phoneNumber: GYM.phone });
            },
        });
    },

    toggleLogin() {
        this.setData({ showLogin: !this.data.showLogin });
    },

    async onSignedIn() {
        getApp().resetSession();
        await this.restore();
        wx.showToast({ title: '已登录', icon: 'none' });
    },

    async handleSignOut() {
        if (this.data.signingOut) return;
        const confirmed = await new Promise((resolve) => {
            wx.showModal({
                title: '退出登录',
                content: '退出后需要重新用微信或手机号登录',
                confirmText: '退出',
                confirmColor: '#e2452f',
                success: (res) => resolve(res.confirm),
                fail: () => resolve(false),
            });
        });
        if (!confirmed) return;
        this.setData({ signingOut: true });
        try {
            await cloud.auth.signOut();
        } catch (error) {
            // 即使请求失败也清掉本地会话，避免卡在登录态
        }
        getApp().resetSession();
        this.setData({ signingOut: false });
        await this.restore();
        wx.showToast({ title: '已退出', icon: 'none' });
    },

    goMember() {
        wx.switchTab({ url: '/pages/member/member' });
    },
});
