// 登录组件：微信一键登录 + 手机号短信验证码登录。
// 微信登录用 wx.login 拿 code 交给云服务换会话；手机号走 sendOtp / verifyOtp。
//
// 输入框的关键约定（改之前务必看清）：
// 1. 手机号、验证码是**非受控**的——不绑 value、不绑 cursor。
//    渲染层只要收到 setData 就会把光标拨回开头，绑了 value 或 cursor 都会在打字时触发重渲染，
//    结果就是「一点光标就跳到前面、只能在末尾输入」。所以打字过程中**一次 setData 都不做**，
//    值只记在 this.phoneValue / this.codeValue，光标完全交给系统，中间插入、粘贴都正常。
// 2. 验证码倒计时不做每秒刷新（那会每秒重渲染一次，把正在输入的验证码光标打断），
//    改成发送后整段置灰 60 秒，到点再恢复一次。
// 3. 每个网络动作都包了超时，且无论成败都会把 sending / submitting 复位，
//    否则按钮会一直转圈（云服务偶发挂起时就是这个表现）。

const { cloud } = require('../../utils/cloud');
const mode = require('../../utils/mode');

const PHONE_RE = /^1\d{10}$/;
const COUNTDOWN_SECONDS = 60;
const REQUEST_TIMEOUT = 15000;

// 云服务返回的原始错误往往夹着 HTTP 状态码和 JSON，这里提取成一句人话
function readableError(error, fallback) {
    const raw = String((error && error.message) || '');
    if (!raw) return fallback;
    const described = raw.match(/"error_description"\s*:\s*"([^"]+)"/);
    const text = described ? described[1] : raw;
    if (/per minute|too many|rate limit|429|resource_exhausted/i.test(text)) {
        return '发送太频繁了，请 1 分钟后再试';
    }
    if (/未授权|touristappid|invalid appid/i.test(text)) {
        return '小程序还没授权给云服务，绑定正式 AppID 后才能用微信登录';
    }
    if (/未开通|not enabled|disabled|access_denied/i.test(text)) {
        return '该登录方式暂未开通，请换一种方式';
    }
    // 纯英文且很长的一般是原始报文，不再抛给用户
    if (text.length > 40 && !/[\u4e00-\u9fa5]/.test(text)) return fallback;
    return text;
}

// 网络请求兜底：到点没结果就当作失败，别让按钮永远转下去
function withTimeout(promise, ms, message) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error(message));
        }, ms);
        const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            fn(value);
        };
        Promise.resolve(promise).then(
            (value) => finish(resolve, value),
            (error) => finish(reject, error)
        );
    });
}

function readAppId() {
    try {
        const info = wx.getAccountInfoSync();
        return (info && info.miniProgram && info.miniProgram.appId) || '';
    } catch (error) {
        return '';
    }
}

function digitsOf(event, max) {
    const raw = String((event && event.detail && event.detail.value) || '');
    return raw.replace(/\D/g, '').slice(0, max);
}

Component({
    data: {
        sending: false,
        submitting: false,
        wechatLoading: false,
        cooldown: false,
        tip: '',
        error: '',
        // 审核演示：不发短信，任意 6 位数字即可进入
        demo: mode.demoLogin(),
    },

    lifetimes: {
        attached() {
            this.alive = true;
            this.phoneValue = '';
            this.codeValue = '';
            this.focusedField = '';
        },
        detached() {
            this.alive = false;
            this.stopCooldown();
        },
    },

    methods: {
        /* ---------- 输入：只记值，不重渲染 ---------- */

        onPhoneInput(event) {
            this.phoneValue = digitsOf(event, 11);
        },

        onPhoneFocus() {
            this.focusedField = 'phone';
        },

        // 失焦后才允许重渲染：这时候光标已经不重要了
        onPhoneBlur() {
            if (this.focusedField === 'phone') this.focusedField = '';
            if (this.data.error) this.setData({ error: '' });
        },

        onCodeInput(event) {
            this.codeValue = digitsOf(event, 6);
        },

        onCodeFocus() {
            this.focusedField = 'code';
        },

        onCodeBlur() {
            if (this.focusedField === 'code') this.focusedField = '';
            if (this.data.error) this.setData({ error: '' });
        },

        /* ---------- 微信一键登录 ---------- */

        async wechatLogin() {
            if (this.data.wechatLoading) return;
            this.setData({ wechatLoading: true, error: '', tip: '' });

            let loginCode = '';
            try {
                loginCode = await withTimeout(
                    new Promise((resolve, reject) => {
                        wx.login({
                            success: (res) => {
                                if (res && res.code) resolve(res.code);
                                else reject(new Error('微信没有返回登录凭证'));
                            },
                            fail: (err) => reject(new Error((err && err.errMsg) || '微信登录失败')),
                        });
                    }),
                    REQUEST_TIMEOUT,
                    '唤起微信超时，请重试'
                );
            } catch (error) {
                if (this.alive !== false) {
                    this.setData({ wechatLoading: false, error: readableError(error, '微信登录失败，请稍后重试') });
                }
                return;
            }

            let result;
            try {
                result = await withTimeout(
                    cloud.auth.signInWithWechat(loginCode, readAppId()),
                    REQUEST_TIMEOUT,
                    '登录超时，请检查网络后重试'
                );
            } catch (error) {
                result = { data: null, error: { message: (error && error.message) || '' } };
            }
            if (this.alive === false) return;
            this.setData({ wechatLoading: false });
            if (result.error) {
                this.setData({ error: readableError(result.error, '微信登录失败，请稍后重试') });
                return;
            }
            this.triggerEvent('signedin');
        },

        /* ---------- 手机号验证码 ---------- */

        async sendCode() {
            if (this.data.sending || this.data.cooldown) return;
            const phone = String(this.phoneValue || '');
            if (!PHONE_RE.test(phone)) {
                this.setData({ error: '请输入正确的 11 位手机号' });
                return;
            }
            this.setData({ sending: true, error: '', tip: '' });
            let sent;
            try {
                sent = await withTimeout(
                    cloud.auth.sendOtp({ phone: phone }),
                    REQUEST_TIMEOUT,
                    '发送超时，请检查网络后重试'
                );
            } catch (error) {
                sent = { data: null, error: { message: (error && error.message) || '' } };
            }
            if (this.alive === false) return;
            this.setData({ sending: false });
            if (sent.error) {
                this.setData({ error: readableError(sent.error, '验证码发送失败，请重试') });
                return;
            }
            this.challenge = {
                phone: phone,
                verificationId: sent.data.verificationId,
                isExistingUser: sent.data.isExistingUser,
            };
            this.setData({ tip: this.data.demo ? '体验版无需短信，输入任意 6 位数字即可' : '验证码已发送，请查收短信', cooldown: true });
            this.startCooldown();
        },

        async submit() {
            if (this.data.submitting) return;
            const phone = String(this.phoneValue || '');
            const code = String(this.codeValue || '');
            if (!PHONE_RE.test(phone)) {
                this.setData({ error: '请输入正确的 11 位手机号' });
                return;
            }
            if (code === '') {
                this.setData({ error: '请输入短信收到的验证码' });
                return;
            }
            const pending = this.challenge;
            if (!pending || pending.phone !== phone) {
                this.setData({ error: '请先获取当前手机号的验证码' });
                return;
            }
            this.setData({ submitting: true, error: '', tip: '' });
            let completed;
            try {
                completed = await withTimeout(
                    cloud.auth.verifyOtp({
                        phone: pending.phone,
                        verificationId: pending.verificationId,
                        isExistingUser: pending.isExistingUser,
                        token: code,
                    }),
                    REQUEST_TIMEOUT,
                    '登录超时，请检查网络后重试'
                );
            } catch (error) {
                completed = { data: null, error: { message: (error && error.message) || '' } };
            }
            if (this.alive === false) return;
            // 无论成功失败先停转，错误文案随后再写
            this.setData({ submitting: false });
            if (completed.error) {
                this.setData({ error: readableError(completed.error, '登录失败，请重试') });
                return;
            }
            this.challenge = null;
            this.codeValue = '';
            this.setData({ tip: '' });
            this.triggerEvent('signedin');
        },

        // 整段冷却，不做每秒刷新，避免打字时被打断
        startCooldown() {
            this.stopCooldown();
            const release = () => {
                // 用户正在输入时先不重渲染，等失焦后再放开按钮
                if (this.focusedField) {
                    this.cooldownTimer = setTimeout(release, 1000);
                    return;
                }
                this.cooldownTimer = null;
                this.setData({ cooldown: false });
            };
            this.cooldownTimer = setTimeout(release, COUNTDOWN_SECONDS * 1000);
        },

        stopCooldown() {
            if (this.cooldownTimer) {
                clearTimeout(this.cooldownTimer);
                this.cooldownTimer = null;
            }
        },
    },
});
