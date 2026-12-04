// 定位与距离：拿到用户当前位置，算出到门店的直线距离。
// 位置只缓存在本地 5 分钟，不上传、不落库。
const { GYM } = require('../data/gym');

const CACHE_KEY = 'geoPosition';
const CACHE_TTL = 5 * 60 * 1000;
const EARTH_RADIUS = 6371000;

function toRad(deg) {
    return (Number(deg) * Math.PI) / 180;
}

// Haversine：两点球面距离（米）。GCJ-02 坐标在市区尺度下误差可忽略。
function haversine(lat1, lng1, lat2, lng2) {
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(a)));
}

// 展示规则：1km 内按 10m 取整，10km 内保留一位小数，再远取整
function formatDistance(meters) {
    const value = Number(meters);
    if (!isFinite(value) || value < 0) return '';
    if (value < 50) return '50m 内';
    if (value < 1000) return `${Math.round(value / 10) * 10}m`;
    const km = value / 1000;
    if (km < 10) return `${km.toFixed(1)}km`;
    if (km < 100) return `${Math.round(km)}km`;
    return '100km 以上';
}

function readCache(now) {
    const cached = wx.getStorageSync(CACHE_KEY);
    if (!cached || typeof cached !== 'object') return null;
    const lat = Number(cached.lat);
    const lng = Number(cached.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    if (now - Number(cached.ts || 0) > CACHE_TTL) return null;
    return { lat: lat, lng: lng, ts: Number(cached.ts || 0) };
}

function writeCache(position) {
    wx.setStorageSync(CACHE_KEY, {
        lat: position.lat,
        lng: position.lng,
        ts: Date.now(),
    });
}

function clearCache() {
    wx.removeStorageSync(CACHE_KEY);
}

function locationError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function isDenied(errMsg) {
    return /auth deny|auth denied|authorize|permission/i.test(String(errMsg || ''));
}

// 不调用任何定位接口。
// 原因：wx.getLocation 只对特定类目开放（体育类目不在名单），wx.getFuzzyLocation
// 后台开通一直未生效，且微信提审会检测这两个接口，未开通直接拦截上传。
// 改成「点击查看门店位置」：wx.openLocation 无需申请权限，用户点一下就能导航。
function requestPosition() {
    return Promise.reject(locationError('本版本不使用定位接口', 'LOCATION_DISABLED'));
}

// 打开微信内置地图导航到门店（无需任何接口权限）
function openStoreLocation() {
    return new Promise((resolve) => {
        if (typeof wx.openLocation !== 'function') {
            resolve(false);
            return;
        }
        wx.openLocation({
            latitude: GYM.position.lat,
            longitude: GYM.position.lng,
            name: GYM.fullName,
            address: GYM.address,
            scale: 18,
            success: () => resolve(true),
            fail: () => resolve(false),
        });
    });
}

// 测量到门店的距离：先看缓存，再调定位。
async function measure(options) {
    const fresh = Boolean(options && options.fresh);
    const now = Date.now();
    let position = fresh ? null : readCache(now);
    let cached = Boolean(position);
    if (!position) {
        position = await requestPosition();
        writeCache(position);
        cached = false;
    }
    const meters = haversine(position.lat, position.lng, GYM.position.lat, GYM.position.lng);
    return {
        meters: Math.round(meters),
        text: formatDistance(meters),
        cached: cached,
        position: position,
    };
}

// 被拒绝过定位时，引导去设置页重新授权
function openSetting() {
    return new Promise((resolve) => {
        if (typeof wx.openSetting !== 'function') {
            resolve(false);
            return;
        }
        wx.openSetting({
            success: (res) => resolve(Boolean(res && res.authSetting && res.authSetting['scope.userLocation'])),
            fail: () => resolve(false),
        });
    });
}

module.exports = {
    CACHE_TTL,
    haversine,
    formatDistance,
    measure,
    openStoreLocation,
    openSetting,
    clearCache,
    isDenied,
};
