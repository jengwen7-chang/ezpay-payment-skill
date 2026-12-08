# ezPay 簡單付 — 完整串接 Skill

> Version: v1.3
> 基於官方文件：API_E_wallet_ezPay_1.0.0（文件版本 W1.0.2，2026/04/20）、API_Cross_Trans_physical_ezPay_1.0.0（文件版本 ezPay_2.0.0）、API_Cross_Trans_ezPay_1.0.1、API_Cross_Trans_refund_ezPay_1.0.3、API_Cross_Trans_search_ezPay_1.0.1、API_E_wallet_ezPay_1.0.2（舊版 MPG）、API_Trans_ezPay_1.0.0、BDV_1_0_0、EZP_INVI v1.2.2

---

## 目錄（AI 導航）

- [需求路由決策樹](#需求路由決策樹)
- [環境網域與加密核心](#基本資訊與加密核心)
- [四大 API 家族封包與解密差異](#四大-api-家族封包與解密差異)
- [API 端點總表（Quick Table）](#api-端點quick-table)
- [commands/ 快速入口](#commands-ai-快速入口)
- [test-vectors/ 驗證向量](#test-vectors-驗證向量)
- [guides/ 必讀清單](#guides-必讀清單)
- [核心踩坑清單](#核心踩坑清單)

---

## 需求路由決策樹

1. **電子錢包 / TWQR 跨機構收款**（`EPACC`、`ACCLINK`、`CREDIT`、TWQR：台灣 Pay / 街口 / 全支付 / 悠遊付 / iPassMoney / icashPay / 全盈+PAY / 歐付寶 / 橘子支付 / 玉山 Wallet）
   → 優先讀 **`guides/08-ewallet-twqr-api.md`**（新版 `/API/Twqr/*` 共 7 支 API，文件版本 `W1.0.2`）
2. **實體門市 POS / 端末機跨境掃碼收款（O2O 被掃）**（掃描消費者支付寶 `ALIPAY` / 微信 `WECHATPAY` 條碼，`REROUTE` 自動分流）
   → 優先讀 **`guides/09-cross-border-physical-api.md`**（獨立網域 `o2o.ezpay.com.tw/APIS/*`，文件版本 `ezPay_2.0.0`）
3. **傳統線上幕前表單 MPG / 跨境網路交易**（`VACC` ATM 轉帳、`CVS` 超商代碼、`WEBATM`、線上 `ALIPAY` / `WECHAT`）
   → 讀 `guides/00-onboarding.md`、`guides/03-express-reference.md`、`guides/04-fastapi-reference.md`
4. **電子發票加值服務**（B2C/B2B 開立、觸發、作廢、折讓、查詢、字軌、手機條碼/捐贈碼驗證）
   → 讀 `guides/02-invoice-api.md` 及 `02a` ~ `02d`
5. **Webhook 驗章冪等 / 退款安全 / 上線檢查**
   → 必讀 `guides/05-webhook-idempotency.md`、`guides/10-refund-safety.md`、`guides/07-prod-readonly.md`

---

## 基本資訊與加密核心

### 環境網域對照

| 環境 | 電子錢包 TWQR / MPG 金流 | 跨境實體商店 O2O 金流 | 電子發票 API |
|------|-------------------|-------------------|-------------------|
| **測試** | `https://cpayment.ezpay.com.tw` | `https://co2o.ezpay.com.tw` | `https://cinv.ezpay.com.tw` |
| **正式** | `https://payment.ezpay.com.tw` | `https://o2o.ezpay.com.tw` | `https://inv.ezpay.com.tw` |

### 加密核心（所有 API 底層統一）

| 項目 | 規格 |
|------|------|
| 提交方式 | HTTP POST（`application/x-www-form-urlencoded`，UTF-8），**非 JSON** |
| AES 模式 | **AES-256-CBC**（`HashKey` 32 字元、`HashIV` 16 字元） |
| AES Block size | **`32 bytes`**（非標準 16；Node.js **必加** `setAutoPadding(false)`） |
| AES Padding | PKCS#7（手動補齊至 32 的倍數；整除時補 32 個 `0x20`） |
| AES 輸出 | **小寫 Hex**（`bin2hex`），非 Base64 |
| SHA256 格式 | `HashKey={key}&{AES_hex}&HashIV={iv}` → **大寫 64 碼 Hex** |

> ⚠️ 金流商店（一般/TWQR、跨境網路、跨境實體 O2O）與電子發票商店各自擁有獨立的 `UID`/`MerchantID` 與 `HashKey`/`HashIV`，**不可混用**。

---

## 四大 API 家族封包與解密差異

| API 家族 | 外層 POST 請求欄位 | 異步通知格式 | **回傳密文解密後格式** |
|---|---|---|---|
| **新版電子錢包 / TWQR (`W1.0.2`)** | `APIID`, `Version`(`1.0`), `UID`, `EncryptData`, `HashData`（無底線） | `form-urlencoded` | **URL-encoded Query String**（`Result[key]=val`） |
| **跨境實體商店 O2O (`ezPay_2.0.0`)** | `APIID`, `Version`(`2.0`/退款`3.0`), `UID`, `EncryptData`, `HashData` | **`application/json`** ⚠️ | **URL-encoded Query String**（`Result[key]=val`） |
| **傳統 MPG / 跨境網路** | `MerchantID`, `Version`(`1.0`/`2.1`), `TradeInfo`/`QueryInfo`/`RefundInfo`, `TradeSha`/... | `form-urlencoded` | **JSON 字串**（`{"Status":...,"Result":{...}}`） |
| **電子發票 (`EZP_INVI`)** | `MerchantID_`, `PostData_`（⚠️ **有底線**；BDV 另含 `CheckValue`） | 無 Webhook | JSON（BDV `Result` 需解密） |

---

## API 端點（Quick Table）

### 📱 新版電子錢包與 TWQR 整合支付 API（`W1.0.2`，前綴 `(c)payment.ezpay.com.tw`）

支援 `EPACC`（電子帳戶）、`ACCLINK`（約定連結帳戶）、`CREDIT`（信用卡）、`TWQR`（11 家跨機構電子錢包）。

| API 功能 | 端點路徑 / 方向 | `APIID` | `Version` | 關鍵說明 |
|---|---|---|---|---|
| 訂單建立 | `/API/Twqr/SCreateTWQR` | `SCreateTWQR` | `1.0` | 回傳 `Ptoken`、`PaymentPageURL`、`TWQRCode` |
| 訂單修改及取消 | `/API/Twqr/SUpdateTWQR` | `SUpdateTWQR` | `1.0` | 限待付款，帶 `TradeNo`+`Ptoken`+`UpdateAction=1/2` |
| 背景異步通知 | ezPay → 商店 `NotifyURL` | `SPayTWQRNotify` | `1.0` | `form-urlencoded`，跨機構含 `CarrierID` 手機條碼 |
| 前景轉導通知 | ezPay → 商店 `ReturnURL` | `STWQRReturn` | `1.0` | `form-urlencoded`，僅供畫面顯示 |
| 交易退款 | `/API/Twqr/STWQRRefund` | `STWQRRefund` | `1.0` | 必填 `MerchantRefundNo`；單號/序號/條碼**三擇一** |
| 訂單暨結果查詢 | `/API/Twqr/SGetTWQR` | `SGetTWQR` | `1.0` | `TradeNo` / `MerchantOrderNo` **二擇一** |
| 退款查詢 | `/API/Twqr/SGetTWQRRefund` | `SGetTWQRRefund` | `1.0` | `Rtoken` / `MerchantRefundNo` **二擇一** |

### 🏪 跨境實體商店 O2O API（`ezPay_2.0.0`，前綴 `(c)o2o.ezpay.com.tw`）

支援門市被掃條碼：`ALIPAY`（支付寶）、`WECHATPAY`（微信錢包）、`REROUTE`（自動分流）。

| API 功能 | 端點路徑 / 方向 | `APIID` | **`Version`** | 關鍵說明 |
|---|---|---|---|---|
| 跨境交易付款 | `/APIS/Trade` | `SCBOOTradeInfo` | **`2.0`** | 若回 `Status=UNKNOW`，須每 >=2 秒輪詢查詢 |
| 異步通知 | ezPay → 商店 Notify URL | `SCBOOTradeInfoNotify` | **`2.0`** | **`application/json`**，非 HTTP 200 最多重送 3 次 |
| 交易狀態查詢 | `/APIS/Query` | `SCBGetTradeInfo` | **`2.0`** | `TradeNo` / `MerchantOrderNo` **二擇一** |
| 跨境交易退款 | `/APIS/Trade` | `SCBRefundTradeInfo` | **`3.0`** ⚠️ | 每日 `23:55~00:05` 暫停退款；檢核當日未結帳在途金額 |

### 💳 傳統 MPG 與跨境網路交易 API（前綴 `(c)payment.ezpay.com.tw`）

支援一般交易（`P2GEACC`、`ACCLINK`、`CREDIT`、`WEBATM`、`VACC`、`CVS`）與跨境網路交易（`ALIPAY`、`WECHAT`）。

| API 功能 | 端點路徑 | `Version` | 說明 |
|-----|-----------|-----------|---------|
| MPG 幕前表單交易 | `/MPG/mpg_gateway` | `1.0` | 前景 HTML Form POST 跳轉 |
| 交易單筆查詢 | `/API/merchant_trade/query_trade_info` | `1.0` | `QueryInfo` + `QuerySha` |
| 跨境網路退款 | `/API/merchant_trade/trade_refund` | `2.1` | `RefundInfo` + `RefundSha`（120 天內，週日 `23:50~00:05` 暫停） |

### 🧾 電子發票 API（前綴 `(c)inv.ezpay.com.tw`）

| API | 端點路徑 | Version | 說明 |
|-----|---------|---------|------|
| 開立發票 | `/Api/invoice_issue` | `1.5` | B2C/B2B 即時或預約 |
| 觸發開立 | `/Api/invoice_touch_issue` | `1.0` | 對 `Status=0`/`3` 提前開立 |
| 作廢發票 | `/Api/invoice_invalid` | `1.0` | 限前兩月、奇數月14日前 |
| 折讓開立 | `/Api/allowance_issue` | `1.3` | 退補貨折讓 |
| 折讓觸發 | `/Api/allowance_touch_issue` | `1.0` | 確認(`C`)或取消(`D`)折讓 |
| 作廢折讓 | `/Api/allowanceInvalid` | `1.0` | ⚠️ camelCase（唯一例外） |
| 查詢發票 | `/Api/invoice_search` | `1.3` | 發票號或訂單編號查詢 |
| 新增字軌 | `/Api_number_management/createNumber` | `1.0` | 使用 `CompanyID_` |
| 手機條碼驗證 | `/Api_inv_application/checkBarCode` | `1.0` | 附 `CheckValue`，`Result` 需解密 |
| 捐贈碼驗證 | `/Api_inv_application/checkLoveCode` | `1.0` | 附 `CheckValue`，`Result` 需解密 |

---

## commands（AI 快速入口）

| 指令 | 用途 |
|------|------|
| `commands/ezpay-pay.md` | 金流全系列（電子錢包 TWQR / 跨境實體 O2O / MPG / 查詢 / 退款） |
| `commands/ezpay-invoice.md` | 電子發票（開立 / 作廢 / 折讓 / 查詢 / 載具驗證） |
| `commands/ezpay-debug.md` | 加密 / 簽章 / 參數與錯誤碼除錯 |
| `commands/ezpay-go-live.md` | 上線前檢查與唯讀探針 |

---

## test-vectors（驗證向量）

| 檔案 | 內容 |
|------|------|
| `test-vectors/aes-encryption.json` | 金流全系列官方標準向量（W1.0.2 TWQR、O2O、跨境網路、MPG） |
| `test-vectors/invoice-barcode.json` | 發票 `checkBarCode` 範例 |
| `test-vectors/invoice-vectors.json` | 發票全 API 加解密標準答案 |
| `test-vectors/verify-node.js` | Node.js 自動驗證腳本 |
| `test-vectors/verify.py` | Python 自動驗證腳本 |

---

## guides（必讀清單）

### 金流（電子錢包 TWQR / 跨境實體 O2O / MPG）

| 文件 | 用途 |
|------|------|
| **`guides/08-ewallet-twqr-api.md`** | **新版電子錢包與 TWQR 整合支付 7 支 API（W1.0.2）** |
| **`guides/09-cross-border-physical-api.md`** | **跨境實體商店 O2O 條碼收款與 `UNKNOW` 輪詢（ezPay_2.0.0）** |
| `guides/00-onboarding.md` | 四大產品線快速開始 |
| `guides/01-encryption-deepdive.md` | 加密深度解析與封包/解密格式對照 |
| `guides/03-express-reference.md` | Node.js Express 參考實作 |
| `guides/04-fastapi-reference.md` | Python FastAPI 參考實作 |
| `guides/05-webhook-idempotency.md` | 三種 Webhook 格式與冪等性設計 |
| `guides/06-test-dashboard.md` | 測試環境驗證與錯誤碼排查 |
| `guides/07-prod-readonly.md` | 正式環境切換與唯讀探針 |
| `guides/10-refund-safety.md` | 三套退款 API 規格對照與安全機制 |

### 電子發票

| 文件 | 用途 |
|------|------|
| `guides/02-invoice-api.md` | 開立發票 API（核心，B2C/B2B） |
| `guides/02a-void-invoice-api.md` | 作廢發票 |
| `guides/02b-allowance-api.md` | 折讓（開立 / 觸發 / 作廢） |
| `guides/02c-invoice-search-api.md` | 查詢發票 + 字軌管理 |
| `guides/02d-barcode-lovecode-api.md` | 手機條碼 / 捐贈碼驗證 |

---

## 核心踩坑清單

### 金流必防踩坑
1. **Node.js 必加 `setAutoPadding(false)`**：手動補 32-byte PKCS#7 padding 後若未關閉自動 padding，密文會多 16 bytes 導致驗章或解密失敗。
2. **新版電子錢包 TWQR / O2O 外層無底線且回傳解密為 Query String**：外層欄位為 `EncryptData` / `HashData`（W1.0.2 附件一印成 `EncryptData_` 與附件三印成 `Haskey=...&IV=...` 皆為官方文件筆誤）；且 `EncryptData` 解密後是 **URL-encoded query string** 而非 JSON。
3. **微信代碼與電子帳戶代碼差異**：
   - 電子帳戶：新版 TWQR 為 **`EPACC`**，舊版 MPG 為 `P2GEACC`。
   - 微信支付：跨境實體 O2O 為 **`WECHATPAY`**，跨境網路 MPG 為 `WECHAT`。
4. **跨境實體 O2O 三大特例**：① 付款回 `Status=UNKNOW` 須每 **2 秒以上** 輪詢 `SCBGetTradeInfo`；② 異步通知 `SCBOOTradeInfoNotify` 為 **`application/json`**；③ 退款 `SCBRefundTradeInfo` 的 `Version` 為 **`3.0`**，且每日 `23:55~00:05` 暫停退款並檢查當日未結帳在途金額。
5. **查詢與退款識別欄位互斥**：TWQR 與 O2O 的查詢/退款參數（如 `TradeNo` vs `MerchantOrderNo`）**只可擇一帶入，同時帶入會直接報錯**。

### 電子發票五大踩坑
1. **HashKey 32 碼 / HashIV 16 碼**（與金流金鑰分開申請，不可混用）。
2. **外層欄位有底線 `_`**：`MerchantID_` 與 `PostData_` 後方底線不可省略。
3. **加密輸出為小寫 Hex**，非 Base64。
4. **作廢折讓端點為 camelCase**：`/Api/allowanceInvalid`（唯一例外）。
5. **沒有 Webhook**：預約開立需自行排程以 `/Api/invoice_search` 確認狀態。
