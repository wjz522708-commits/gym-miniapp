const { GYM } = require('../../data/gym');
const { featuredPlans, priceText, planByCode } = require('../../data/plans');
const { newbiePicks } = require('../../data/coaches');
const { readSession, displayName, initialOf } = require('../../utils/session');
const { resolveMembership, membershipView } = require('../../utils/member');
const { buildEntryCode } = require('../../utils/entry-code');
const { navMetrics } = require('../../utils/ui');
const { todayLabel } = require('../../utils/date');
const geo = require('../../utils/geo');
const api = require('../../utils/api');
const payment = require('../../utils/payment');
const mode = require('../../utils/mode');

// 首次进店引导只自动弹一次；用户主动点「首次进店」时不受这个标记限制
const WELCOME_KEY = 'welcomeSeen';

function welcomePlanView() {
    const plan = planByCode('newmonth') || featuredPlans()[0];
    return Object.assign({}, plan, {
        priceText: priceText(plan.price),
        originText: plan.origin ? priceText(plan.origin) : '',
        saveText: plan.origin ? String(Math.round(plan.origin - plan.price)) : '',
    });
}

Page({
    data: {
        statusBar: navMetrics().statusBar,
        gym: GYM,
        todayLabel: todayLabel(),
        plans: [],
        signedIn: false,
        memberName: '未登录',
        memberInitial: '铁',
        membership: membershipView(null),
        codeHead: '------',
        codeTail: '',
        codeRaw: '',
        codeRemain: 60,
        entering: false,
        notices: GYM.notices.slice(0, 2),
        loading: true,
        distanceText: '定位中…',
        distanceState: 'loading',
        payReady: payment.isReady(),
        review: mode.isReview(),
        showWelcome: false,
        welcomePlan: welcomePlanView(),
        welcomeCoaches: newbiePicks(),
    },

    onLoad() {
        this.setData({
            plans: featuredPlans().map((plan) =>
                Object.assign({}, plan, { priceText: priceText(plan.price) })
            ),
        });
    },

    onShow() {
        this.syncTabBar();
        this.restore().then(() => this.maybeWelcome());
        this.startTicker();
        this.updateDistance();
    },

    onHide() {
        this.stopTicker();
    },

    onUnload() {
        this.stopTicker();
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    syncTabBar() {
        if (typeof this.getTabBar === 'function' && this.getTabBar()) {
            this.getTabBar().setData({ selected: 0 });
        }
    },

    /* ---------- 入场码 ---------- */

    startTicker() {
        this.stopTicker();
        this.tick();
        this.ticker = setInterval(() => this.tick(), 1000);
    },

    stopTicker() {
        if (this.ticker) {
            clearInterval(this.ticker);
            this.ticker = null;
        }
    },

    tick() {
        const result = buildEntryCode(this.codeSeed || 'guest');
        this.setData({
            codeHead: result.code.slice(0, 3),
            codeTail: result.code.slice(3),
            codeRaw: result.code,
            codeRemain: result.remain,
        });
    },

    /* ---------- 数据 ---------- */

    async restore() {
        const { session } = await readSession();
        if (!session) {
            this.codeSeed = 'guest';
            this.setData({
                loading: false,
                signedIn: false,
                memberName: '未登录',
                memberInitial: '铁',
                membership: membershipView(null),
            });
            return;
        }
        const user = session.user || {};
        this.codeSeed = user.id || user.email || 'member';
        this.setData({
            signedIn: true,
            memberName: displayName(session),
            memberInitial: initialOf(displayName(session)),
        });
        const result = await api.listMemberships();
        if (result.error) {
            this.setData({ loading: false });
            return;
        }
        this.setData({
            loading: false,
            membership: membershipView(resolveMembership(result.data || [])),
        });
    },

    /* ---------- 实时距离 ---------- */

    // 不申请定位权限：标签直接显示「导航到店」，点击打开微信内置地图
    async updateDistance() {
        this.setData({ distanceState: 'ok', distanceText: '导航到店' });
    },

    // 点「导航到店」：直接打开微信内置地图，无需定位权限
    onTapDistance() {
        geo.openStoreLocation().then((opened) => {
            if (!opened) wx.showToast({ title: '暂时无法打开地图', icon: 'none' });
        });
        this.updateDistance();
    },

    /* ---------- 交互 ---------- */

    handleGuide() {
        const distanceLine = '';
        wx.showModal({
            title: GYM.fullName,
            content: `${GYM.address}\n${distanceLine}营业时间：${GYM.hours}`,
            confirmText: '复制地址',
            cancelText: '知道了',
            success: (res) => {
                if (!res.confirm) return;
                wx.setClipboardData({
                    data: GYM.address,
                    success: () => wx.showToast({ title: '地址已复制', icon: 'none' }),
                });
            },
        });
    },

    /* ---------- 首次进店引导 ---------- */

    // 只对还没看过、也还没有有效会员卡的人自动弹
    maybeWelcome() {
        if (wx.getStorageSync(WELCOME_KEY)) return;
        if (this.data.membership && this.data.membership.active) {
            wx.setStorageSync(WELCOME_KEY, 1);
            return;
        }
        this.openWelcome();
    },

    openWelcome() {
        this.setData({ showWelcome: true });
    },

    closeWelcome() {
        if (!this.data.showWelcome) return;
        wx.setStorageSync(WELCOME_KEY, 1);
        this.setData({ showWelcome: false });
    },

    // 弹层内部的点击不冒泡到遮罩，避免误关
    noop() {},

    welcomeBuyPlan() {
        const code = this.data.welcomePlan && this.data.welcomePlan.code;
        this.closeWelcome();
        wx.setStorageSync('preferPlan', code || 'newmonth');
        wx.switchTab({ url: '/pages/member/member' });
    },

    welcomeGoCoach(event) {
        const id = event.currentTarget.dataset.id;
        this.closeWelcome();
        wx.navigateTo({ url: `/pages/coach/coach?id=${id}` });
    },

    welcomeGoCoaches() {
        this.closeWelcome();
        wx.navigateTo({ url: '/pages/coaches/coaches' });
    },

    handleFirstVisit() {
        this.openWelcome();
    },

    handleFace() {
        wx.showToast({ title: '人脸录入需到店在前台完成', icon: 'none' });
    },

    handleVoucher() {
        wx.navigateTo({ url: '/pages/voucher/voucher' });
    },

    async handleEnter() {
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在「个人中心」登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        if (!this.data.membership.active) {
            wx.showModal({
                title: '还没有有效会员卡',
                content: '入场码只对有效期内的会员开放，开通后 24 小时随时进馆。',
                confirmText: '去开通',
                confirmColor: '#1554c0',
                success: (res) => {
                    if (res.confirm) this.goMember();
                },
            });
            return;
        }
        if (this.data.entering) return;
        this.setData({ entering: true });
        const created = await api.createEntry({
            gate_name: GYM.gate,
            code_digest: this.data.codeRaw,
            owner_name: this.data.memberName || null,
        });
        this.setData({ entering: false });
        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '记录失败'), icon: 'none' });
            return;
        }
        wx.showToast({ title: '已记录入场', icon: 'none' });
    },

    buyPlan(event) {
        const code = event.currentTarget.dataset.code;
        // 会员卡是底部标签页，不能带参数跳转，用本地存储把选中套餐传过去
        wx.setStorageSync('preferPlan', code);
        wx.switchTab({ url: '/pages/member/member' });
    },

    goMember() {
        wx.switchTab({ url: '/pages/member/member' });
    },

    goProfile() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },

    goExercise() {
        wx.switchTab({ url: '/pages/exercise/exercise' });
    },

    callGym() {
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },
});
