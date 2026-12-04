// 验券核销：抖音来客 / 美团点评团购券。
// 券码输入框同样是非受控的（不绑 value），避免微信把光标拨回开头导致输入倒序。
// 清空靠 showInput 重建节点，而不是 setData 回写 value。

const { GYM } = require('../../data/gym');
const { readSession } = require('../../utils/session');
const voucher = require('../../utils/voucher');

Page({
    data: {
        gym: GYM,
        platforms: voucher.PLATFORMS,
        platformKey: 'douyin',
        platform: voucher.platformOf('douyin'),
        codeFilled: false,
        showInput: true,
        redeeming: false,
        signedIn: false,
        gatewayReady: false,
        result: null,
        records: [],
        recordsLoading: true,
    },

    onLoad() {
        this.codeValue = '';
        this.setData({ gatewayReady: voucher.isReady() });
        this.restore();
    },

    onShow() {
        if (this.loadedOnce) this.restore();
        this.loadedOnce = true;
    },

    async restore() {
        const { session } = await readSession();
        this.setData({ signedIn: !!session });
        if (!session) {
            this.setData({ records: [], recordsLoading: false });
            return;
        }
        const result = await voucher.listRecords();
        this.setData({ records: result.data, recordsLoading: false });
    },

    /* ---------- 交互 ---------- */

    switchPlatform(event) {
        const key = event.currentTarget.dataset.key;
        if (key === this.data.platformKey) return;
        this.setData({
            platformKey: key,
            platform: voucher.platformOf(key),
            result: null,
        });
    },

    onCodeInput(event) {
        const raw = String((event && event.detail && event.detail.value) || '');
        this.codeValue = raw;
        const filled = raw.length > 0;
        if (filled !== this.data.codeFilled) this.setData({ codeFilled: filled });
        if (this.data.result && !this.data.result.ok) this.setData({ result: null });
    },

    onScan() {
        wx.scanCode({
            onlyFromCamera: false,
            scanType: ['qrCode', 'barCode'],
            success: (res) => {
                const raw = (res && (res.result || res.path)) || '';
                if (!raw) return;
                this.codeValue = raw;
                this.setData({ codeFilled: true, result: null });
                if (this.data.gatewayReady) this.submit();
            },
            fail: () => {},
        });
    },

    async submit() {
        if (this.data.redeeming) return;
        if (!this.data.signedIn) {
            this.goLogin();
            return;
        }
        const checked = voucher.validate(this.data.platformKey, this.codeValue || '');
        if (!checked.ok) {
            this.setData({ result: { ok: false, title: '券码填得不对', desc: checked.message } });
            return;
        }
        this.setData({ redeeming: true, result: null });
        const outcome = await voucher.redeem({
            platform: this.data.platformKey,
            code: this.codeValue || '',
        });
        this.setData({ redeeming: false });
        this.afterRedeem(outcome);
    },

    async registerOnly() {
        if (this.data.redeeming) return;
        if (!this.data.signedIn) {
            this.goLogin();
            return;
        }
        const checked = voucher.validate(this.data.platformKey, this.codeValue || '');
        if (!checked.ok) {
            this.setData({ result: { ok: false, title: '券码填得不对', desc: checked.message } });
            return;
        }
        this.setData({ redeeming: true, result: null });
        const outcome = await voucher.registerPending({
            platform: this.data.platformKey,
            code: this.codeValue || '',
        });
        this.setData({ redeeming: false });
        this.afterRedeem(outcome);
    },

    afterRedeem(outcome) {
        if (!outcome.ok) {
            if (outcome.notReady) {
                this.showGatewayHelp();
                return;
            }
            this.setData({ result: { ok: false, title: '没核销成功', desc: outcome.message } });
            this.restore();
            return;
        }
        const record = outcome.record || null;
        this.setData({
            result: {
                ok: true,
                title: outcome.message || '核销成功',
                desc: record
                    ? `${record.couponName}${record.faceText ? ' · ' + record.faceText : ''} · ${record.timeText}`
                    : '记录已提交',
            },
        });
        this.clearCode();
        this.restore();
    },

    // 通过重建节点清空输入框，避免受控 value 把光标拨回开头
    clearCode() {
        this.codeValue = '';
        this.setData({ showInput: false, codeFilled: false });
        setTimeout(() => this.setData({ showInput: true }), 30);
    },

    showGatewayHelp() {
        wx.showModal({
            title: '为什么不能直接核销',
            content: '抖音和美团都要求用商家密钥在服务端签名调用，密钥不能放进小程序。\n\n把服务端核销网关配到 utils/voucher.js 的 REDEEM_ENDPOINT，就能一键真核销。现在可以先登记，到店由店员核销。',
            showCancel: false,
            confirmText: '知道了',
            confirmColor: '#1554c0',
        });
    },

    goLogin() {
        wx.showToast({ title: '请先在个人中心登录', icon: 'none' });
        wx.switchTab({ url: '/pages/profile/profile' });
    },

    callGym() {
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },
});
