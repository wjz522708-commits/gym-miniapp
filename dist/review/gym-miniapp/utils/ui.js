// 自定义导航栏尺寸：状态栏高度 + 胶囊所在行的 44px。
function navMetrics() {
    let info = {};
    try {
        info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    } catch (error) {
        info = {};
    }
    const statusBar = info.statusBarHeight || 20;
    return {
        statusBar: statusBar,
        navBar: statusBar + 44,
    };
}

module.exports = { navMetrics };
