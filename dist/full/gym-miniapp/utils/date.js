// 日期工具：统一用本地时间的 YYYY-MM-DD 字符串作为业务主键的一部分。
const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const DAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(value) {
    return value < 10 ? `0${value}` : `${value}`;
}

function formatDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseDate(text) {
    const parts = String(text).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function todayString() {
    return formatDate(new Date());
}

function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(dateText, days) {
    const base = dateText ? parseDate(dateText) : startOfDay(new Date());
    return formatDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + days));
}

// b - a 的自然日天数，正数表示 b 在 a 之后。
function daysBetween(a, b) {
    const left = parseDate(a).getTime();
    const right = parseDate(b).getTime();
    return Math.round((right - left) / DAY_MS);
}

// 以周一为一周起点，返回本周 7 天的日期字符串。
function weekDates(offsetWeeks) {
    const today = startOfDay(new Date());
    const weekday = today.getDay();
    const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMonday + (offsetWeeks || 0) * 7);
    const list = [];
    for (let index = 0; index < 7; index += 1) {
        const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
        list.push({
            date: formatDate(day),
            monthDay: `${day.getMonth() + 1}/${day.getDate()}`,
            dayLabel: DAY_LABELS[day.getDay()],
            isToday: formatDate(day) === formatDate(today),
        });
    }
    return list;
}

// 从今天起连续 count 天，用于预约选日期。
function futureDays(count) {
    const today = startOfDay(new Date());
    const list = [];
    for (let index = 0; index < count; index += 1) {
        const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
        list.push({
            date: formatDate(day),
            monthDay: `${day.getMonth() + 1}/${day.getDate()}`,
            dayLabel: DAY_LABELS[day.getDay()],
            weekLabel: WEEK_LABELS[day.getDay()],
            isToday: index === 0,
            isTomorrow: index === 1,
        });
    }
    return list;
}

function todayLabel() {
    const now = new Date();
    return `${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${WEEK_LABELS[now.getDay()]}`;
}

function isPast(dateText) {
    return parseDate(dateText).getTime() < startOfDay(new Date()).getTime();
}

// 连续打卡天数：从今天（或昨天）向前数连续日期。
function streakDays(dateStrings) {
    const set = {};
    (dateStrings || []).forEach((item) => {
        set[item] = true;
    });
    const cursor = startOfDay(new Date());
    if (!set[formatDate(cursor)]) {
        cursor.setDate(cursor.getDate() - 1);
        if (!set[formatDate(cursor)]) {
            return 0;
        }
    }
    let count = 0;
    while (set[formatDate(cursor)]) {
        count += 1;
        cursor.setDate(cursor.getDate() - 1);
    }
    return count;
}

// 数据库返回的 timestamptz 是 ISO 字符串，这里按本地时区格式化。
function formatTime(isoText) {
    if (!isoText) return '';
    const date = new Date(isoText);
    if (isNaN(date.getTime())) return '';
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatDateTime(isoText) {
    if (!isoText) return '';
    const date = new Date(isoText);
    if (isNaN(date.getTime())) return '';
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

// 相对日期文案：今天 / 明天 / 3 天后
function relativeDay(dateText) {
    const diff = daysBetween(todayString(), dateText);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === 2) return '后天';
    if (diff > 0) return `${diff} 天后`;
    if (diff === -1) return '昨天';
    return `${Math.abs(diff)} 天前`;
}

module.exports = {
    WEEK_LABELS,
    DAY_LABELS,
    formatDate,
    parseDate,
    todayString,
    todayLabel,
    weekDates,
    futureDays,
    addDays,
    daysBetween,
    isPast,
    streakDays,
    formatTime,
    formatDateTime,
    relativeDay,
};
