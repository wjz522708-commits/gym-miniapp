// 数据层：所有读写走云数据库；owner 由服务端 RLS 决定，这里不传 owner_id。
const { cloud } = require('./cloud');
const { createTableAccess } = require('./workbuddy-data-access');

const toNumber = (value) => (value === null || value === undefined || value === '' ? null : Number(value));

const bookings = createTableAccess(cloud, {
    table: 'bookings',
    columns: ['id', 'class_id', 'class_name', 'coach_name', 'class_date', 'start_time', 'duration_min', 'status'],
    orderBy: { column: 'class_date', ascending: true },
});

const checkins = createTableAccess(cloud, {
    table: 'checkins',
    columns: ['id', 'checkin_date', 'workout_type', 'duration_min', 'note'],
    orderBy: { column: 'checkin_date', ascending: false },
});

const memberships = createTableAccess(cloud, {
    table: 'memberships',
    columns: ['id', 'plan_code', 'plan_name', 'price_cents', 'started_at', 'expires_at', 'status', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
    fromRow: (row) => Object.assign({}, row, { price_cents: toNumber(row.price_cents) || 0 }),
});

const entries = createTableAccess(cloud, {
    table: 'entries',
    columns: ['id', 'entered_at', 'gate_name', 'code_digest'],
    orderBy: { column: 'entered_at', ascending: false },
});

const bodyTests = createTableAccess(cloud, {
    table: 'body_tests',
    columns: ['id', 'test_date', 'weight_kg', 'body_fat', 'muscle_kg', 'note'],
    orderBy: { column: 'test_date', ascending: false },
    fromRow: (row) => Object.assign({}, row, {
        weight_kg: toNumber(row.weight_kg),
        body_fat: toNumber(row.body_fat),
        muscle_kg: toNumber(row.muscle_kg),
    }),
});

const orders = createTableAccess(cloud, {
    table: 'orders',
    columns: [
        'id', 'out_trade_no', 'plan_code', 'plan_name', 'days',
        'amount_cents', 'status', 'pay_channel', 'transaction_id',
        'start_date', 'expire_date', 'paid_at', 'created_at',
    ],
    orderBy: { column: 'created_at', ascending: false },
    fromRow: (row) => Object.assign({}, row, { amount_cents: toNumber(row.amount_cents) || 0 }),
});

const students = createTableAccess(cloud, {
    table: 'students',
    columns: ['id', 'real_name', 'school', 'student_no', 'grade', 'status', 'note', 'reviewed_at', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
});

const feedback = createTableAccess(cloud, {
    table: 'feedback',
    columns: ['id', 'category', 'content', 'contact', 'status', 'reply', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
});

function friendlyMessage(error, fallback) {
    if (!error) return '';
    if (error.code === '23505') return '这天已经记录过了，删掉旧记录再添加';
    if (error.code === '42501') return '没有权限操作这条记录';
    if (error.code === '42P01') return '数据表还不存在，请稍后再试';
    if (error.code === '23502') return '有必填项没填，请检查后重试';
    if (error.code === 'NOT_FOUND_OR_FORBIDDEN') return '这条记录已被删除或无权修改';
    if (error.code === 'CLIENT_EXCEPTION') return '网络不太稳定，请重试';
    if (error.message) return error.message;
    return fallback || '操作失败，请重试';
}

/* ---------- 私教预约 ---------- */

function listBookings() {
    return bookings.list();
}

function createBooking(payload) {
    return bookings.create(payload);
}

function cancelBooking(id) {
    return bookings.remove(id);
}

/* ---------- 训练记录 ---------- */

function listCheckins() {
    return checkins.list();
}

function createCheckin(payload) {
    return checkins.create(payload);
}

function deleteCheckin(id) {
    return checkins.remove(id);
}

/* ---------- 会员卡 ---------- */

function listMemberships() {
    return memberships.list();
}

function createMembership(payload) {
    return memberships.create(payload);
}

/* ---------- 入场记录 ---------- */

function listEntries() {
    return entries.list();
}

function createEntry(payload) {
    return entries.create(payload);
}

function deleteEntry(id) {
    return entries.remove(id);
}

/* ---------- 体测 ---------- */

function listBodyTests() {
    return bodyTests.list();
}

function createBodyTest(payload) {
    return bodyTests.create(payload);
}

function deleteBodyTest(id) {
    return bodyTests.remove(id);
}

/* ---------- 订单 ---------- */

function listOrders() {
    return orders.list();
}

function createOrder(payload) {
    return orders.create(payload);
}

function updateOrder(id, payload) {
    return orders.update(id, payload);
}

function deleteOrder(id) {
    return orders.remove(id);
}

/* ---------- 学生认证 ---------- */

function listStudents() {
    return students.list();
}

function createStudent(payload) {
    return students.create(payload);
}

function updateStudent(id, payload) {
    return students.update(id, payload);
}

/* ---------- 意见反馈 ---------- */

function listFeedback() {
    return feedback.list();
}

function createFeedback(payload) {
    return feedback.create(payload);
}

module.exports = {
    listBookings,
    createBooking,
    cancelBooking,
    listCheckins,
    createCheckin,
    deleteCheckin,
    listMemberships,
    createMembership,
    listEntries,
    createEntry,
    deleteEntry,
    listBodyTests,
    createBodyTest,
    deleteBodyTest,
    listOrders,
    createOrder,
    updateOrder,
    deleteOrder,
    listStudents,
    createStudent,
    updateStudent,
    listFeedback,
    createFeedback,
    friendlyMessage,
};
