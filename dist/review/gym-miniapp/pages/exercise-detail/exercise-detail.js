const { moveById } = require('../../data/exercises');
const { readSession, displayName } = require('../../utils/session');
const { todayString } = require('../../utils/date');
const api = require('../../utils/api');

Page({
    data: {
        move: null,
        signedIn: false,
        saving: false,
    },

    onLoad(options) {
        const move = moveById(options.id);
        if (!move) {
            wx.showToast({ title: '动作不存在', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 800);
            return;
        }
        this.setData({ move: move });
        wx.setNavigationBarTitle({ title: move.name });
    },

    async onShow() {
        const { session } = await readSession();
        this.memberName = session ? displayName(session) : '';
        this.setData({ signedIn: Boolean(session) });
    },

    async handleRecord() {
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在个人中心登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        if (this.data.saving) return;
        this.setData({ saving: true });
        const created = await api.createCheckin({
            checkin_date: todayString(),
            workout_type: this.data.move.name,
            duration_min: 15,
            note: `动作库 · ${this.data.move.part}`,
            owner_name: this.memberName || null,
        });
        this.setData({ saving: false });
        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '记录失败'), icon: 'none' });
            return;
        }
        wx.showToast({ title: '已记入今日训练', icon: 'none' });
    },
});
