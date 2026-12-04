// 内存版云服务：模拟 auth + database(RLS)，用于跑登录后的完整业务链路。
// 行为对齐真实云端：按 owner_id 隔离、返回 { data, error }、写空行视为失败。

const state = {
    uid: null,
    email: null,
    phone: null,
    name: null,
    pending: null,
    wechatShouldFail: false,
    tables: {},
    seq: {},
    calls: [],
};

const SCHEMA = {
    memberships: ['id', 'owner_id', 'owner_name', 'plan_code', 'plan_name', 'price_cents', 'started_at', 'expires_at', 'status', 'created_at'],
    entries: ['id', 'owner_id', 'owner_name', 'entered_at', 'gate_name', 'code_digest'],
    orders: ['id', 'owner_id', 'owner_name', 'out_trade_no', 'plan_code', 'plan_name', 'days', 'amount_cents', 'status', 'pay_channel', 'transaction_id', 'start_date', 'expire_date', 'paid_at', 'created_at'],
    body_tests: ['id', 'owner_id', 'owner_name', 'test_date', 'weight_kg', 'body_fat', 'muscle_kg', 'note', 'created_at'],
    checkins: ['id', 'owner_id', 'owner_name', 'checkin_date', 'workout_type', 'duration_min', 'note', 'created_at'],
    bookings: ['id', 'owner_id', 'owner_name', 'class_id', 'class_name', 'coach_name', 'class_date', 'start_time', 'duration_min', 'status', 'created_at'],
    vouchers: ['id', 'owner_id', 'platform', 'code', 'coupon_name', 'face_cents', 'status', 'channel', 'operator', 'message', 'redeemed_at', 'created_at'],
    students: ['id', 'owner_id', 'real_name', 'school', 'student_no', 'grade', 'status', 'note', 'reviewed_at', 'created_at'],
    feedback: ['id', 'owner_id', 'category', 'content', 'contact', 'status', 'reply', 'created_at'],
};

function reset() {
    state.uid = null;
    state.email = null;
    state.phone = null;
    state.name = null;
    state.pending = null;
    state.wechatShouldFail = false;
    state.tables = {};
    state.seq = {};
    state.calls = [];
    Object.keys(SCHEMA).forEach((table) => {
        state.tables[table] = [];
        state.seq[table] = 0;
    });
}

function nowIso() {
    return new Date().toISOString();
}

function pick(row, columns) {
    if (!columns) return Object.assign({}, row);
    const list = String(columns).split(',').map((item) => item.trim()).filter(Boolean);
    const out = {};
    list.forEach((column) => {
        out[column] = row[column];
    });
    return out;
}

function fail(message, code) {
    return { data: null, error: { message: message, code: code || '', details: '' }, status: 400, count: null };
}

function Query(table, op) {
    this.table = table;
    this.op = op;
    this.payload = null;
    this.columns = null;
    this.filters = [];
    this.orderBy = null;
    this.limitTo = null;
}

Query.prototype.select = function select(columns) {
    this.columns = columns;
    return this;
};

Query.prototype.order = function order(column, options) {
    this.orderBy = { column: column, ascending: !options || options.ascending !== false };
    return this;
};

Query.prototype.eq = function eq(column, value) {
    this.filters.push({ column: column, value: value });
    return this;
};

Query.prototype.limit = function limit(count) {
    this.limitTo = count;
    return this;
};

Query.prototype.insert = function insert(row) {
    this.op = 'insert';
    this.payload = row;
    return this;
};

Query.prototype.update = function update(row) {
    this.op = 'update';
    this.payload = row;
    return this;
};

Query.prototype.delete = function remove() {
    this.op = 'delete';
    return this;
};

Query.prototype.execute = function execute() {
    const table = this.table;
    const rows = state.tables[table];
    if (!rows) return Promise.resolve(fail('表不存在: ' + table, '42P01'));
    if (state.uid === null) return Promise.resolve(fail('未登录', '401'));
    const uid = state.uid;
    state.calls.push({ table: table, op: this.op });

    if (this.op === 'insert') {
        const row = Object.assign({}, this.payload);
        state.seq[table] += 1;
        const record = { id: state.seq[table], owner_id: uid, created_at: nowIso() };
        Object.keys(row).forEach((key) => {
            record[key] = row[key];
        });
        if (table === 'entries' && !record.entered_at) record.entered_at = nowIso();
        if (table === 'orders') {
            const dup = rows.some((item) => item.out_trade_no === record.out_trade_no);
            if (dup) return Promise.resolve(fail('duplicate key value violates unique constraint "orders_out_trade_no_key"', '23505'));
        }
        if (table === 'vouchers') {
            // 真实库上是 (platform, lower(code)) 全局唯一：一张券只能被核销一次
            const dup = rows.some(
                (item) => item.platform === record.platform && String(item.code).toLowerCase() === String(record.code).toLowerCase()
            );
            if (dup) return Promise.resolve(fail('duplicate key value violates unique constraint "vouchers_code_uniq"', '23505'));
        }
        if (table === 'students') {
            // 真实库上 owner_id 唯一：一个账号只能有一条认证记录
            const dup = rows.some((item) => item.owner_id === record.owner_id);
            if (dup) return Promise.resolve(fail('duplicate key value violates unique constraint "students_owner_uniq"', '23505'));
        }
        rows.push(record);
        return Promise.resolve({ data: [pick(record, this.columns)], error: null, status: 201, count: null });
    }

    if (this.op === 'update') {
        const targets = rows.filter((row) => row.owner_id === uid && this.filters.every((f) => String(row[f.column]) === String(f.value)));
        targets.forEach((row) => {
            Object.keys(this.payload || {}).forEach((key) => {
                row[key] = this.payload[key];
            });
        });
        return Promise.resolve({ data: targets.map((row) => pick(row, this.columns)), error: null, status: 200, count: null });
    }

    if (this.op === 'delete') {
        const keep = [];
        const removed = [];
        rows.forEach((row) => {
            const mine = row.owner_id === uid && this.filters.every((f) => String(row[f.column]) === String(f.value));
            if (mine) removed.push(row);
            else keep.push(row);
        });
        state.tables[table] = keep;
        return Promise.resolve({ data: removed.map((row) => pick(row, this.columns)), error: null, status: 200, count: null });
    }

    let result = rows.filter((row) => row.owner_id === uid && this.filters.every((f) => String(row[f.column]) === String(f.value)));
    if (this.orderBy) {
        const column = this.orderBy.column;
        const ascending = this.orderBy.ascending;
        result = result.slice().sort((a, b) => {
            const left = String(a[column] === undefined || a[column] === null ? '' : a[column]);
            const right = String(b[column] === undefined || b[column] === null ? '' : b[column]);
            if (left === right) return 0;
            return (left < right ? -1 : 1) * (ascending ? 1 : -1);
        });
    }
    if (this.limitTo !== null) result = result.slice(0, this.limitTo);
    return Promise.resolve({ data: result.map((row) => pick(row, this.columns)), error: null, status: 200, count: null });
};

Query.prototype.then = function then(resolve, reject) {
    return this.execute().then(resolve, reject);
};

Query.prototype.catch = function catchHandler(reject) {
    return this.execute().catch(reject);
};

const cloud = {
    auth: {
        async getSession() {
            if (!state.uid) return { data: null, error: null };
            return {
                data: { user: { id: state.uid, phone: state.phone, email: state.email, name: state.name } },
                error: null,
            };
        },
        async sendOtp(options) {
            state.calls.push({ table: 'auth', op: 'sendOtp' });
            state.pending = { phone: options.phone || null, email: options.email || null };
            return { data: { verificationId: 'mock-verification', isExistingUser: false }, error: null };
        },
        async verifyOtp(options) {
            state.calls.push({ table: 'auth', op: 'verifyOtp' });
            if (options.token !== '123456') {
                return { data: null, error: { message: '验证码不正确' } };
            }
            if (options.phone) {
                state.uid = 'user-' + options.phone;
                state.phone = options.phone;
                state.email = null;
            } else {
                state.uid = 'user-' + String(options.email).split('@')[0];
                state.email = options.email;
                state.phone = null;
            }
            return {
                data: { user: { id: state.uid, phone: state.phone, email: state.email, name: state.name } },
                error: null,
            };
        },
        async signInWithWechat(code, appid) {
            state.calls.push({ table: 'auth', op: 'signInWithWechat', appid: appid });
            if (state.wechatShouldFail) {
                return { data: null, error: { message: '微信登录未开通', code: 'wechat_login_disabled' } };
            }
            if (!code) {
                return { data: null, error: { message: '缺少微信登录凭证', code: 'invalid-request' } };
            }
            state.uid = 'wx-' + code;
            state.phone = null;
            state.email = null;
            state.name = '微信用户';
            return { data: { user: { id: state.uid, name: state.name } }, error: null };
        },
        async signOut() {
            state.calls.push({ table: 'auth', op: 'signOut' });
            state.uid = null;
            state.email = null;
            state.phone = null;
            state.name = null;
            return { data: null, error: null };
        },
    },
    database: {
        from(table) {
            return {
                select: (columns) => new Query(table, 'select').select(columns),
                insert: (row) => new Query(table, 'insert').insert(row),
                update: (row) => new Query(table, 'update').update(row),
                delete: () => new Query(table, 'delete'),
            };
        },
    },
};

function install() {
    const target = require.resolve('../utils/cloud');
    require.cache[target] = {
        id: target,
        filename: target,
        loaded: true,
        exports: { cloud: cloud, publicConfig: { endpoint: 'mock', publishableKey: 'mock' } },
    };
}

module.exports = { cloud: cloud, state: state, reset: reset, install: install, SCHEMA: SCHEMA };
