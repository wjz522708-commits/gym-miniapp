// 学生认证：提交姓名/学校/学号，落到 students 表等待门店审核。
// 输入框不做受控绑定（打字期间不 setData），避免光标被渲染层拨回开头。
const api = require('../../utils/api');
const { readSession } = require('../../utils/session');
const { formatDateTime } = require('../../utils/date');

const STATUS = {
    pending: { text: '审核中', desc: '门店会在 1 个工作日内完成核验，通过后即可享受学生价' },
    approved: { text: '已通过', desc: '已核验学籍，学生价套餐在门店前台开通' },
    rejected: { text: '未通过', desc: '学籍信息核验未通过，可重新提交或联系门店' },
};

function clean(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
}

Page({
    data: {
        signedIn: false,
        loading: true,
        hasRecord: false,
        record: null,
        statusText: '',
        statusDesc: '',
        statusKey: '',
        submittedText: '',
        submitting: false,
    },

    onLoad() {
        this.realName = '';
        this.school = '';
        this.studentNo = '';
        this.grade = '';
    },

    onShow() {
        this.restore();
    },

    async restore() {
        const { session } = await readSession();
        if (!session) {
            this.setData({ loading: false, signedIn: false, hasRecord: false, record: null });
            return;
        }
        this.setData({ signedIn: true });
        const result = await api.listStudents();
        if (result.error) {
            this.setData({ loading: false });
            wx.showToast({ title: api.friendlyMessage(result.error, '认证信息加载失败'), icon: 'none' });
            return;
        }
        const record = (result.data || [])[0] || null;
        this.applyRecord(record);
    },

    applyRecord(record) {
        if (!record) {
            this.setData({ loading: false, hasRecord: false, record: null, statusText: '', statusDesc: '', statusKey: '' });
            return;
        }
        const meta = STATUS[record.status] || STATUS.pending;
        this.setData({
            loading: false,
            hasRecord: true,
            record: {
                realName: record.real_name,
                school: record.school,
                studentNo: record.student_no,
                grade: record.grade || '',
            },
            statusKey: record.status || 'pending',
            statusText: meta.text,
            statusDesc: meta.desc,
            submittedText: formatDateTime(record.created_at) || '',
        });
    },

    onRealNameInput(event) {
        this.realName = event.detail.value;
    },

    onSchoolInput(event) {
        this.school = event.detail.value;
    },

    onStudentNoInput(event) {
        this.studentNo = String(event.detail.value || '').replace(/[^0-9a-zA-Z]/g, '');
    },

    onGradeInput(event) {
        this.grade = event.detail.value;
    },

    async submit() {
        if (this.data.submitting) return;
        if (!this.data.signedIn) {
            wx.showToast({ title: '请先在个人中心登录', icon: 'none' });
            wx.switchTab({ url: '/pages/profile/profile' });
            return;
        }
        const realName = clean(this.realName);
        const school = clean(this.school);
        const studentNo = clean(this.studentNo);
        if (realName.length < 2) {
            wx.showToast({ title: '请填写真实姓名', icon: 'none' });
            return;
        }
        if (school.length < 2) {
            wx.showToast({ title: '请填写学校全称', icon: 'none' });
            return;
        }
        if (studentNo.length < 4) {
            wx.showToast({ title: '学号至少 4 位', icon: 'none' });
            return;
        }

        this.setData({ submitting: true });
        const created = await api.createStudent({
            real_name: realName,
            school: school,
            student_no: studentNo,
            grade: clean(this.grade) || null,
            status: 'pending',
        });
        this.setData({ submitting: false });
        if (created.error) {
            if (created.error.code === '23505') {
                wx.showToast({ title: '已经提交过认证了', icon: 'none' });
                await this.restore();
                return;
            }
            wx.showToast({ title: api.friendlyMessage(created.error, '提交失败，请重试'), icon: 'none' });
            return;
        }
        this.applyRecord(created.data);
        wx.showToast({ title: '已提交，等待审核', icon: 'none' });
    },

    // 被驳回后重新提交：清掉旧记录再填一次
    async reapply() {
        if (!this.data.record) return;
        const confirmed = await new Promise((resolve) => {
            wx.showModal({
                title: '重新提交',
                content: '重新填写会覆盖当前认证信息，需要门店再次审核。',
                confirmText: '重新填写',
                cancelText: '算了',
                success: (res) => resolve(res.confirm),
                fail: () => resolve(false),
            });
        });
        if (!confirmed) return;
        this.setData({ hasRecord: false });
    },

    goMember() {
        wx.switchTab({ url: '/pages/member/member' });
    },

    callGym() {
        const { GYM } = require('../../data/gym');
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },

    goLogin() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});
