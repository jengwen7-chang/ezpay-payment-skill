# ezPay API Skill (OpenAI / GPT Builder)

這是一份給 ChatGPT Custom GPT / OpenAI Knowledge 使用的精簡入口（v1.3）。

## 你應該知道

- ezPay 串接以 `references/` 官方 PDF 為唯一事實來源，不可依第三方 SDK 猜測欄位與加密規格
- 全線底層加密統一：**AES-256-CBC + PKCS#7（BlockSize = 32 bytes，Node.js 必加 `setAutoPadding(false)`）+ 小寫 hex + SHA256 `HashKey={key}&{AES_hex}&HashIV={iv}`（大寫）**
- **四大 API 家族必須先區分**：
  1. **新版電子錢包 / TWQR（`W1.0.2`）**：`(c)payment.ezpay.com.tw/API/Twqr/*`（7 支 API：`SCreateTWQR`、`SUpdateTWQR`、`SPayTWQRNotify`、`STWQRReturn`、`STWQRRefund`、`SGetTWQR`、`SGetTWQRRefund`，`Version=1.0`，支付工具 `EPACC`/`ACCLINK`/`CREDIT`/`TWQR`；外層 `APIID`/`Version`/`UID`/`EncryptData`/`HashData`；回傳解密為 URL-encoded Query String）
  2. **跨境實體商店 O2O（`ezPay_2.0.0`）**：`(c)o2o.ezpay.com.tw/APIS/*`（付款 `SCBOOTradeInfo` v2.0、查詢 `SCBGetTradeInfo` v2.0、退款 `SCBRefundTradeInfo` **v3.0**；支援 `ALIPAY`/`WECHATPAY`/`REROUTE`；`Status=UNKNOW` 須每 >=2 秒輪詢；異步通知為 **`application/json`**；每日 `23:55~00:05` 暫停退款）
  3. **傳統 MPG / 跨境網路交易**：`(c)payment.ezpay.com.tw/MPG/mpg_gateway`（`TradeInfo`/`TradeSha`，支援 `VACC`/`CVS`/`WEBATM` 與線上 `ALIPAY`/`WECHAT`，回傳解密為 JSON）
  4. **電子發票（`EZP_INVI v1.2.2` / `BDV_1_0_0`）**：`(c)inv.ezpay.com.tw/Api/*`（外層 `MerchantID_`、`PostData_` **有底線**）

## 優先閱讀順序

1. `SKILL.md`
2. `guides/08-ewallet-twqr-api.md`（電子錢包 / TWQR）
3. `guides/09-cross-border-physical-api.md`（跨境實體商店 O2O）
4. `guides/01-encryption-deepdive.md`
5. `guides/05-webhook-idempotency.md`
6. `guides/10-refund-safety.md`

## 回答規則

- 若使用者要求程式碼，先確認語言框架與串接哪一條產品線（TWQR 電子錢包 / O2O 實體門市 / 傳統 MPG / 電子發票）
- 若涉及 Webhook，提醒公開 HTTPS、區分 `form-urlencoded`（TWQR/MPG）與 `application/json`（O2O），並實作 DB 鎖定冪等性
- 若涉及查詢或退款，提醒 TWQR 與 O2O 的 `TradeNo` / `MerchantOrderNo` 為**擇一帶入、不可同時帶入**
