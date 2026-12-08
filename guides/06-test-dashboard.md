# 測試與驗證指南

## Step 1：本地加解密向量驗證（最優先）

在接上 ezPay 測試伺服器前，先用內建驗證腳本確認你的加密與 SHA256 與官方手冊完全相符：

```bash
# Node.js（免安裝第三方套件）
node test-vectors/verify-node.js

# Python（需安裝 pycryptodome）
python3 test-vectors/verify.py
```

---

## Step 2：啟動公開 HTTPS Tunnel（測試 Webhook 必備）

ezPay 背景通知（`SPayTWQRNotify` / `SCBOOTradeInfoNotify` / MPG `NotifyURL`）無法打進 `localhost`：

```bash
ngrok http 3000
# 複製 Forwarding 的 https://xxxx.ngrok-free.app 填入 NotifyURL
```

---

## Step 3：各產品線測試環境情境對照

### 1. 新版電子錢包 / TWQR（`/API/Twqr/*`，W1.0.2）
- 測試網址：`https://cpayment.ezpay.com.tw/API/Twqr/SCreateTWQR`
- 商店建立時預設僅開啟**電子帳戶 (`EPACC`)**；欲測試信用卡一次付清 (`CREDIT`) 或 TWQR，請登入 `https://cwww.ezpay.com.tw/` →【銷售中心】→【管理商店/商店資料設定】→【詳細資料】點選【申請啟用】（測試區點選後立即自動開通）。
- 呼叫 `SCreateTWQR` 確認回傳 `Status=SUCCESS`，解密取得 `Result[PaymentPageURL]`、`Result[TWQRCode]` 與 `Result[Ptoken]`。
- 測試待付款訂單修改/刪除：呼叫 `SUpdateTWQR`（帶入 `TradeNo` + `Ptoken` + `UpdateAction=1/2`）。
- 測試查詢與退款：付款完成後呼叫 `SGetTWQR`（`OrderStatus=2`）→ 呼叫 `STWQRRefund` 取得 `Rtoken` → 呼叫 `SGetTWQRRefund` 驗證 `RefundStatus=1`。

### 2. 跨境實體商店 O2O（`co2o.ezpay.com.tw`，ezPay_2.0.0）
- 測試商店屬性**必須選擇「跨境實體商店」**（否則回 `CTI04002`）。
- 利用專用測試參數 `TestMode` 驗證兩種核心情境：
  - **`TestMode=0`**：模擬付款方立即付款完成 → 同步回傳 `Status=SUCCESS`（`OrderStatus=2`）。
  - **`TestMode=1`**：模擬須等候付款方輸入密碼確認 → 同步回傳 **`Status=UNKNOW`** → 驗證你的程式是否以 **2 秒以上間隔** 自動輪詢 `SCBGetTradeInfo`（`/APIS/Query`）直至狀態落地！

### 3. 傳統 MPG 與跨境網路交易（`/MPG/mpg_gateway`）

| 支付代碼 | 測試方式與注意事項（依官方手冊） |
|------|------|
| `CREDIT`（一次付清 / 分期 / 約定卡） | 測試卡號固定為 **`4000-2222-2222-2222`**（有效月年與末三碼任意填寫；其他卡號一律交易失敗） |
| `CREDIT`（紅利折抵 `CreditRed=1`） | 測試卡號固定為 **`4003-5522-2222-2222`** |
| `P2GEACC` / `EPACC` | 先於測試區註冊買家個人會員，至會員專區選擇 WebATM 模擬儲值（測試區直接儲值成功），儲值餘額須大於商品金額 |
| `ACCLINK` | 於測試區買家會員中心新增約定連結存款帳戶，系統會直接模擬驗證成功並產生隨機模擬帳號 |
| `WEBATM` / `VACC` / `CVS` | 測試區不會導向真實銀行，取號/結帳後系統會立刻模擬交易完成並發送通知 |
| `ALIPAY`（跨境網路） | 測試區不導向支付寶畫面，直接模擬完成交易並發送通知 |
| `WECHAT`（跨境網路） | 測試區產出模擬微信二維碼，**30 秒後**自動模擬完成交易並發送通知 |

---

## Step 4：常見錯誤碼快速排查

| 錯誤代碼 | 產品線 | 根本原因與修復方向 |
|---------|------|------|
| `SCTE0006` / `SCTE0007` | 電子錢包 TWQR | 外層誤寫成 `EncryptData_`（多了底線）或未用 `application/x-www-form-urlencoded` |
| `SCTE0009` / `CTI03001` / `MPG02005` | TWQR / O2O / MPG | SHA256 簽章不符：確認格式為 `HashKey={key}&{hex}&HashIV={iv}` 大寫，且 Node.js 有加 `setAutoPadding(false)` |
| `SCTE0305` / `SCTE0309` | 電子錢包 TWQR | `Mode=2,4` 時 `MerchantOrderNo` 必須留空；`Mode=3,4` 時 `OrderAmt` 必須留空 |
| `SGTR0116` / `CTQ05006` / `STRD0018` | TWQR / O2O | 查詢或退款時把 `TradeNo` 與 `MerchantOrderNo`（或 `RefundBarCode`）**同時帶入**了（規範要求只能擇一） |
| `CTR05002` | 跨境實體 O2O | 退款 `SCBRefundTradeInfo` 的 `Version` 帶成 `2.0`（退款必須帶 **`3.0`**） |
| `MPG03001` / `CTI02002` | MPG / O2O | AES 解密失敗：確認 BlockSize = **32**、小寫 Hex 輸出、金鑰與環境（測試 vs 正式）一致 |
