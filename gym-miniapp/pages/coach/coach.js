const { coachById } = require('../../data/coaches');
const { readSession, displayName } = require('../../utils/session');
const { futureDays, todayString, isPast } = require('../../utils/date');
const api = require('../../utils/api');

function slotPassed(date, time) {
    if (isPast(date)) return true;
    if (date !== todayString()) return false;
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    return startMinutes <= nowMinutes;
}

Page({
    data: {
        coach: null,
        days: futureDays(7),
        activeDate: todayString(),
        slots: [],
        signedIn: false,
        busy: '',
        loading: false,
        error: '',
    },

    onLoad(query) {
        const coach = coachById(query && query.id);
        if (!coach) {
            wx.showToast({ title: '教练不存在', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 800);
            return;
        }
        wx.setNavigationBarTitle({ title: coach.name });
        this.setData({ coach: coach, activeDate: todayString() });
    },

    onShow() {
        this.restore();
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    async restore() {
        if (!this.data.coach) return;
        const { session } = await readSession();
        this.setData({ signedIn: Boolean(session) });
        if (session) {
            this.ownerName = displayName(session);
        }
        await this.loadBookings();
    },

    async loadBookings() {
        this.setData({ loading: true, error: '' });
        const result = await api.listBookings();
        if (result.error) {
            this.setData({
                loading: false,
                error: api.friendlyMessage(result.error, '预约信息加载失败'),
            });
            this.buildSlots([]);
            return;
        }
        const mine = (result.data || []).filter((row) => String(row.class_id || '').indexOf(this.data.coach.id) === 0);
        this.bookings = mine;
        this.setData({ loading: false });
        this.buildSlots(mine);
    },

    buildSlots(bookings) {
        const coach = this.data.coach;
        const date = this.data.activeDate;
        const map = {};
        (bookings || []).forEach((row) => {
            if (row.class_date === date && row.status !== 'cancelled') {
                map[row.start_time] = row;
            }
        });
        const slots = coach.slots.map((time) => {
            const booking = map[time];
            return {
                time: time,
                booked: Boolean(booking),
                bookingId: booking ? booking.id : '',
                passed: slotPassed(date, time),
            };
        });
        this.setData({ slots: slots });
    },

    selectDay(event) {
        const date = event.currentTarget.dataset.date;
        this.setData({ activeDate: date });
        this.buildSlots(this.bookings || []);
    },

    async handleSlot(event) {
        const { time, booked, bookingid, passed } = event.currentTarget.dataset;
        if (passed) {
            wx.showToast({ title: '这个时间已经过了', icon: 'none' });
            return;
        }
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在「我的」登录', icon: 'none' });
            return;
        }
        if (this.data.busy) return;

        if (booked) {
            const confirmed = await new Promise((resolve) => {
                wx.showModal({
                    title: '取消这节课',
                    content: `${this.data.activeDate} ${time} 的私教课，确定取消吗？`,
                    confirmText: '取消预约',
                    confirmColor: '#FF6B3D',
                    success: (res) => resolve(res.confirm),
                    fail: () => resolve(false),
                });
            });
            if (!confirmed) return;
            this.setData({ busy: time });
            const removed = await api.cancelBooking(bookingid);
            this.setData({ busy: '' });
            if (removed.error) {
                wx.showToast({ title: api.friendlyMessage(removed.error, '取消失败'), icon: 'none' });
                return;
            }
            wx.showToast({ title: '已取消', icon: 'none' });
            await this.loadBookings();
            return;
        }

        const coach = this.data.coach;
        const date = this.data.activeDate;
        this.setData({ busy: time });
        const created = await api.createBooking({
            class_id: `${coach.id}|${date}|${time}`,
            class_name: `私教课 · ${coach.name}`,
            coach_name: coach.name,
            class_date: date,
            start_time: time,
            duration_min: 60,
            status: 'booked',
            owner_name: this.ownerName || null,
        });
        this.setData({ busy: '' });
        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '预约失败'), icon: 'none' });
            return;
        }
        wx.showToast({ title: '预约成功', icon: 'none' });
        await this.loadBookings();
    },
});
