# /ezpay-go-live — 上線前檢查入口

> 用途：把正式環境切換風險收斂為逐項檢核清單，避免金鑰混用、網域漏改、Webhook 重送或結帳時段退款失敗造成線上事故。

## 必讀指南（AI 必須引用）

- `guides/05-webhook-idempotency.md`：三種 Webhook 格式與資料庫鎖定冪等策略
- `guides/07-prod-readonly.md`：正式環境網域切換表與唯讀探針（`SGetTWQR` / `SCBGetTradeInfo` / `query_trade_info`）
- `guides/10-refund-safety.md`：三套退款 API 版本號、清算暫停時段與權限控管

## AI 產出 Checklist 要求

請針對使用者的產品線輸出以下條列檢核表：
1. **正式網域與版本號切換**：
   - 電子錢包 TWQR / MPG：`cpayment.ezpay.com.tw` → `payment.ezpay.com.tw`
   - 跨境實體商店 O2O：`co2o.ezpay.com.tw` → `o2o.ezpay.com.tw`（注意退款 `Version=3.0`、移除 `TestMode`）
   - 電子發票：`cinv.ezpay.com.tw` → `inv.ezpay.com.tw`
2. **金鑰與後台啟用狀態**：正式站 `UID`/`MerchantID`、`HashKey`（32 碼）、`HashIV`（16 碼）皆由環境變數載入，且後台各支付工具（TWQR / 信用卡 / 跨境）已審核啟用。
3. **唯讀探針驗證**：上線前先以查詢 API 探針確認回傳「查無訂單」（`SGTR0201` / `CTQ06001` / `MTQ01005`），證明金鑰與簽章無誤。
4. **Webhook 可達性與冪等性**：公開 HTTPS、正確解析 `form-urlencoded`（TWQR/MPG）或 `application/json`（O2O）、先驗章再 `SELECT ... FOR UPDATE` 冪等入帳。
5. **異常與退款保護**：O2O `Status=UNKNOW` 具備 >=2 秒輪詢機制；退款限管理員觸發、記錄 `Rtoken`/`MerchantRefundNo` 稽核 Log，並避開清算暫停時段（O2O 每日 `23:55~00:05`、跨境網路週日 `23:50~00:05`）。
