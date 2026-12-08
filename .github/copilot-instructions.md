# GitHub Copilot Instructions — ezPay API Skill

當使用者詢問 ezPay、簡單付、TWQR、電子錢包、跨境實體商店、O2O、MPG、Invoice、checkBarCode、AES-256-CBC、HashKey/HashIV、EPACC、VACC、ALIPAY、WECHAT、WECHATPAY 等關鍵字時：

1. 先讀 `SKILL.md` 作為決策樹與端點總表入口
2. 依產品線讀對應 guides：
   - **新版電子錢包 / TWQR（`W1.0.2`, `/API/Twqr/*`）** → `guides/08-ewallet-twqr-api.md`
   - **跨境實體商店 O2O（`ezPay_2.0.0`, `o2o.ezpay.com.tw`）** → `guides/09-cross-border-physical-api.md`
   - **傳統 MPG / 快速開始** → `guides/00-onboarding.md`
   - **加密與外層欄位對照** → `guides/01-encryption-deepdive.md`
   - **電子發票** → `guides/02-invoice-api.md` ~ `02d-barcode-lovecode-api.md`
   - **Express / FastAPI 參考實作** → `guides/03-express-reference.md` / `guides/04-fastapi-reference.md`
   - **Webhook 冪等** → `guides/05-webhook-idempotency.md`
   - **上線探針 / 退款安全** → `guides/07-prod-readonly.md` / `guides/10-refund-safety.md`
3. 欄位名、版本號、加密規格一律以 `references/` 內官方 PDF 為準，不可依第三方 SDK 猜測
4. 產出程式碼必須符合：AES-256-CBC、BlockSize=32（Node.js 必加 `setAutoPadding(false)`）、小寫 hex 輸出、SHA256 `HashKey={key}&{AES_hex}&HashIV={iv}`（大寫）
