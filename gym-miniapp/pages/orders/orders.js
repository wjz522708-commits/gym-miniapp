// 我的订单：购卡与续费的全部订单，按状态筛选，点开看详情。
const api = require('../../utils/api');
const payment = require('../../utils/payment');
const { orderView } = require('../../utils/payment');
const { monthDay } = require('../../utils/member');
const { readSession } = require('../../utils/session');
const mode = require('../../utils/mode');

const FILTERS = [
    { key: 'all', text: '全部' },
    { key: 'paid', text: '已支付' },
    { key: 'pending', text: '待支付' },
    { key: 'closed', text: '已关闭' },
];

// 订单行 → 页面展示结构
function decorate(row) {
    const view = orderView(row);
    const start = String(row.start_date || '').slice(0, 10);
    const expire = String(row.expire_date || '').slice(0, 10);
    return Object.assign({}, view, {
        rangeText: start && expire ? `${monthDay(start)} 至 ${monthDay(expire)}` : '',
        daysText: row.days ? `${row.days} 天` : '',
    });
}

function pick(list, key) {
    if (key === 'all') return list;
    return list.filter((item) => item.status === key);
}

Page({
    data: {
        filters: FILTERS,
        filterKey: 'all',
        all: [],
        orders: [],
        paidCount: 0,
        totalText: '0.00',
        loading: true,
        signedIn: false,
        payReady: payment.isReady(),
    },

    onShow() {
        // 审核版没有订单概念，页面不该有入口，防深链兜底
        if (mode.isReview()) {
            wx.showToast({ title: '会员卡到店办理', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 600);
            return;
        }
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
                all: [],
                orders: [],
                paidCount: 0,
                totalText: '0.00',
            });
            return;
        }
        const result = await api.listOrders();
        if (result.error) {
            this.setData({ loading: false, signedIn: true });
            wx.showToast({ title: api.friendlyMessage(result.error, '订单加载失败'), icon: 'none' });
            return;
        }
        const all = (result.data || []).map(decorate);
        const paid = all.filter((item) => item.isPaid);
        const totalCents = paid.reduce((sum, item) => sum + Math.round(Number(item.amountText) * 100), 0);
        this.setData({
            loading: false,
            signedIn: true,
            all: all,
            orders: pick(all, this.data.filterKey),
            paidCount: paid.length,
            totalText: (totalCents / 100).toFixed(2),
        });
    },

    switchFilter(event) {
        const key = event.currentTarget.dataset.key;
        if (key === this.data.filterKey) return;
        this.setData({ filterKey: key, orders: pick(this.data.all, key) });
    },

    // 长按或点订单号复制，方便和前台核对
    copyNo(event) {
        const no = event.currentTarget.dataset.no;
        if (!no) return;
        wx.setClipboardData({
            data: no,
            success: () => wx.showToast({ title: '订单号已复制', icon: 'none' }),
        });
    },

    showDetail(event) {
        const id = event.currentTarget.dataset.id;
        const order = this.data.all.filter((item) => String(item.id) === String(id))[0];
        if (!order) return;
        const lines = [
            `套餐：${order.planName || '—'}`,
            `金额：¥${order.amountText}`,
            order.rangeText ? `有效期：${order.rangeText}` : '',
            `状态：${order.statusText}`,
            `下单时间：${order.createdText}`,
            `订单号：${order.tradeNo}`,
        ].filter(Boolean);
        wx.showModal({
            title: '订单详情',
            content: lines.join('\n'),
            confirmText: '复制单号',
            cancelText: '关闭',
            success: (res) => {
                if (!res.confirm) return;
                wx.setClipboardData({ data: order.tradeNo });
            },
        });
    },

    goBuy() {
        wx.switchTab({ url: '/pages/member/member' });
    },

    goStore() {
        wx.navigateTo({ url: '/pages/store/store' });
    },

    goLogin() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});
