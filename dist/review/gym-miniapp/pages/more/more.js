// 更多功能：意见反馈、我的反馈记录、缓存清理与关于信息。
const api = require('../../utils/api');
const { readSession } = require('../../utils/session');
const { GYM } = require('../../data/gym');
const { formatDateTime } = require('../../utils/date');

const CATEGORIES = [
    { key: 'feature', text: '功能建议' },
    { key: 'coach', text: '课程教练' },
    { key: 'equipment', text: '器械环境' },
    { key: 'other', text: '其他' },
];

const CATEGORY_TEXT = {
    feature: '功能建议',
    coach: '课程教练',
    equipment: '器械环境',
    other: '其他',
};

const STATUS_TEXT = {
    open: '待处理',
    replied: '已回复',
    closed: '已关闭',
};

Page({
    data: {
        categories: CATEGORIES,
        categoryKey: 'feature',
        feedbacks: [],
        signedIn: false,
        submitting: false,
        version: '1.2.0',
        gym: GYM,
    },

    onLoad() {
        this.content = '';
    },

    onShow() {
        this.loadFeedback();
    },

    async loadFeedback() {
        const { session } = await readSession();
        if (!session) {
            this.setData({ signedIn: false, feedbacks: [] });
            return;
        }
        this.setData({ signedIn: true });
        const result = await api.listFeedback();
        if (result.error) return;
        const list = (result.data || []).slice(0, 5).map((row) => ({
            id: row.id,
            categoryText: CATEGORY_TEXT[row.category] || '其他',
            content: row.content,
            statusText: STATUS_TEXT[row.status] || '待处理',
            statusKey: row.status || 'open',
            timeText: formatDateTime(row.created_at) || '',
            reply: row.reply || '',
        }));
        this.setData({ feedbacks: list });
    },

    switchCategory(event) {
        this.setData({ categoryKey: event.currentTarget.dataset.key });
    },

    // 打字期间绝不 setData：一次重渲染就会把光标拨回开头，中间插字会被打断
    onContentInput(event) {
        this.content = String(event.detail.value || '');
    },

    async submit() {
        if (this.data.submitting) return;
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在个人中心登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        const content = String(this.content || '').trim();
        if (content.length < 5) {
            wx.showToast({ title: '至少写 5 个字，方便我们定位问题', icon: 'none' });
            return;
        }
        this.setData({ submitting: true });
        const created = await api.createFeedback({
            category: this.data.categoryKey,
            content: content,
            contact: null,
            status: 'open',
        });
        this.setData({ submitting: false });
        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '提交失败，请重试'), icon: 'none' });
            return;
        }
        this.content = '';
        wx.showToast({ title: '已收到，会尽快处理', icon: 'none' });
        await this.loadFeedback();
    },

    clearCache() {
        wx.showModal({
            title: '清除本地缓存',
            content: '会清掉引导标记、筛选偏好等本地数据，登录状态与云端记录不受影响。',
            confirmText: '清除',
            confirmColor: '#1554c0',
            success: (res) => {
                if (!res.confirm) return;
                wx.clearStorageSync();
                wx.showToast({ title: '缓存已清除', icon: 'none' });
            },
        });
    },

    checkUpdate() {
        wx.showToast({ title: `已是最新版本 ${this.data.version}`, icon: 'none' });
    },

    goStore() {
        wx.navigateTo({ url: '/pages/store/store' });
    },

    goAgreement() {
        wx.navigateTo({ url: '/pages/agreement/agreement' });
    },

    goProfile() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },

    callGym() {
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },
});
