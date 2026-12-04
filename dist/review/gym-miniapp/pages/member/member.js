const { readSession, displayName } = require('../../utils/session');
const { todayString, addDays, formatDateTime } = require('../../utils/date');
const { PLANS, planByCode } = require('../../data/plans');
const { GYM } = require('../../data/gym');
const { resolveMembership, membershipView } = require('../../utils/member');
const api = require('../../utils/api');
const payment = require('../../utils/payment');
const mode = require('../../utils/mode');

function entryView(rows) {
    return (rows || []).map((row) => ({
        id: row.id,
        text: formatDateTime(row.entered_at) || '—',
        gate: row.gate_name || GYM.gate,
    }));
}

const PLAN_VIEW = PLANS.map((plan) =>
    Object.assign({}, plan, { priceText: Number(plan.price).toFixed(2) })
);

function planViewByCode(code) {
    return PLAN_VIEW.filter((item) => item.code === code)[0] || PLAN_VIEW[0];
}

Page({
    data: {
        gym: GYM,
        signedIn: false,
        checking: true,
        membership: membershipView(null),
        plans: PLAN_VIEW,
        selectedCode: 'quarter',
        selectedPlan: planViewByCode('quarter'),
        buyText: mode.isReview() ? '到店咨询' : '开通季卡',
        buying: false,
        entries: [],
        orders: [],
        payReady: payment.isReady(),
        review: mode.isReview(),
        loadingEntries: false,
        error: '',
    },

    onLoad() {},

    onShow() {
        this.syncTabBar();
        this.applyIntent();
        this.restore();
    },

    syncTabBar() {
        if (typeof this.getTabBar === 'function' && this.getTabBar()) {
            this.getTabBar().setData({ selected: 2 });
        }
    },

    // 会员卡是标签页，跳转带不了参数，靠本地存储接收「指定套餐」和「滚动到入场记录」两种意图
    applyIntent() {
        const planCode = wx.getStorageSync('preferPlan');
        if (planCode) {
            wx.removeStorageSync('preferPlan');
            if (planByCode(planCode)) {
                const plan = planViewByCode(planCode);
                this.setData({ selectedCode: plan.code, selectedPlan: plan });
                this.refreshBuyText(this.data.membership);
            }
        }
        const focus = wx.getStorageSync('memberFocus');
        if (focus === 'entries' || focus === 'orders') {
            wx.removeStorageSync('memberFocus');
            wx.pageScrollTo({
                selector: focus === 'orders' ? '#orders' : '#entries',
                offsetTop: -80,
                duration: 300,
            });
        }
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    async restore() {
        this.setData({ checking: true, error: '' });
        const { session } = await readSession();
        if (!session) {
            this.setData({ checking: false, signedIn: false, entries: [] });
            return;
        }
        this.ownerName = displayName(session);
        this.setData({ checking: false, signedIn: true });
        await this.loadData();
    },

    async loadData() {
        this.setData({ loadingEntries: true, error: '' });
        // 审核版线上不产生订单，就不去查订单表，少一次请求
        const [memberResult, entryResult, orderResult] = await Promise.all([
            api.listMemberships(),
            api.listEntries(),
            this.data.review ? Promise.resolve({ data: [], error: null }) : payment.listOrders(),
        ]);
        const firstError = memberResult.error || entryResult.error;
        if (firstError) {
            this.setData({
                loadingEntries: false,
                error: api.friendlyMessage(firstError, '数据加载失败，请下拉重试'),
            });
            return;
        }
        const view = membershipView(resolveMembership(memberResult.data || []));
        this.setData({
            loadingEntries: false,
            membership: view,
            entries: entryView(entryResult.data || []),
            orders: (orderResult.data || []).slice(0, 5).map(payment.orderView),
        });
        this.refreshBuyText(view);
    },

    refreshBuyText(view) {
        const plan = this.data.selectedPlan;
        if (!plan) return;
        // 审核版不出现「开卡 / 续费」这类交易措辞，只引导到店咨询
        if (this.data.review) {
            this.setData({ buyText: '到店咨询' });
            return;
        }
        if (!this.data.payReady) {
            this.setData({ buyText: view.active ? '到店续费' : '到店开卡' });
            return;
        }
        this.setData({ buyText: view.active ? `续费 ${plan.days} 天` : `开通${plan.name}` });
    },

    selectPlan(event) {
        const code = event.currentTarget.dataset.code;
        const plan = planViewByCode(code);
        this.setData({ selectedCode: code, selectedPlan: plan });
        this.refreshBuyText(this.data.membership);
    },

    // 点「开通 / 续费」：在线支付就绪时进收银台，否则只做到店引导（不建单、不出现支付字样）
    handleBuy() {
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在「个人中心」登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        if (this.data.buying) return;

        if (!this.data.payReady) {
            this.showOfflineGuide();
            return;
        }

        const plan = this.data.selectedPlan;
        const current = this.data.membership;
        // 续费从当前卡到期日的次日算起，不浪费剩余天数
        const start = current.active ? addDays(current.expiresAt, 1) : todayString();
        const expires = addDays(start, plan.days - 1);
        this.setData({ buying: true });
        wx.navigateTo({
            url: `/pages/checkout/checkout?plan=${plan.code}&start=${start}&expires=${expires}`,
            complete: () => this.setData({ buying: false }),
        });
    },

    // 未接入在线支付时的到店引导：给出门店信息，不引导任何线上付款
    showOfflineGuide() {
        const plan = this.data.selectedPlan;
        if (this.data.review) {
            wx.showModal({
                title: '会员卡到店办理',
                content: `会员卡在前台登记后生效，本小程序只用来记录训练与入场。\n\n${GYM.address}\n营业时间：${GYM.hours}`,
                confirmText: '拨打电话',
                cancelText: '知道了',
                success: (res) => {
                    if (!res.confirm) return;
                    wx.makePhoneCall({ phoneNumber: GYM.phone });
                },
            });
            return;
        }
        wx.showModal({
            title: '到店开卡',
            content: `本店暂不支持在线付款，到店前台办理即可。\n\n${plan.name} ¥${plan.priceText}\n${GYM.address}\n营业时间：${GYM.hours}`,
            confirmText: '拨打电话',
            cancelText: '知道了',
            success: (res) => {
                if (!res.confirm) return;
                wx.makePhoneCall({ phoneNumber: GYM.phone });
            },
        });
    },

    async handleDeleteEntry(event) {
        const id = event.currentTarget.dataset.id;
        const confirmed = await new Promise((resolve) => {
            wx.showModal({
                title: '删除这条入场记录',
                content: '删除后不可恢复，确定要删吗？',
                confirmText: '删除',
                confirmColor: '#FF6B3D',
                success: (res) => resolve(res.confirm),
                fail: () => resolve(false),
            });
        });
        if (!confirmed) return;
        const removed = await api.deleteEntry(id);
        if (removed.error) {
            wx.showToast({ title: api.friendlyMessage(removed.error, '删除失败'), icon: 'none' });
            return;
        }
        await this.loadData();
    },

    goProfile() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});
