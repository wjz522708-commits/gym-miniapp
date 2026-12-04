const { GOALS, trainingsByGoal } = require('../../data/trainings');
const { readSession } = require('../../utils/session');
const { weekDates } = require('../../utils/date');
const api = require('../../utils/api');

Page({
    data: {
        goals: GOALS,
        activeGoal: '全部',
        list: trainingsByGoal('全部'),
        weekCount: 0,
        goal: 4,
        signedIn: false,
    },

    onShow() {
        this.loadWeek();
    },

    onPullDownRefresh() {
        this.loadWeek().then(() => wx.stopPullDownRefresh());
    },

    async loadWeek() {
        const { session } = await readSession();
        if (!session) {
            this.setData({ signedIn: false, weekCount: 0 });
            return;
        }
        this.setData({ signedIn: true });
        const result = await api.listCheckins();
        if (result.error) {
            this.setData({ weekCount: 0 });
            return;
        }
        const dateSet = {};
        (result.data || []).forEach((row) => {
            dateSet[row.checkin_date] = true;
        });
        const count = weekDates(0).filter((day) => dateSet[day.date]).length;
        this.setData({ weekCount: count });
    },

    selectGoal(event) {
        const goal = event.currentTarget.dataset.goal;
        this.setData({ activeGoal: goal, list: trainingsByGoal(goal) });
    },

    goDetail(event) {
        const id = event.currentTarget.dataset.id;
        wx.navigateTo({ url: `/pages/training-detail/training-detail?id=${id}` });
    },
});
