# 微信支付网关（server/wxpay）

小程序只调用这里，**商户号、APIv3 密钥、商户私钥、AppSecret 全部只存在服务端**，不会被打进小程序包。

这个目录在小程序工程之外，不会被 `packOptions` 打进包里。

## 零、还没有商户号？先走这一步

> 商户号绑在实名主体上，只能你本人办。代码这边已经就绪，拿到商户号当天就能跑通。

### 前置条件（缺一个都开不了）

1. 小程序已在 [mp.weixin.qq.com](https://mp.weixin.qq.com) 注册
2. 小程序完成**微信认证**（企业/个体户 300 元/年，1–3 天）
3. 小程序**已发布上线**（小程序后台的「微信支付」入口要求已上线）

### 要准备的材料（个体工商户）

| 材料 | 要求 |
|---|---|
| 营业执照 | 彩色扫描件或照片，有效期 ≥ 3 个月，单张 ≤ 2M |
| 法人身份证 | 正反面彩色件 |
| 结算账户 | 对公账户，**或**法人本人的个人储蓄卡（个体户二选一） |
| 门店照片 | 门头照 + 店内照（选「线下场所」经营场景时必填） |
| 客服电话 | 能接通的真实号码，审核可能回访 |

企业主体额外需要组织机构代码证（三证合一则不用），且结算账户必须是对公账户。

### 申请步骤

1. **进申请入口**（两条路，效果一样）
   - 推荐：小程序后台 → 左侧「微信支付」→ 开通 → 新申请商户号（会自动带上 AppID）
   - 或：商户平台 pay.weixin.qq.com → 接入微信支付
2. **填资料**：主体类型 → 营业执照 → 法人信息 → 经营信息（商家简称、客服电话、所属行业选「生活服务」、经营场景选「线下场所」填门店地址，或选「小程序」填 AppID）→ 结算账户
3. **账户验证**：法人微信扫码人脸识别（推荐），或对公账户打款验证
4. **等审核**：1–3 个工作日，结果通过公众号/短信/邮件通知
5. **签约**：审核通过后在线签署协议，费率一般 0.6%，T+1 结算
6. **拿到 10 位商户号** —— 到这一步就可以填 `.env` 了

### 拿到商户号后还要做 3 件事

1. **关联 AppID**：商户平台 → 产品中心 → AppID 账号管理 → 关联 AppID → 小程序管理员扫码确认
2. **开通 JSAPI 支付**：产品中心 → 我的产品 → 小程序支付 / JSAPI 支付
3. **配 API 安全**（两项，缺一不可）
   - 申请 API 证书：用官方「证书工具」生成，得到 `apiclient_cert.pem` + `apiclient_key.pem`，记下**证书序列号**
   - 设置 APIv3 密钥：32 位，自己定，记牢（回调解密要用，丢了只能重置）

### 全部办完后

```bash
cd server/wxpay
cp .env.example .env      # 填 6 项
cp ~/Downloads/apiclient_key.pem cert/
npm run check             # 全绿
npm start
```

再把网关部署到有备案域名的服务器（https），小程序后台「服务器域名」加上它，`utils/pay-config.js` 填 `PAY_ENDPOINT`、`PAY_ENABLED = true`，用 0.01 元小额跑通一笔即可上线。

> 测试小技巧：把 `data/plans.js` 和 `server/wxpay/lib/plans.js` 里 `trial1` 的价格临时改成 0.01，跑通后改回 9.9。微信支付 APIv3 没有公开沙箱，只能用真实小额验证。

## 一、需要准备的 6 样东西

| 配置项 | 从哪拿 | 说明 |
|---|---|---|
| `WX_APPID` | 微信公众平台 → 开发管理 → 开发设置 | 必须是**已认证的小程序** AppID，不能用 `touristappid` |
| `WX_APPSECRET` | 同上（AppSecret，只显示一次） | 用来把 `wx.login` 的 code 换成 `openid` |
| `WX_MCHID` | 微信支付商户平台 → 账户中心 → 商户信息 | 10 位商户号 |
| `WX_SERIAL_NO` | 商户平台 → API 安全 → 申请 API 证书 | 商户证书序列号（不是平台证书） |
| `WX_PRIVATE_KEY_PATH` | 同上，下载 `apiclient_key.pem` | 商户私钥文件路径 |
| `WX_APIV3_KEY` | 商户平台 → API 安全 → 设置 APIv3 密钥 | 32 位，回调解密也要用 |

另外还要在商户平台把 **JSAPI 支付** 开通，并把小程序 AppID 与商户号完成**关联**（商户平台 → 产品中心 → AppID 账号管理）。

## 二、启动

```bash
cd server/wxpay
cp .env.example .env      # 然后把 6 项凭证填进去
cp /下载路径/apiclient_key.pem cert/
npm run check             # 逐项自检，全绿再启动
npm start                 # 默认 :3100
```

`npm run check` 会逐项告诉你哪一项不对、该去哪拿，例如：

```
✓ WX_APPID 小程序 AppID         wx1234567890abcdef
✓ WX_MCHID 商户号               1900000001
✗ WX_APIV3_KEY APIv3 密钥      (空)
  → 商户平台 → API 安全 → 设置 APIv3 密钥，必须是 32 位；回调解密要用
```

自检：`curl http://127.0.0.1:3100/health`，`configured` 里每项都应为 `true`。

不接微信也能验证路由：`npm run smoke`（用假凭证真启一遍，验鉴权与参数校验，不产生真实请求）。

## 三、接口

| 方法 | 路径 | 入参 | 出参 |
|---|---|---|---|
| POST | `/jsapi` | `{ code, outTradeNo, planCode }` | `{ ok, payParams, amountCents, planName }` |
| GET | `/query?outTradeNo=` | — | `{ ok, tradeState, transactionId, amountCents }` |
| POST | `/notify` | 微信回调 | `{ code: 'SUCCESS' }` |
| GET | `/health` | — | 配置自检 |

除 `/notify`（靠微信签名验身份）外，其余都要 `Authorization: Bearer <GATEWAY_TOKEN>`。

**金额以服务端 `lib/plans.js` 为准**，客户端只传 `planCode`，改价后必须同步改小程序 `data/plans.js`。

## 四、小程序侧要改的 3 处

1. `gym-miniapp/project.config.json` 的 `appid`：`touristappid` → 真实 AppID
2. `gym-miniapp/utils/pay-config.js`：填 `PAY_ENDPOINT`（`https://你的域名`）和 `PAY_TOKEN`，`PAY_ENABLED` 改 `true`
3. 微信公众平台 → 开发管理 → 服务器域名 → request 合法域名，加上这个域名（必须 https 且已备案）

## 五、支付流程

```
小程序                         网关                        微信支付
  |  建单（云端 orders 表）      |                            |
  |-- POST /jsapi ------------->|                            |
  |   { code, outTradeNo, plan }|-- jscode2session --------->|
  |                             |<-- openid -----------------|
  |                             |-- POST /v3/pay/transactions/jsapi -->|
  |                             |<-- prepay_id --------------|
  |<-- payParams --------------|                            |
  |  wx.requestPayment ------- 直接与微信交互 ------------->|
  |-- GET /query -------------->|-- 查单 ------------------->|
  |<-- tradeState=SUCCESS ------|<-- transaction_id ---------|
  |  标记订单 paid + 开卡        |                            |
  |                             |<-- POST /notify 回调 -------|
  |                             |  验签 + AES-GCM 解密 + 落台账 |
```

回调与查单双保险：即使小程序在支付后立刻被杀，回调也会把台账改成 `paid`，下次打开 App 查单能对上。

## 六、上线前自检

- [ ] `/health` 六项配置全为 true
- [ ] 用 0.01 元测试套餐走通一笔真实支付
- [ ] 支付成功后 `/query` 返回 `SUCCESS` 且带 `transaction_id`
- [ ] 支付中途取消，订单状态回到 `closed`，不产生会员卡
- [ ] 回调地址能被公网访问，返回 `{"code":"SUCCESS"}`
- [ ] 小程序「服务器域名」已加该域名，真机非调试模式下能拉起收银台
