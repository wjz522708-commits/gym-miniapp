// 收银台：会员卡页点「开通 / 续费」跳到这里，确认订单、微信支付、开卡。
// 只有微信支付一种方式。支付通道没配好时不建单、不开卡，只给出说明，绝不假装支付成功。

const { planByCode } = require('../../data/plans');
const { GYM } = require('../../data/gym');
const { todayString, addDays } = require('../../utils/date');
const { monthDay } = require('../../utils/member');
const { readSession, displayName } = require('../../utils/session');
const payment = require('../../utils/payment');
const api = require('../../utils/api');
const mode = require('../../utils/mode');

function moneyText(value) {
    return Number(value).toFixed(2);
}

Page({
    data: {
        gym: GYM,
        plan: null,
        start: '',
        expires: '',
        rangeText: '',
        amountText: '0.00',
        payReady: false,
        offlineMode: false,
        paying: false,
        pending: false,
        done: false,
        doneText: '',
        orderNo: '',
        error: '',
    },

    onLoad(query) {
        // 审核版不允许进收银台，即使有人用深链打开也直接退回
        if (mode.isReview()) {
            wx.showToast({ title: '会员卡到店办理', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 600);
            return;
        }
        const params = query || {};
        const plan = planByCode(params.plan) || planByCode('quarter');
        const start = params.start || todayString();
        const expires = params.expires || addDays(start, plan.days - 1);
        this.ownerName = '';

        this.setData({
            plan: Object.assign({}, plan, { priceText: moneyText(plan.price) }),
            start: start,
            expires: expires,
            rangeText: `${monthDay(start)} 至 ${monthDay(expires)}`,
            amountText: moneyText(plan.price),
            payReady: payment.isReady(),
            offlineMode: !payment.isReady(),
        });
        this.restore();
    },

    async restore() {
        const { session } = await readSession();
        if (!session) {
            wx.showToast({ title: '登录状态已失效', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 600);
            return;
        }
        this.ownerName = displayName(session);
    },

    async pay() {
        if (this.data.paying || this.data.done) return;
        if (this.data.pending) {
            wx.showToast({ title: '上一笔还在确认中，可在「我的订单」查看', icon: 'none' });
            return;
        }
        if (!this.data.payReady) {
            this.showNotReady();
            return;
        }
        if (!this.ownerName) {
            this.setData({ error: '登录状态还没恢复，请稍后重试' });
            return;
        }
        const plan = this.data.plan;
        this.setData({ paying: true, error: '' });

        const created = await payment.createOrder({
            plan: plan,
            start: this.data.start,
            expires: this.data.expires,
            ownerName: this.ownerName,
        });
        if (created.error || !created.order) {
            this.setData({ paying: false, error: api.friendlyMessage(created.error, '下单失败，请重试') });
            return;
        }
        this.setData({ orderNo: created.order.out_trade_no });

        try {
            await payment.requestPayment(created.order);
        } catch (error) {
            await payment.closeOrder(created.order.id);
            if (error && error.code === 'PAY_NOT_READY') {
                this.setData({ paying: false, payReady: false });
                this.showNotReady();
                return;
            }
            if (error && error.code === 'PAY_CANCELLED') {
                this.setData({ paying: false, error: '已取消支付，订单已关闭' });
                return;
            }
            this.setData({ paying: false, error: (error && error.message) || '支付未完成，请重试' });
            return;
        }

        // 微信返回成功只是「用户完成了付款动作」，还要向服务端查单确认真的到账
        const confirmed = await payment.confirmPaid(created.order);
        if (confirmed.paid) {
            await payment.markPaid(created.order.id, confirmed.transactionId);
            await this.issue();
            return;
        }
        if (confirmed.pending) {
            // 查不到结果：既不开卡也不关单，等回调到了下次进订单页能看到已支付
            this.setData({ paying: false, pending: true, error: '支付结果确认中' });
            wx.showModal({
                title: '支付结果确认中',
                content: '微信还没返回最终结果，如果已扣款，开卡会在几秒内自动完成；可在「我的订单」查看订单状态。',
                showCancel: false,
                confirmText: '知道了',
                confirmColor: '#1554c0',
            });
            return;
        }
        await payment.closeOrder(created.order.id);
        this.setData({ paying: false, error: '支付未完成，订单已关闭' });
    },

    async issue() {
        const plan = this.data.plan;
        const created = await api.createMembership({
            plan_code: plan.code,
            plan_name: plan.name,
            price_cents: Math.round(plan.price * 100),
            started_at: this.data.start,
            expires_at: this.data.expires,
            status: 'active',
            owner_name: this.ownerName || null,
        });
        if (created.error) {
            this.setData({ paying: false, error: api.friendlyMessage(created.error, '开卡失败，请联系门店') });
            return;
        }
        this.setData({
            paying: false,
            done: true,
            doneText: `${plan.name} · ${this.data.rangeText}`,
            error: '',
        });
        wx.showToast({ title: '支付成功，已开卡', icon: 'none' });
    },

    showNotReady() {
        wx.showModal({
            title: '本店暂不支持在线付款',
            content: '会员卡请到店前台办理，支持现金、微信或支付宝当面付。开卡后会员权益与入场码会同步到你的账号。',
            confirmText: '知道了',
            confirmColor: '#1554c0',
            showCancel: false,
        });
    },

    callGym() {
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },

    goStore() {
        wx.navigateTo({ url: '/pages/store/store' });
    },

    goMember() {
        wx.switchTab({ url: '/pages/member/member' });
    },

    goOrders() {
        wx.navigateTo({ url: '/pages/orders/orders' });
    },

    goBack() {
        wx.navigateBack();
    },
});
