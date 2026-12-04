// 动态入场码。
//
// 算法：以「用户标识 + 时间片序号」做 FNV-1a 哈希，取模得到 6 位数字，每 60 秒变一次。
// 门禁端只要用同一份算法和同一个时间片，就能算出同样的码并校验，无需联网请求。
//
// 注意：这只是凭证的生成规则。真正开门还需要门禁设备侧做校验，
// 并且服务端应额外核对会员是否在有效期内（本项目里由首页的会员状态拦住）。
const SLOT_SECONDS = 60;

function fnv1a(text) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        // 乘以 16777619 并用 >>> 0 保持 32 位无符号
        hash = (hash * 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function slotIndex(now) {
    return Math.floor((now || Date.now()) / (SLOT_SECONDS * 1000));
}

function pad6(value) {
    const text = String(value);
    return text.length >= 6 ? text : '000000'.slice(text.length) + text;
}

// 返回 { code: '482913', slot: 时间片, remain: 剩余秒数, progress: 0-1 }
function buildEntryCode(seed, now) {
    const stamp = now || Date.now();
    const slot = slotIndex(stamp);
    const hash = fnv1a(`${seed || 'guest'}|${slot}`);
    const code = pad6(hash % 1000000);
    const elapsed = Math.floor((stamp % (SLOT_SECONDS * 1000)) / 1000);
    const remain = SLOT_SECONDS - elapsed;
    return {
        code,
        slot,
        remain,
        progress: remain / SLOT_SECONDS,
    };
}

module.exports = { SLOT_SECONDS, buildEntryCode, slotIndex };
