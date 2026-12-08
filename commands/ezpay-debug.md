# /ezpay-debug — ezPay 除錯入口（加密 / 簽章 / 封包 / 錯誤碼）

> 用途：當遇到「HashData / TradeSha 驗證失敗、解密亂碼、回傳錯誤碼、Webhook 解析失敗」時，快速定位根因。

## 使用方式

請提供以下資訊：
- 使用的 API 端點與 `APIID` / `Version`
- 送出的加密前明文（URL-encoded 字串）與外層 POST 欄位名
- 產生的 AES Hex（`EncryptData` / `TradeInfo` / `PostData_`）與 SHA256 簽章
- 收到的錯誤代碼（如 `SCTE*`、`SGTR*`、`CTI*`、`CTR*`、`MPG*`、`MTQ*`、`MTR*`）

## AI 必檢清單

1. **AES 核心檢查**：
   - 模式必須為 **AES-256-CBC**（`HashKey` 32 bytes、`HashIV` 16 bytes），非 ECB。
   - **BlockSize 必須為 32 bytes**（PKCS#7 padding 補 1~32 bytes），非 16 bytes。
   - **Node.js 必查**：是否漏寫 `cipher.setAutoPadding(false)` 與 `decipher.setAutoPadding(false)`？
   - 輸出必須為**小寫 Hex**，非 Base64。
2. **SHA256 簽章檢查**：
   - 格式固定為 `HashKey={HashKey}&{AES_hex}&HashIV={HashIV}` → SHA256 後轉**大寫**（勿受 W1.0.2 附件三誤印之 `Haskey=...&IV=...` 誤導，也不可混入換行字元）。
3. **外層欄位名與回傳解密格式檢查**：
   - 新版電子錢包 TWQR / 跨境實體 O2O：外層為 `APIID`、`Version`、`UID`、`EncryptData`、`HashData`（**無底線**！勿寫成 `EncryptData_`）；回傳 `EncryptData` 解密後為 **URL-encoded Query String**，非 JSON。
   - 傳統 MPG / 跨境網路：外層為 `MerchantID`、`Version`、`TradeInfo`、`TradeSha`；回傳 `TradeInfo` 解密後為 **JSON**。
   - 電子發票：外層為 `MerchantID_`、`PostData_`（**有底線**）。
4. **高頻業務參數錯誤排查**：
   - `SCTE0305` / `0306` / `0309` / `0310`：TWQR `Mode=2,4` 時 `MerchantOrderNo` 必須留空；`Mode=3,4` 時 `OrderAmt` 必須留空。
   - `SGTR0116` / `STRD0018` / `SGRD0114` / `CTQ05006` / `CTR05006`：查詢或退款的識別欄位（如 `TradeNo` 與 `MerchantOrderNo`）**不可同時帶入，只能擇一**。
   - `CTR05002`：跨境實體 O2O 退款 `SCBRefundTradeInfo` 的 `Version` 必須為 **`3.0`**（付款/查詢為 `2.0`）。
   - `CTR08002` / `CTR08003`：跨境實體 O2O 每日 `23:55~00:05` 暫停退款，且當日未結帳在途金額須大於等於退款金額。
   - O2O Webhook 解析空值：`SCBOOTradeInfoNotify` 的 `Content-Type` 為 **`application/json`**（非 `form-urlencoded`）。
