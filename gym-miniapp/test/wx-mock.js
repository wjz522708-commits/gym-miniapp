// 测试用的 wx 全局对象：真实发网络请求，其余 UI 能力只记录调用，便于断言。
const https = require('node:https');
const crypto = require('node:crypto');

const log = [];
const storage = new Map();

const ui = {
    // 每个 showModal 依次取一个答案；用完后默认 true（点确认）
    modalAnswers: [],
    modalQueue() {
        return this.modalAnswers.length > 0 ? this.modalAnswers.shift() : true;
    },
    // 定位桩：默认 {lat,lng}；设为 'deny' / 'fail' 模拟拒绝与失败
    location: null,
};

function record(type, detail) {
    log.push({ type: type, detail: detail, at: Date.now() });
}

function nodeRequest(options) {
    return new Promise((resolve) => {
        const url = new URL(options.url);
        const method = (options.method || 'GET').toUpperCase();
        const body = options.data == null
            ? null
            : (typeof options.data === 'string' ? options.data : JSON.stringify(options.data));
        const headers = Object.assign({}, options.header || {});
        if (body !== null) {
            headers['Content-Length'] = Buffer.byteLength(body);
        }
        const started = Date.now();
        const req = https.request({
            hostname: url.hostname,
            port: url.port || 443,
            path: url.pathname + url.search,
            method: method,
            headers: headers,
        }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                const text = Buffer.concat(chunks).toString('utf8');
                let data = text;
                try {
                    data = JSON.parse(text);
                } catch (error) {
                    // 非 JSON 原样返回
                }
                const response = {
                    statusCode: res.statusCode,
                    header: res.headers,
                    data: data,
                    errMsg: 'request:ok',
                };
                record('request', { url: options.url, method: method, status: res.statusCode, ms: Date.now() - started });
                resolve(response);
            });
        });
        req.on('error', (error) => {
            record('request', { url: options.url, method: method, status: 0, error: error.message });
            resolve({ statusCode: 0, header: {}, data: null, errMsg: 'request:fail ' + error.message });
        });
        req.setTimeout(20000, () => req.destroy(new Error('timeout')));
        if (body !== null) req.write(body);
        req.end();
    });
}

function delay(callback) {
    setTimeout(callback, 0);
}

const wx = {
    request(options) {
        nodeRequest(options).then((res) => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
                if (options.success) options.success(res);
            } else if (options.fail) {
                // 把状态码和响应体带进 errMsg，方便定位 4xx 的具体原因
                const body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data || {});
                options.fail(Object.assign({}, res, {
                    errMsg: 'request:fail status=' + res.statusCode + ' body=' + String(body).slice(0, 400),
                }));
            }
            if (options.complete) options.complete(res);
        });
    },

    getRandomValues(options) {
        const length = (options && options.length) || 16;
        const bytes = crypto.randomBytes(length);
        const arr = new Uint8Array(length);
        for (let i = 0; i < length; i += 1) arr[i] = bytes[i];
        delay(() => {
            if (options && options.success) options.success({ randomValues: arr });
            if (options && options.complete) options.complete({ randomValues: arr });
        });
    },

    getStorageSync(key) {
        return storage.has(key) ? storage.get(key) : '';
    },
    setStorageSync(key, value) {
        storage.set(key, value);
    },
    removeStorageSync(key) {
        storage.delete(key);
    },
    clearStorageSync() {
        storage.clear();
    },

    showModal(options) {
        const answer = ui.modalQueue();
        record('modal', { title: options.title, content: options.content, answer: answer });
        delay(() => {
            if (options.success) options.success({ confirm: answer, cancel: !answer });
            if (options.complete) options.complete({ confirm: answer, cancel: !answer });
        });
    },
    showToast(options) {
        record('toast', { title: options.title, icon: options.icon });
        if (options.success) delay(() => options.success({}));
    },
    showLoading(options) {
        record('loading', { title: options.title });
    },
    hideLoading() {},

    switchTab(options) {
        record('switchTab', { url: options.url });
        if (options.success) delay(() => options.success({}));
        if (options.complete) delay(() => options.complete({}));
    },
    navigateTo(options) {
        record('navigateTo', { url: options.url });
        if (options.success) delay(() => options.success({}));
        if (options.complete) delay(() => options.complete({}));
    },
    navigateBack(options) {
        record('navigateBack', { delta: (options && options.delta) || 1 });
        if (options && options.success) delay(() => options.success({}));
        if (options && options.complete) delay(() => options.complete({}));
    },
    redirectTo(options) {
        record('redirectTo', { url: options.url });
        if (options.complete) delay(() => options.complete({}));
    },
    reLaunch(options) {
        record('reLaunch', { url: options.url });
        if (options.complete) delay(() => options.complete({}));
    },

    setNavigationBarTitle(options) {
        record('title', { title: options.title });
    },
    setClipboardData(options) {
        record('clipboard', { data: options.data });
        if (options.success) delay(() => options.success({}));
    },
    makePhoneCall(options) {
        record('call', { phoneNumber: options.phoneNumber });
        if (options.success) delay(() => options.success({}));
    },
    openLocation(options) {
        record('openLocation', { latitude: options.latitude, longitude: options.longitude, name: options.name });
        if (options.success) delay(() => options.success({}));
    },
    pageScrollTo(options) {
        record('scroll', { selector: options.selector });
    },
    stopPullDownRefresh() {
        record('stopPullDownRefresh', {});
    },
    requestPayment(options) {
        record('requestPayment', { package: options.package });
        delay(() => {
            if (options.fail) options.fail({ errMsg: 'requestPayment:fail 测试环境未接入' });
        });
    },
    login(options) {
        delay(() => {
            if (options.success) options.success({ code: 'mock-code' });
        });
    },

    // 定位：默认给门店附近的坐标，可由用例改 ui.location 控制返回或拒绝
    // 线上用 getFuzzyLocation（体育类目可自助开通），保留 getLocation 供旧用例兼容
    getFuzzyLocation(options) {
        record('getFuzzyLocation', { type: options && options.type });
        const position = ui.location;
        delay(() => {
            if (position === 'deny') {
                const err = { errMsg: 'getFuzzyLocation:fail auth deny' };
                if (options && options.fail) options.fail(err);
                if (options && options.complete) options.complete(err);
                return;
            }
            if (position === 'fail') {
                const err = { errMsg: 'getFuzzyLocation:fail system error' };
                if (options && options.fail) options.fail(err);
                if (options && options.complete) options.complete(err);
                return;
            }
            const res = {
                latitude: position && typeof position.lat === 'number' ? position.lat : 23.2685,
                longitude: position && typeof position.lng === 'number' ? position.lng : 113.4621,
                accuracy: 30,
                errMsg: 'getFuzzyLocation:ok',
            };
            if (options && options.success) options.success(res);
            if (options && options.complete) options.complete(res);
        });
    },
    getLocation(options) {
        record('getLocation', { type: options && options.type });
        const position = ui.location;
        delay(() => {
            if (position === 'deny') {
                const err = { errMsg: 'getLocation:fail auth deny' };
                if (options && options.fail) options.fail(err);
                if (options && options.complete) options.complete(err);
                return;
            }
            if (position === 'fail') {
                const err = { errMsg: 'getLocation:fail system error' };
                if (options && options.fail) options.fail(err);
                if (options && options.complete) options.complete(err);
                return;
            }
            const res = {
                latitude: position && typeof position.lat === 'number' ? position.lat : 23.2685,
                longitude: position && typeof position.lng === 'number' ? position.lng : 113.4621,
                accuracy: 30,
                errMsg: 'getLocation:ok',
            };
            if (options && options.success) options.success(res);
            if (options && options.complete) options.complete(res);
        });
    },
    getSetting(options) {
        const granted = ui.location !== 'deny';
        delay(() => {
            const res = { authSetting: { 'scope.userLocation': granted } };
            if (options && options.success) options.success(res);
            if (options && options.complete) options.complete(res);
        });
    },
    openSetting(options) {
        record('openSetting', {});
        const granted = ui.location !== 'deny';
        delay(() => {
            const res = { authSetting: { 'scope.userLocation': granted } };
            if (options && options.success) options.success(res);
            if (options && options.complete) options.complete(res);
        });
    },
    getSystemInfoSync() {
        return { statusBarHeight: 44, windowWidth: 375, windowHeight: 667, platform: 'devtools' };
    },
    getAccountInfoSync() {
        return { miniProgram: { appId: 'touristappid', envVersion: 'develop' } };
    },
    getWindowInfo() {
        return { statusBarHeight: 44, windowWidth: 375, windowHeight: 667 };
    },
    getMenuButtonBoundingClientRect() {
        return { top: 48, height: 32 };
    },
    onThemeChange() {},
    canIUse() {
        return true;
    },
    requestVirtualPayment(options) {
        record('requestVirtualPayment', {});
        if (options && options.fail) delay(() => options.fail({ errMsg: 'requestVirtualPayment:fail mock' }));
    },
    navigateToMiniProgram(options) {
        if (options && options.fail) delay(() => options.fail({ errMsg: 'navigateToMiniProgram:fail mock' }));
    },
};

function reset() {
    log.length = 0;
    storage.clear();
    ui.modalAnswers.length = 0;
    ui.location = null;
}

function take() {
    const copy = log.slice();
    log.length = 0;
    return copy;
}

module.exports = { wx: wx, log: log, ui: ui, storage: storage, reset: reset, take: take };
