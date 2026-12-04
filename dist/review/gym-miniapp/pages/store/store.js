// 门店信息：地址、营业时间、电话、区域设施与到店须知，全部来自 data/gym.js。
const { GYM } = require('../../data/gym');
const geo = require('../../utils/geo');

Page({
    data: {
        gym: GYM,
        phoneText: '',
        distanceText: '定位中…',
        distanceState: 'loading',
    },

    onLoad() {
        // 电话分段显示，方便核对
        const phone = String(GYM.phone || '');
        this.setData({
            phoneText: phone.length === 11 ? `${phone.slice(0, 3)} ${phone.slice(3, 7)} ${phone.slice(7)}` : phone,
        });
    },

    onShow() {
        this.updateDistance();
    },

    // 不申请定位权限：标签直接显示「导航到店」
    async updateDistance() {
        this.setData({ distanceState: 'ok', distanceText: '导航到店' });
    },

    onTapDistance() {
        geo.openStoreLocation().then((opened) => {
            if (!opened) wx.showToast({ title: '暂时无法打开地图', icon: 'none' });
        });
    },

    callGym() {
        wx.makePhoneCall({ phoneNumber: GYM.phone });
    },

    // 用微信内置地图（腾讯地图）导航，坐标与距离计算用的是同一套 GCJ-02
    openMap() {
        if (typeof wx.openLocation !== 'function') {
            wx.showToast({ title: '当前环境不支持导航', icon: 'none' });
            return;
        }
        wx.openLocation({
            latitude: GYM.position.lat,
            longitude: GYM.position.lng,
            name: GYM.fullName,
            address: GYM.address,
            scale: 18,
        });
    },

    copyAddress() {
        wx.setClipboardData({
            data: GYM.address,
            success: () => wx.showToast({ title: '地址已复制', icon: 'none' }),
        });
    },

    copyWifi() {
        wx.setClipboardData({
            data: 'WIFI：Wenge-Gym / 密码：wenge2026',
            success: () => wx.showToast({ title: 'WIFI 信息已复制', icon: 'none' }),
        });
    },

    goHome() {
        wx.switchTab({ url: '/pages/home/home' });
    },

    goAgreement() {
        wx.navigateTo({ url: '/pages/agreement/agreement' });
    },
});
