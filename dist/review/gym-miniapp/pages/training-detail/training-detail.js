const { trainingById } = require('../../data/trainings');
const { readSession, displayName } = require('../../utils/session');
const { todayString } = require('../../utils/date');
const api = require('../../utils/api');

function two(value) {
    return value < 10 ? `0${value}` : `${value}`;
}

function clockText(seconds) {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${two(min)}:${two(sec)}`;
}

Page({
    data: {
        plan: null,
        moves: [],
        doneCount: 0,
        started: false,
        elapsed: 0,
        elapsedText: '00:00',
        finishing: false,
    },

    onLoad(query) {
        const plan = trainingById(query && query.id);
        if (!plan) {
            wx.showToast({ title: '计划不存在', icon: 'none' });
            setTimeout(() => wx.navigateBack(), 800);
            return;
        }
        wx.setNavigationBarTitle({ title: plan.name });
        this.setData({
            plan: plan,
            moves: plan.moves.map((move, index) => Object.assign({}, move, { index: index + 1, done: false })),
        });
    },

    onUnload() {
        this.stopTimer();
    },

    onHide() {
        this.stopTimer();
        if (this.data.started) {
            this.setData({ started: false });
        }
    },

    startTimer() {
        this.stopTimer();
        this.timer = setInterval(() => {
            const elapsed = this.data.elapsed + 1;
            this.setData({ elapsed: elapsed, elapsedText: clockText(elapsed) });
        }, 1000);
    },

    stopTimer() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    },

    async handleStart() {
        const { session } = await readSession();
        if (!session) {
            wx.showToast({ title: '请先在「我的」登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        this.ownerName = displayName(session);
        this.setData({ started: true, elapsed: 0, elapsedText: '00:00' });
        this.startTimer();
    },

    toggleMove(event) {
        if (!this.data.started) {
            wx.showToast({ title: '先点开始训练', icon: 'none' });
            return;
        }
        const index = Number(event.currentTarget.dataset.index);
        const target = this.data.moves[index];
        if (!target) return;
        const next = !target.done;
        const patch = {};
        patch[`moves[${index}].done`] = next;
        patch.doneCount = this.data.doneCount + (next ? 1 : -1);
        this.setData(patch);
    },

    async handleFinish() {
        if (this.data.finishing) return;
        if (this.data.doneCount === 0) {
            wx.showToast({ title: '至少勾选一个完成的动作', icon: 'none' });
            return;
        }

        const plan = this.data.plan;
        const minutes = Math.max(1, Math.round(this.data.elapsed / 60));
        const confirmed = await new Promise((resolve) => {
            wx.showModal({
                title: '结束训练',
                content: `记录 ${minutes} 分钟，完成 ${this.data.doneCount}/${this.data.moves.length} 个动作`,
                confirmText: '记录',
                confirmColor: '#1554c0',
                success: (res) => resolve(res.confirm),
                fail: () => resolve(false),
            });
        });
        if (!confirmed) return;

        this.setData({ finishing: true });
        const created = await api.createCheckin({
            checkin_date: todayString(),
            workout_type: plan.name,
            duration_min: minutes,
            note: `完成 ${this.data.doneCount}/${this.data.moves.length} 个动作`,
            owner_name: this.ownerName || null,
        });
        this.setData({ finishing: false });

        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '记录失败'), icon: 'none' });
            return;
        }
        this.stopTimer();
        wx.showToast({ title: '训练已记录', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 700);
    },
});
