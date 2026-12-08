# /ezpay-pay — ezPay 金流串接入口（電子錢包 TWQR / 跨境實體 O2O / MPG）

> 用途：協助 AI 精準判斷金流產品線並產出對應的串接程式碼、查詢、Webhook 與退款實作。

## Step 1：AI 產品線路由決策

收到需求時，先依場景選擇正確的 API 家族（**切勿混用外層欄位與版本號**）：

1. **新版電子錢包 / TWQR 整合支付（推薦，`W1.0.2`）**
   - 支援：`EPACC`（電子帳戶）、`ACCLINK`（約定連結帳戶）、`CREDIT`（信用卡）、`TWQR`（台灣 Pay / 街口 / 全支付 / 悠遊付 / 一卡通等 11 家錢包）
   - 端點：`(c)payment.ezpay.com.tw/API/Twqr/*`（`SCreateTWQR`、`SUpdateTWQR`、`STWQRRefund`、`SGetTWQR`、`SGetTWQRRefund`，`Version=1.0`）
   - 外層 POST（`x-www-form-urlencoded`）：`APIID`, `Version`, `UID`, `EncryptData`, `HashData`（無底線）
   - 回傳 `EncryptData` 解密後為 **URL-encoded Query String**（`Result[PaymentPageURL]`、`Result[TWQRCode]`、`Result[Ptoken]`）
   - 詳見：`guides/08-ewallet-twqr-api.md`

2. **跨境實體商店 O2O 被掃條碼（門市 POS / 端末機，`ezPay_2.0.0`）**
   - 支援：`ALIPAY`（支付寶）、`WECHATPAY`（微信錢包）、`REROUTE`（自動分流）
   - 端點：`(c)o2o.ezpay.com.tw/APIS/Trade` 與 `/APIS/Query`
   - 版本號：付款 `SCBOOTradeInfo`（`2.0`）、查詢 `SCBGetTradeInfo`（`2.0`）、**退款 `SCBRefundTradeInfo`（`3.0`）**
   - 必實作：若回傳 `Status=UNKNOW`，須每 **2 秒以上** 輪詢 `SCBGetTradeInfo`；異步通知 `SCBOOTradeInfoNotify` 為 **`application/json`**；每日 `23:55~00:05` 暫停退款
   - 詳見：`guides/09-cross-border-physical-api.md`

3. **傳統線上 MPG / 跨境網路交易（`ezPay_1.0.2` / `1.0.1`）**
   - 支援：`VACC`（ATM 轉帳）、`CVS`（超商代碼）、`WEBATM`、`CREDIT`（含分期/紅利）、`P2GEACC`、`ACCLINK`、線上 `ALIPAY` / `WECHAT`
   - 端點：`(c)payment.ezpay.com.tw/MPG/mpg_gateway`（`Version=1.0`）、查詢 `/API/merchant_trade/query_trade_info`（`1.0`）、跨境退款 `/API/merchant_trade/trade_refund`（`2.1`）
   - 外層 POST：`MerchantID`, `Version`, `TradeInfo`, `TradeSha`；回傳 `TradeInfo` 解密後為 **JSON**
   - 詳見：`guides/00-onboarding.md`、`guides/03-express-reference.md`、`guides/04-fastapi-reference.md`

## Step 2：輸出要求

AI 產出程式碼時必須包含：
- 正確的測試 / 正式環境 URL 與 `Version`
- 標準加密：AES-256-CBC（**BlockSize = 32**，Node.js 必加 `setAutoPadding(false)`）+ 小寫 hex + SHA256 `HashKey={key}&{AES_hex}&HashIV={iv}`（大寫）
- Webhook 驗章與資料庫鎖定冪等處理（參考 `guides/05-webhook-idempotency.md`）
- 若含查詢或退款，確保 TWQR / O2O 的 `TradeNo` 與 `MerchantOrderNo` 採**互斥擇一帶入**
