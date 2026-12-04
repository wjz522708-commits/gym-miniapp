# 券核销网关（抖音来客 / 美团点评）

小程序不能直接调平台核销接口——抖音要 `client_token`、美团要 `app_secret` 签名，密钥一旦进小程序包就等于公开。
所以真实核销必须走这个服务端网关。

## 需要准备的东西

| 平台 | 需要 | 从哪拿 |
|---|---|---|
| 抖音 | `client_key`、`client_secret`、门店 `poi_id` | 抖音开放平台 → 应用详情；抖音来客 → 店铺管理 → 第三方应用授权 |
| 美团 | `app_key`、`app_secret`、`session`、门店 `open_shop_uuid` | 美团/点评开放平台 → 商家授权后获取 |

抖音还要在开放平台申请「团购核销」权限（解决方案 → 生活服务）。

## 启动

```bash
DOUYIN_CLIENT_KEY=xxx \
DOUYIN_CLIENT_SECRET=xxx \
DOUYIN_POI_ID=xxx \
MEITUAN_APP_KEY=xxx \
MEITUAN_APP_SECRET=xxx \
MEITUAN_SESSION=xxx \
MEITUAN_SHOP_UUID=xxx \
GATEWAY_TOKEN=自己编一串随机字符 \
node index.js
```

健康检查：`GET /health`，会告诉你两个平台凭证是否齐。

## 接到小程序

改 `gym-miniapp/utils/voucher.js` 顶部两行：

```js
const REDEEM_ENDPOINT = 'https://你的域名/redeem';
const REDEEM_TOKEN = '和 GATEWAY_TOKEN 一致';
```

改完页面上的按钮会从「登记待核销」变成「立即核销」，扫码后自动提交。

## 接口约定

```
POST /redeem
Authorization: Bearer <GATEWAY_TOKEN>
{ "platform": "douyin" | "meituan", "code": "券码或二维码短链", "store": "gzlg-01" }

200 { "ok": true, "couponName": "全日卡体验", "faceCents": 990, "message": "核销成功" }
200 { "ok": false, "message": "券已核销 / 已过期 / 门店不匹配" }
```

失败也用 200 返回 `ok:false`，让小程序把原因直接展示给用户；只有参数错误才用 4xx。

## 两个平台的关键差异

- 抖音是**应用级凭证**：一个 `client_token` 服务所有已授权门店，门店靠 `poi_id` 区分；路径结尾的 `/` 不能省。
- 美团是**商家级凭证**：每个商家一套 `session`，过期要用 `refresh_token` 续，续不上就得让商家重新授权。
- 抖音核销返回 `result` 为 `0` 是成功，`2` / `1208` 表示已经核销过——按成功处理，别当失败重试。
- 撤销窗口：美团 10 分钟，抖音 1 小时。要支持撤销得再包一层 `/cancel`。

## 免责

`providers/` 里的字段名按官方文档（2026-12 查阅）写的，平台改版后以官方文档为准。
上线前先用一张真实券在测试门店跑通，再放量。
