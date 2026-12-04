// 探测：真实云数据库在未登录状态下的响应（验证表存在性与 RLS 拦截是否生效）
const wxMock = require('./wx-mock');
global.wx = wxMock.wx;

const { cloud } = require('../utils/cloud');

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

const TABLES = ['memberships', 'entries', 'orders', 'body_tests', 'checkins', 'bookings'];

(async () => {
    for (const table of TABLES) {
        let result;
        try {
            result = await Promise.race([
                cloud.database.from(table).select('id').limit(1),
                sleep(12000).then(() => ({ timeout: true })),
            ]);
        } catch (error) {
            result = { thrown: error.message };
        }
        console.log(table, '=>', JSON.stringify(result));
    }
    console.log('\n网络日志:');
    wxMock.take().forEach((item) => {
        console.log(' ', item.type, JSON.stringify(item.detail));
    });
    process.exit(0);
})();
