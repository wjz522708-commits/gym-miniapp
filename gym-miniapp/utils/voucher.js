// 券核销：抖音来客 / 美团点评。
//
// 平台接口必须由服务端调：抖音要 client_token + poi_id，美团要 appKey/appSecret + session 签名，
// 密钥不能进小程序包。所以这里只做三件事：
//   1. 券码清洗与格式校验、平台识别
//   2. 调门店自己的核销网关（REDEEM_ENDPOINT）
//   3. 把结果落到 vouchers 表，供「核销记录」查看
//
// REDEEM_ENDPOINT 为空时降级为「登记待核销」，绝不假装核销成功。
// 网关示例见项目根目录 server/voucher/。

const { cloud } = require('./cloud');
const { createTableAccess } = require('./workbuddy-data-access');

// 门店核销网关。配好就能真实核销；留空走「登记待核销」。
const REDEEM_ENDPOINT = '';
const REDEEM_TOKEN = '';
// 抖音 poi_id / 美团 open_shop_uuid，由服务端按门店映射，小程序只传门店代号
const STORE_CODE = 'gzlg-01';
const REDEEM_TIMEOUT = 15000;

const PLATFORMS = [
    {
        key: 'douyin',
        name: '抖音',
        badge: '抖',
        color: '#161823',
        tone: 'dark',
        hint: '抖音来客团购券，8–20 位数字',
        placeholder: '输入抖音券码',
    },
    {
        key: 'meituan',
        name: '美团',
        badge: '美',
        color: '#ffc300',
        tone: 'yellow',
        hint: '美团 / 大众点评团购券，8–20 位数字',
        placeholder: '输入美团券码',
    },
];

const CODE_RE = /^\d{8,20}$/;

const vouchers = createTableAccess(cloud, {
    table: 'vouchers',
    columns: ['id', 'platform', 'code', 'coupon_name', 'face_cents', 'status', 'channel', 'operator', 'message', 'redeemed_at', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
    fromRow: (row) => Object.assign({}, row, { face_cents: Number(row.face_cents) || 0 }),
});

function platformOf(key) {
    return PLATFORMS.filter((item) => item.key === key)[0] || null;
}

// 去掉空格、短横线、全角字符，字母统一大写
function normalize(raw) {
    return String(raw || '')
        .replace(/[\s\u3000-]/g, '')
        .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
        .toUpperCase();
}

// 扫码结果可能是短链，能取到券码参数就取，取不到就整串交给网关解析
function extractCode(raw) {
    const text = String(raw || '').trim();
    if (!/^https?:\/\//i.test(text)) return text;
    const matched = text.match(/[?&](?:code|certificate_code|cert_code|receipt_code)=([^&#]+)/i);
    return matched ? decodeURIComponent(matched[1]) : text;
}

function validate(platformKey, raw) {
    const platform = platformOf(platformKey);
    if (!platform) return { ok: false, message: '请先选择券平台' };
    const code = extractCode(normalize(raw));
    if (code === '') return { ok: false, message: '请输入或扫描券码' };
    if (/^https?:\/\//i.test(code)) {
        // 短链形态的二维码，交给网关解析
        return { ok: true, platform: platform, code: code, kind: 'url' };
    }
    if (!CODE_RE.test(code)) {
        return { ok: false, message: `${platform.name}券码是 8–20 位数字，请核对后重试` };
    }
    return { ok: true, platform: platform, code: code, kind: 'code' };
}

function isReady() {
    return REDEEM_ENDPOINT !== '';
}

function statusText(status) {
    if (status === 'redeemed') return '已核销';
    if (status === 'pending') return '待核销';
    if (status === 'failed') return '核销失败';
    if (status === 'expired') return '已过期';
    return '处理中';
}

function pad(value) {
    return value < 10 ? `0${value}` : String(value);
}

function formatTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value).replace('T', ' ').slice(0, 16);
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function maskCode(code) {
    const text = String(code || '');
    if (text.length <= 8) return text;
    return `${text.slice(0, 4)} **** ${text.slice(-4)}`;
}

function recordView(row) {
    const platform = platformOf(row.platform) || { name: row.platform || '券', badge: '券', color: '#8b949e' };
    const cents = Number(row.face_cents) || 0;
    return {
        id: row.id,
        platformKey: platform.key || row.platform,
        platformName: platform.name,
        badge: platform.badge,
        color: platform.color,
        code: maskCode(row.code),
        couponName: row.coupon_name || `${platform.name}团购券`,
        faceText: cents > 0 ? `¥${(cents / 100).toFixed(2)}` : '',
        status: row.status,
        statusText: statusText(row.status),
        timeText: formatTime(row.redeemed_at || row.created_at),
        message: row.message || '',
        isOk: row.status === 'redeemed',
    };
}

function postToGateway(payload) {
    return new Promise((resolve, reject) => {
        const header = { 'content-type': 'application/json' };
        if (REDEEM_TOKEN) header.authorization = `Bearer ${REDEEM_TOKEN}`;
        wx.request({
            url: REDEEM_ENDPOINT,
            method: 'POST',
            timeout: REDEEM_TIMEOUT,
            header: header,
            data: payload,
            success: (res) => resolve(res),
            fail: (err) => reject(new Error((err && err.errMsg) || '网络异常')),
        });
    });
}

async function writeRecord(payload) {
    const created = await vouchers.create(payload);
    if (created.error) return { error: created.error };
    return { record: created.data };
}

// 真实核销：调网关 → 成功才写 redeemed
async function redeem(options) {
    const checked = validate(options.platform, options.code);
    if (!checked.ok) return { ok: false, message: checked.message };
    if (!isReady()) {
        return { ok: false, notReady: true, message: '核销网关还没配置，暂时只能登记' };
    }

    let response;
    try {
        response = await postToGateway({
            platform: checked.platform.key,
            code: checked.code,
            kind: checked.kind,
            store: STORE_CODE,
        });
    } catch (error) {
        return { ok: false, message: error.message || '网络异常，请重试' };
    }

    const body = (response && response.data) || {};
    const passed = response.statusCode >= 200 && response.statusCode < 300 && body.ok === true;
    if (!passed) {
        const message = body.message || `核销失败（${(response && response.statusCode) || '无响应'}）`;
        await writeRecord({
            platform: checked.platform.key,
            code: checked.code,
            status: 'failed',
            channel: 'api',
            message: message,
        });
        return { ok: false, message: message };
    }

    const saved = await writeRecord({
        platform: checked.platform.key,
        code: checked.code,
        coupon_name: body.couponName || '',
        face_cents: Number(body.faceCents) || 0,
        status: 'redeemed',
        channel: 'api',
        operator: body.operator || '自助核销',
        message: body.message || '',
        redeemed_at: new Date().toISOString(),
    });
    if (saved.error) {
        if (saved.error.code === '23505') {
            return { ok: false, message: '这张券已经核销过了，不要重复提交' };
        }
        return { ok: true, message: '平台已核销成功，但记录没存上', record: null };
    }
    return {
        ok: true,
        message: '核销成功',
        record: recordView(saved.record),
        couponName: body.couponName || '',
        faceCents: Number(body.faceCents) || 0,
    };
}

// 降级：只登记，等前台用商家端核销
async function registerPending(options) {
    const checked = validate(options.platform, options.code);
    if (!checked.ok) return { ok: false, message: checked.message };
    const saved = await writeRecord({
        platform: checked.platform.key,
        code: checked.code,
        status: 'pending',
        channel: 'manual',
        message: options.note || '已登记，请到前台由店员核销',
    });
    if (saved.error) {
        if (saved.error.code === '23505') return { ok: false, message: '这张券已经登记过了' };
        if (saved.error.code === '42501') return { ok: false, message: '请先登录后再登记券码' };
        return { ok: false, message: '登记失败，请重试' };
    }
    return { ok: true, message: '已登记，到店出示券码由店员核销', record: recordView(saved.record) };
}

async function listRecords() {
    const result = await vouchers.list();
    if (result.error) return { data: [], error: result.error };
    return { data: (result.data || []).map(recordView), error: null };
}

module.exports = {
    PLATFORMS,
    platformOf,
    normalize,
    extractCode,
    validate,
    isReady,
    statusText,
    recordView,
    redeem,
    registerPending,
    listRecords,
};
