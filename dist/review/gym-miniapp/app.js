const { cloud } = require('./utils/cloud');

App({
    globalData: {
        appName: '温哥健身',
        weeklyGoal: 4,
    },

    // 会话只缓存一次 Promise，登录 / 退出后由页面重置，避免每页重复请求。
    ensureSession() {
        if (!this.sessionPromise) {
            this.sessionPromise = cloud.auth.getSession();
        }
        return this.sessionPromise;
    },

    resetSession() {
        this.sessionPromise = null;
    },
});
