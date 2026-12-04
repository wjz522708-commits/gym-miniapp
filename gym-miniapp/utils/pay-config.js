// 微信支付配置：部署好 server/wxpay 后填 PAY_ENDPOINT，再把 PAY_ENABLED 改成 true。
// 不填时收银台会明确显示「暂不可用」，不会建单、不会假装支付成功。
module.exports = {
    // 支付网关地址，例如 'https://gym.example.com'（必须是已在「服务器域名」备案的 https 域名）
    PAY_ENDPOINT: '',

    // 与网关 .env 里的 GATEWAY_TOKEN 一致（已预置，改网关时同步改这里）
    PAY_TOKEN: 'cb624dc6cd1b10b29db883d9b2feec6b38983a95d86355b9',

    // 总开关：PAY_ENDPOINT 填好后再改成 true
    PAY_ENABLED: false,

    // 支付结果确认：查单重试次数与间隔（毫秒）
    CONFIRM_ATTEMPTS: 3,
    CONFIRM_INTERVAL: 1200,
};
