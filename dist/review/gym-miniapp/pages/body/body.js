const { readSession, displayName } = require('../../utils/session');
const { todayString, parseDate } = require('../../utils/date');
const api = require('../../utils/api');

function round1(value) {
    if (value === null || value === undefined || value === '') return null;
    return Math.round(Number(value) * 10) / 10;
}

function deltaText(current, previous) {
    if (current === null || previous === null) return { text: '—', dir: 'flat' };
    const diff = Math.round((current - previous) * 10) / 10;
    if (diff === 0) return { text: '持平', dir: 'flat' };
    return {
        text: `${diff > 0 ? '+' : ''}${diff}`,
        dir: diff > 0 ? 'up' : 'down',
    };
}

function shortDate(dateText) {
    const parts = String(dateText).split('-');
    if (parts.length < 3) return dateText;
    return `${Number(parts[1])}/${Number(parts[2])}`;
}

Page({
    data: {
        signedIn: false,
        checking: true,
        latest: null,
        deltas: { weight: { text: '—', dir: 'flat' }, fat: { text: '—', dir: 'flat' }, muscle: { text: '—', dir: 'flat' } },
        history: [],
        chart: [],
        formOpen: false,
        form: { test_date: todayString(), weight: '', fat: '', muscle: '', note: '' },
        saving: false,
        error: '',
    },

    onShow() {
        this.restore();
    },

    onPullDownRefresh() {
        this.restore().then(() => wx.stopPullDownRefresh());
    },

    async restore() {
        this.setData({ checking: true, error: '' });
        const { session } = await readSession();
        if (!session) {
            this.setData({ checking: false, signedIn: false, latest: null, history: [], chart: [] });
            return;
        }
        this.ownerName = displayName(session);
        this.setData({ checking: false, signedIn: true });
        await this.loadData();
    },

    async loadData() {
        const result = await api.listBodyTests();
        if (result.error) {
            this.setData({ error: api.friendlyMessage(result.error, '体测记录加载失败') });
            return;
        }
        const rows = result.data || [];
        const history = rows.map((row) => ({
            id: row.id,
            date: row.test_date,
            short: shortDate(row.test_date),
            weight: round1(row.weight_kg),
            fat: round1(row.body_fat),
            muscle: round1(row.muscle_kg),
            note: row.note || '',
        }));

        const latest = history.length > 0 ? history[0] : null;
        const previous = history.length > 1 ? history[1] : null;
        const deltas = {
            weight: deltaText(latest ? latest.weight : null, previous ? previous.weight : null),
            fat: deltaText(latest ? latest.fat : null, previous ? previous.fat : null),
            muscle: deltaText(latest ? latest.muscle : null, previous ? previous.muscle : null),
        };

        // 最近 6 次体重做简易柱状，最高值作为满格
        const recent = history.slice(0, 6).reverse();
        const weights = recent.map((item) => item.weight).filter((value) => value !== null);
        const max = weights.length ? Math.max.apply(null, weights) : 0;
        const min = weights.length ? Math.min.apply(null, weights) : 0;
        const span = Math.max(1, max - min);
        const chart = recent.map((item) => ({
            id: item.id,
            short: item.short,
            weight: item.weight,
            height: item.weight === null ? 8 : 30 + Math.round(((item.weight - min) / span) * 60),
        }));

        this.setData({ latest: latest, deltas: deltas, history: history, chart: chart });
    },

    toggleForm() {
        this.setData({ formOpen: !this.data.formOpen });
    },

    onDateChange(event) {
        this.setData({ 'form.test_date': event.detail.value });
    },

    onWeightInput(event) {
        this.setData({ 'form.weight': event.detail.value });
    },

    onFatInput(event) {
        this.setData({ 'form.fat': event.detail.value });
    },

    onMuscleInput(event) {
        this.setData({ 'form.muscle': event.detail.value });
    },

    onNoteInput(event) {
        this.setData({ 'form.note': event.detail.value });
    },

    async handleSave() {
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在「我的」登录', icon: 'none' });
            return;
        }
        if (this.data.saving) return;

        const form = this.data.form;
        const weight = Number(form.weight);
        if (!weight || weight < 20 || weight > 300) {
            wx.showToast({ title: '请填 20–300 之间的体重', icon: 'none' });
            return;
        }
        const fat = form.fat === '' ? null : Number(form.fat);
        const muscle = form.muscle === '' ? null : Number(form.muscle);
        if (fat !== null && (isNaN(fat) || fat < 1 || fat > 70)) {
            wx.showToast({ title: '体脂率填 1–70 之间的数', icon: 'none' });
            return;
        }
        if (muscle !== null && (isNaN(muscle) || muscle < 1 || muscle > 150)) {
            wx.showToast({ title: '肌肉量填 1–150 之间的数', icon: 'none' });
            return;
        }

        this.setData({ saving: true });
        const created = await api.createBodyTest({
            test_date: form.test_date,
            weight_kg: weight,
            body_fat: fat,
            muscle_kg: muscle,
            note: form.note || '',
            owner_name: this.ownerName || null,
        });
        this.setData({ saving: false });

        if (created.error) {
            wx.showToast({ title: api.friendlyMessage(created.error, '保存失败'), icon: 'none' });
            return;
        }
        wx.showToast({ title: '已保存', icon: 'none' });
        this.setData({
            formOpen: false,
            form: { test_date: todayString(), weight: '', fat: '', muscle: '', note: '' },
        });
        await this.loadData();
    },

    async handleDelete(event) {
        const id = event.currentTarget.dataset.id;
        const confirmed = await new Promise((resolve) => {
            wx.showModal({
                title: '删除这条体测',
                content: '删除后不可恢复',
                confirmText: '删除',
                confirmColor: '#FF6B3D',
                success: (res) => resolve(res.confirm),
                fail: () => resolve(false),
            });
        });
        if (!confirmed) return;
        const removed = await api.deleteBodyTest(id);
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
