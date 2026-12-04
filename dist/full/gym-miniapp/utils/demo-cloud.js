// 审核演示数据层：只有「审核版 + 演示登录」时才启用。
// 目的很单纯——审核员收不到短信，但必须能点进每个功能看到内容。
// 数据全部留在本机 storage，不写云端，不会污染真实用户数据。
//
// 接口形态与 @tencent-ai/workbuddy-cloud-sdk 保持一致：
//   cloud.database.from(t).select(cols).order(col, { ascending })
//   cloud.database.from(t).insert(row).select(cols)
//   cloud.database.from(t).update(row).eq('id', id).select(cols)
//   cloud.database.from(t).delete().eq('id', id).select(cols)
//   cloud.auth.getSession / sendOtp / verifyOtp / signOut

const STORAGE_KEY = 'demoDbV2';
const DEMO_UID = 'demo-reviewer';
const DEMO_PHONE = '+8613800000000';

function pad(value) {
    return String(value).length < 2 ? `0${value}` : String(value);
}

function dayString(offsetDays) {
    const date = new Date();
    date.setDate(date.getDate() + (offsetDays || 0));
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeString(offsetDays, hour, minute) {
    return `${dayString(offsetDays)}T${pad(hour)}:${pad(minute)}:00`;
}

// 演示数据：刻意留出「有内容但不夸张」的量，审核员一眼能看懂功能
function seed() {
    return {
        seq: { memberships: 1, entries: 3, body_tests: 2, checkins: 3, bookings: 0, orders: 0, students: 0, feedback: 0, vouchers: 0 },
        memberships: [
            {
                id: 1,
                owner_id: DEMO_UID,
                plan_code: 'month',
                plan_name: '月卡 30 天',
                price_cents: 0,
                started_at: dayString(-8),
                expires_at: dayString(21),
                status: 'active',
                created_at: timeString(-8, 19, 20),
            },
        ],
        entries: [
            { id: 3, owner_id: DEMO_UID, entered_at: timeString(0, 19, 42), gate_name: '正门闸机', code_digest: 'demo' },
            { id: 2, owner_id: DEMO_UID, entered_at: timeString(-2, 20, 5), gate_name: '正门闸机', code_digest: 'demo' },
            { id: 1, owner_id: DEMO_UID, entered_at: timeString(-5, 18, 31), gate_name: '正门闸机', code_digest: 'demo' },
        ],
        body_tests: [
            { id: 2, owner_id: DEMO_UID, test_date: dayString(-3), weight_kg: 71.4, body_fat: 18.6, muscle_kg: 33.2, note: '空腹测' },
            { id: 1, owner_id: DEMO_UID, test_date: dayString(-17), weight_kg: 73.1, body_fat: 20.2, muscle_kg: 32.4, note: '' },
        ],
        checkins: [
            { id: 3, owner_id: DEMO_UID, checkin_date: dayString(0), workout_type: '上肢推', duration_min: 55, note: '卧推 4 组' },
            { id: 2, owner_id: DEMO_UID, checkin_date: dayString(-2), workout_type: '下肢', duration_min: 62, note: '' },
            { id: 1, owner_id: DEMO_UID, checkin_date: dayString(-4), workout_type: '有氧', duration_min: 35, note: '坡度走' },
        ],
        bookings: [],
        orders: [],
        students: [],
        feedback: [],
        vouchers: [],
    };
}

function load() {
    try {
        const raw = wx.getStorageSync(STORAGE_KEY);
        if (raw && typeof raw === 'object' && raw.seq) return raw;
    } catch (error) {
        // 读不到就用种子
    }
    const fresh = seed();
    save(fresh);
    return fresh;
}

function save(db) {
    try {
        wx.setStorageSync(STORAGE_KEY, db);
    } catch (error) {
        // storage 满了也不影响演示
    }
}

function resetDb() {
    const fresh = seed();
    save(fresh);
    return fresh;
}

function pickColumns(row, cols) {
    if (!cols) return Object.assign({}, row);
    const out = {};
    String(cols).split(',').forEach((name) => {
        const key = name.trim();
        if (key === '') return;
        out[key] = row[key] === undefined ? null : row[key];
    });
    if (out.id === undefined) out.id = row.id;
    return out;
}

function matches(row, filters) {
    return filters.every((item) => String(row[item.column]) === String(item.value));
}

class Query {
    constructor(table) {
        this.table = table;
        this.op = 'select';
        this.cols = null;
        this.filters = [];
        this.orderBy = null;
        this.payload = null;
    }

    select(cols) {
        this.cols = cols;
        return this;
    }

    order(column, options) {
        this.orderBy = { column: column, ascending: !(options && options.ascending === false) };
        return this;
    }

    insert(row) {
        this.op = 'insert';
        this.payload = row;
        return this;
    }

    update(row) {
        this.op = 'update';
        this.payload = row;
        return this;
    }

    delete() {
        this.op = 'delete';
        return this;
    }

    eq(column, value) {
        this.filters.push({ column: column, value: value });
        return this;
    }

    then(resolve, reject) {
        return this.run().then(resolve, reject);
    }

    catch(handler) {
        return this.run().catch(handler);
    }

    async run() {
        const db = load();
        if (!db[this.table]) db[this.table] = [];
        const rows = db[this.table];

        if (this.op === 'insert') {
            const next = (db.seq[this.table] || 0) + 1;
            db.seq[this.table] = next;
            const record = Object.assign({ id: next, owner_id: DEMO_UID }, this.payload);
            if (!record.created_at) record.created_at = new Date().toISOString();
            rows.push(record);
            save(db);
            return { data: [pickColumns(record, this.cols)], error: null };
        }

        if (this.op === 'update') {
            const hit = rows.filter((row) => matches(row, this.filters));
            hit.forEach((row) => Object.assign(row, this.payload));
            save(db);
            return { data: hit.map((row) => pickColumns(row, this.cols)), error: null };
        }

        if (this.op === 'delete') {
            const kept = [];
            const removed = [];
            rows.forEach((row) => {
                if (matches(row, this.filters)) removed.push(row);
                else kept.push(row);
            });
            db[this.table] = kept;
            save(db);
            return { data: removed.map((row) => pickColumns(row, this.cols)), error: null };
        }

        let result = rows.filter((row) => matches(row, this.filters));
        if (this.orderBy) {
            const key = this.orderBy.column;
            const dir = this.orderBy.ascending ? 1 : -1;
            result = result.slice().sort((a, b) => {
                const left = a[key] === undefined || a[key] === null ? '' : a[key];
                const right = b[key] === undefined || b[key] === null ? '' : b[key];
                if (left === right) return 0;
                return (left > right ? 1 : -1) * dir;
            });
        }
        return { data: result.map((row) => pickColumns(row, this.cols)), error: null };
    }
}

let session = null;

const database = {
    from(table) {
        return new Query(table);
    },
};

const auth = {
    async getSession() {
        if (!session) return { data: null, error: null };
        return { data: session, error: null };
    },

    // 演示模式不发短信，直接返回成功，审核员填任意手机号都能往下走
    async sendOtp(options) {
        return {
            data: { verificationId: 'demo-verification', isExistingUser: false, phone: (options && options.phone) || '' },
            error: null,
        };
    },

    // 任意 6 位数字都通过，避免审核员记不住固定验证码
    async verifyOtp(options) {
        const token = String((options && options.token) || '');
        if (!/^\d{6}$/.test(token)) {
            return { data: null, error: { message: '请输入 6 位数字验证码' } };
        }
        session = {
            user: {
                id: DEMO_UID,
                phone: DEMO_PHONE,
                name: '体验会员',
            },
        };
        return { data: session, error: null };
    },

    // 审核演示层不连微信开放平台，直接说明，避免审核员卡在授权弹窗
    async signInWithWechat() {
        return {
            data: null,
            error: { message: '体验版请使用手机号登录，任意 6 位数字验证码即可' },
        };
    },

    async signOut() {
        session = null;
        return { data: null, error: null };
    },
};

module.exports = {
    database,
    auth,
    resetDb,
    DEMO_UID,
};
