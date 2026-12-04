// 极简小程序运行时：把真实页面 / 组件 / app 的 JS 加载进来，构造可调用的实例。
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

let registered = null;

global.Page = (config) => {
    registered = { type: 'page', config: config };
};
global.Component = (config) => {
    registered = { type: 'component', config: config };
};
global.App = (config) => {
    registered = { type: 'app', config: config };
};

function loadModule(relPath) {
    const full = path.resolve(ROOT, relPath);
    delete require.cache[require.resolve(full)];
    registered = null;
    require(full);
    if (!registered) throw new Error(relPath + ' 没有调用 Page/Component/App');
    return registered;
}

function setPath(target, keyPath, value) {
    const keys = String(keyPath).replace(/\[(\d+)\]/g, '.$1').split('.');
    let cursor = target;
    for (let index = 0; index < keys.length - 1; index += 1) {
        const key = keys[index];
        if (cursor[key] === null || cursor[key] === undefined) {
            cursor[key] = /^\d+$/.test(keys[index + 1]) ? [] : {};
        }
        cursor = cursor[key];
    }
    cursor[keys[keys.length - 1]] = value;
}

function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function makeTabBar() {
    return {
        data: { selected: -1 },
        setData(patch) {
            Object.assign(this.data, patch);
        },
    };
}

function createApp() {
    const reg = loadModule('app.js');
    const app = Object.assign({}, reg.config);
    app.globalData = clone(reg.config.globalData || {});
    global.getApp = () => app;
    return app;
}

function createPage(relPath, options) {
    const opts = options || {};
    const reg = loadModule(relPath);
    const inst = Object.assign({}, reg.config);
    inst.data = clone(reg.config.data || {});
    inst.route = relPath.replace(/\.js$/, '');
    inst.tabBar = makeTabBar();
    inst.getTabBar = function getTabBar() {
        return this.tabBar;
    };
    inst.setData = function setData(patch, callback) {
        Object.keys(patch || {}).forEach((key) => setPath(this.data, key, patch[key]));
        if (typeof callback === 'function') callback();
    };
    if (opts.skipOnLoad !== true && typeof inst.onLoad === 'function') {
        inst.onLoad(opts.query === undefined ? {} : opts.query);
    }
    return inst;
}

function createComponent(relPath) {
    const reg = loadModule(relPath);
    const config = reg.config;
    const inst = {};
    inst.data = clone(config.data || {});
    Object.keys(config.methods || {}).forEach((name) => {
        inst[name] = config.methods[name];
    });
    Object.assign(inst, config.lifetimes || {});
    inst.events = [];
    inst.setData = function setData(patch, callback) {
        Object.keys(patch || {}).forEach((key) => setPath(this.data, key, patch[key]));
        if (typeof callback === 'function') callback();
    };
    inst.triggerEvent = function triggerEvent(name, detail) {
        this.events.push({ name: name, detail: detail });
    };
    return inst;
}

module.exports = { ROOT: ROOT, loadModule: loadModule, createApp: createApp, createPage: createPage, createComponent: createComponent };
