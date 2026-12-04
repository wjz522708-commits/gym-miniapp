// 探测：未登录状态下写入是否被 RLS 拦住（预期失败，成功则说明权限有漏洞）
const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const { cloud } = require('../utils/cloud');

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

(async () => {
    const cases = [
        ['memberships', { plan_code: 'probe', plan_name: 'RLS 探测', price_cents: 1, started_at: '2026-12-03', expires_at: '2026-12-04', status: 'active' }],
        ['entries', { gate_name: 'RLS 探测', code_digest: '000000' }],
        ['orders', { out_trade_no: 'PROBE' + Date.now(), plan_code: 'probe', plan_name: 'RLS 探测', days: 1, amount_cents: 1, status: 'pending' }],
    ];
    for (const [table, row] of cases) {
        let result;
        try {
            result = await Promise.race([
                cloud.database.from(table).insert(row).select('id'),
                sleep(12000).then(() => ({ timeout: true })),
            ]);
        } catch (error) {
            result = { thrown: error.message };
        }
        console.log(table, '写入 =>', JSON.stringify(result));
    }
    wxMock.take().forEach((item) => {
        console.log(' ', item.type, JSON.stringify(item.detail));
    });
    process.exit(0);
})();
