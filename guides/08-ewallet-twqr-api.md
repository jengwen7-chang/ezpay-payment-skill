# 新版電子錢包與 TWQR 整合支付 API 指南（W1.0.2）

> **事實來源**：`references/API_E_wallet_ezPay_1.0.0.pdf`（程式版本號：`1.0.0`，API `Version` 帶 `1.0`；文件版本號：**`W1.0.2`**，2026/04/20 更新）

本手冊為 ezPay 簡單付新一代**電子錢包暨 TWQR 跨機構整合支付**串接規格（`/API/Twqr/*` 共 7 支 API），涵蓋 ezPay 自機構交易（電子帳戶、約定連結存款帳戶、信用卡）與財金 TWQR 跨機構電子錢包收款、訂單修改/取消、背景/前景通知、退款與查詢。

---

## 一、支援支付工具與 TWQR 錢包清單

| `PaymentType` 代碼 | 交易性質 | 說明 |
|---|---|---|
| `EPACC` | 自機構交易 | ezPay 電子支付帳戶餘額付款（先扣儲值帳戶，不足再扣收款帳戶；⚠️ 舊版 MPG 為 `P2GEACC`，新版改為 `EPACC`） |
| `ACCLINK` | 自機構交易 | ezPay 約定連結存款帳戶付款 |
| `CREDIT` | 自機構交易 | ezPay 綁定約定信用卡或直接輸入本人信用卡付款 |
| `TWQR` | 跨機構交易 | 財金 TWQR 整合支付（支援參與 TWQR 之各家電子錢包與綁定信用卡） |

**目前支援之 TWQR 電子錢包**：
`ezPay 簡單付`、`台灣 Pay`、`街口支付`、`悠遊付`、`全支付`、`iPassMoney 一卡通`、`icashPay`、`全盈+PAY`、`歐付寶`、`橘子支付`、`玉山 Wallet`。

---

## 二、7 支 API 端點總覽

- **測試環境前綴**：`https://cpayment.ezpay.com.tw`
- **正式環境前綴**：`https://payment.ezpay.com.tw`

| 類型 | API 名稱 | `APIID` 參數 | `Version` | 端點路徑 / 方向 |
|---|---|---|---|---|
| 訂單處理 | 訂單建立 | `SCreateTWQR` | `1.0` | `POST /API/Twqr/SCreateTWQR` |
| 訂單處理 | 訂單修改及取消 | `SUpdateTWQR` | `1.0` | `POST /API/Twqr/SUpdateTWQR` |
| 交易處理 | 交易結果背景異步通知 | `SPayTWQRNotify` | `1.0` | ezPay `POST` → 商店 `NotifyURL` |
| 交易處理 | 交易結果轉導暨前景通知 | `STWQRReturn` | `1.0` | ezPay `POST` → 商店 `ReturnURL` |
| 交易處理 | 交易退款 | `STWQRRefund` | `1.0` | `POST /API/Twqr/STWQRRefund` |
| 交易查詢 | 訂單暨交易結果查詢 | `SGetTWQR` | `1.0` | `POST /API/Twqr/SGetTWQR` |
| 交易查詢 | 退款查詢 | `SGetTWQRRefund` | `1.0` | `POST /API/Twqr/SGetTWQRRefund` |

---

## 三、統一電文結構與加解密流程

### 1. 外層 HTTP POST 請求（商戶 → ezPay）

- **Method / Content-Type**：`POST` / `application/x-www-form-urlencoded`（UTF-8）
- **外層固定 5 個欄位**（**無底線**，勿與電子發票 `PostData_` 混淆）：

| 參數名稱 | 必填 | 型態 | 說明 |
|---|---|---|---|
| `APIID` | V | String(20) | 對應上表 `APIID`（如 `SCreateTWQR`） |
| `Version` | V | String(5) | 固定帶 `1.0` |
| `UID` | V | String(15) | 商店代號（如 `PG300000725648` 或 `300000000066`） |
| `EncryptData` | V | String | 內層參數經 URL Encode 後，以 AES-256-CBC（BlockSize=32, PKCS#7）加密之**小寫 Hex** |
| `HashData` | V | String(64) | `SHA256("HashKey={HashKey}&{EncryptData}&HashIV={HashIV}")` 轉**大寫 Hex** |

### 2. 回傳與通知解碼流程（極重要！）

1. **同步 API 回傳**：HTTP Header `Content-Type: text/html`，Body 為 **JSON 物件**：
   ```json
   {
     "Status": "SUCCESS",
     "Message": "訂單建立成功",
     "APIID": "SCreateTWQR",
     "Version": "1.0",
     "UID": "PG300000725648",
     "EncryptData": "7db234bf...",
     "HashData": "587EA93F..."
   }
   ```
2. **背景通知 (`SPayTWQRNotify`) / 前景轉導 (`STWQRReturn`)**：ezPay 以 `application/x-www-form-urlencoded` POST 到商店網址，外層表單欄位為 `Status`、`APIID`、`Version`、`UID`、`Message`、`EncryptData`、`HashData`。
3. **驗章與解密 `EncryptData`**：
   - 先計算 `SHA256("HashKey=" + HashKey + "&" + EncryptData + "&HashIV=" + HashIV).toUpperCase()`，必須與 `HashData` 完全一致。
   - 以 AES-256-CBC（BlockSize = 32, PKCS#7 unpad）解密 `EncryptData`（hex → bytes）。
   - ⚠️ **解密後明文為 URL-encoded Query String（非 JSON！）**，例如：
     `TimeStamp=1761731065&Status=SUCCESS&Message=%E8%A8%82...&Result%5BPtoken%5D=20ebac...&Result%5BPaymentPageURL%5D=https%3A%2F%2F...&ResponseType=R1`
   - 使用 URL query parser（如 Python `urllib.parse.parse_qs`、Node.js `URLSearchParams`）解碼後，提取 `Result[欄位名]`。

---

## 四、各 API 詳細參數規格

### 1. 訂單建立 API（`SCreateTWQR`）

**`EncryptData` 內層參數**：

| 參數名稱 | 必填 | 型態 | 說明 |
|---|---|---|---|
| `TimeStamp` | V | String(50) | Unix 秒級時間戳（建議放第一組參數） |
| `APIID` | V | String(20) | 固定 `SCreateTWQR` |
| `Version` | V | String(5) | 固定 `1.0` |
| `UID` | V | String(15) | 商店代號 |
| `Mode` | V | int(1) | **開單模式（嚴格連動訂單號與金額必填/必空規則）**：<br>`1` = 商店指定金額 + 帶唯一 `MerchantOrderNo`<br>`2` = 商店指定金額 + ezPay 自動產單號（`MerchantOrderNo` **必須為空**）<br>`3` = 消費者輸入金額 + 商店帶唯一 `MerchantOrderNo`（`OrderAmt` **必須為空**）<br>`4` = 消費者輸入金額 + ezPay 自動產單號（`MerchantOrderNo` 與 `OrderAmt` **皆必須為空**） |
| `Template` | + | String(10) | 支付頁模板，預設 `STANDARD01` |
| `LangType` | + | String(5) | 預設 `1`（`1`=中文、`2`=英文） |
| `TWQRLifeTime` | + | int(7) | QRCode 有效秒數，未帶預設 `300` 秒（1 天 `86400`，上限 31 天 `2678400`） |
| `ExpireTime` | + | String(19) | QR Code 付款截止時間 `YYYY-MM-DD HH:MM:SS`（若有值優先於 `TWQRLifeTime`，不可為過去時間） |
| `WebToAppEnabled` | + | int(1) | 手機網頁中轉頁喚醒 App：<br>`1` = 支付頁開啟中轉頁（預設）<br>`2` = 支付頁關閉中轉頁<br>`3` = 支付頁關閉中轉頁並以 API 回傳 `Result[WebtoApp]` 發動參數 |
| `MerchantOrderNo` | + | String(20) | 商店自訂單號（限英、數、`_`；`Mode=1,3` 必填，`Mode=2,4` 必空） |
| `NotifyURL` | + | String | 取得最終交易結果時發動背景異步通知（`SPayTWQRNotify`） |
| `ReturnURL` | + | String | 取得最終交易結果時自支付頁前景轉導（`STWQRReturn`） |
| `ClientBackURL` | + | String | 填寫時於支付頁顯示「返回商店」按鈕 |
| `Currency` | V | String(3) | 固定 `TWD` |
| `OrgOrderAmt` | + | int(8) | 原始訂單金額（未帶時等同 `OrderAmt`） |
| `OrderAmt` | V* | int(8) | 應付金額（新台幣整數，`0 < OrderAmt <= OrgOrderAmt`；`Mode=1,2` 必填，`Mode=3,4` 必空） |
| `ItemDesc` | V | String(50) | 商品資訊（UTF-8） |

**回傳 `Result` 核心欄位**：
- `Ptoken` (`String(64)`)：**每筆交易唯一 Token**（呼叫 `SUpdateTWQR` 修改/取消訂單時必備，務必存入資料庫！）
- `TradeNo` (`String(20)`)：ezPay 交易序號（亦為 TWQR 中的訂單編號，如 `EP2510291744259ND`）
- `OrderStatus` (`Int(2)`)：`1`（待付款）
- `PaymentPageURL` (`String`)：ezPay 支付頁網址（可導向消費者瀏覽器前往付款）
- `TWQRCode` (`String(999)`)：可供 TWQR 參與機構掃描辨識之 QRCode 內容字串
- `WebtoApp` (`String(9999)`)：當請求 `WebToAppEnabled=3` 時回傳財金中轉頁發動參數
- 其餘回傳欄位：`MerchantID`、`MerchantOrderNo`、`Currency`、`OrgOrderAmt`、`OrderAmt`、`ItemDesc`、`RequestTime`、`ExpireTime`、`NotifyURL`、`ReturnURL`、`ClientBackURL`。

---

### 2. 訂單修改及取消 API（`SUpdateTWQR`）

僅限 **`OrderStatus=1`（待付款）** 之訂單可刪除或修改過期時間/回呼網址。

**`EncryptData` 內層參數**：
- 必填：`TimeStamp`、`APIID=SUpdateTWQR`、`Version=1.0`、`UID`、`TradeNo` (String 20)、`Ptoken` (String 64)、`UpdateAction` (`1`=刪除訂單、`2`=更新訂單資訊)。
- `UpdateAction=2` 時選填（**至少須帶入其中一項**）：`ExpireTime` (`YYYY-MM-DD HH:MM:SS`，不可為過去時間)、`NotifyURL`、`ReturnURL`、`ClientBackURL`。

---

### 3. 背景異步通知（`SPayTWQRNotify`）與前景轉導（`STWQRReturn`）

兩者皆由 ezPay 以 `POST`（`application/x-www-form-urlencoded`）發送至商店 `NotifyURL` / `ReturnURL`，差別僅在 `APIID` 分別為 `SPayTWQRNotify` 與 `STWQRReturn`（請務必以背景 `SPayTWQRNotify` 搭配冪等鎖定作為最終入帳依據）。

**解密後 `Result` 共同欄位**：
`Ptoken`、`OrderStatus`（`2`=已付款、`5`=取消付款/全額退款、`6`=付款失敗、`7`=等候付款結果中、`10`=暫時無法確定）、`UID`、`MerchantOrderNo`、`TradeNo`、`Currency`、`OrgOrderAmt`、`OrderAmt`、`AmtPaid`（扣除紅利/優惠後消費者實付金額）、`PaymentType`（`EPACC` / `ACCLINK` / `CREDIT` / `TWQR`）、`RequestTime`、`PaymentTime`（等候確認時為 `"-"`）。

**依支付工具附帶之專屬欄位**：
- **自機構買方資訊**：`BuyerMemNo`、`BuyerEPANo`（跨機構時無此兩欄）
- **自機構信用卡 (`CREDIT`)**：`RespondCode`、`Auth`、`AuthDate` (8碼)、`AuthTime` (6碼)、`AuthBank`、`Card6No`、`Card4No`、`ECI`、`CardIssuer`、`CardBrand`（`U`=聯合/`V`=VISA/`M`=MasterCard/`J`=JCB/`C`=銀聯/`A`=AE）、`CardType`（`C`=普/`G`=金/`P`=白金/`S`=御璽鈦金晶緻/`I`=無限世界/`B`=商務）
- **自機構約定連結帳戶 (`ACCLINK`)**：`AccLinkMSGNo`、`AccLinkRTNCode`、`AccLinkRTNMsg`、`AccLinkBank`、`AccLinkNo`（末五碼）
- **跨機構交易 (`TWQR`)**：
  - `BuyAccNo` (`String(16)`)：其他機構買方電子帳戶帳號（註：在 `SGetTWQR` 查詢回傳中此欄命名為 `CardNumber`）
  - `BankCode` (`String(10)`) / `BankName` (`String(30)`)：買方金融機構代號與名稱
  - `CarrierID` (`String(8)`)：**其他機構買方電子發票手機條碼**（收到財金資訊時帶出，可直接銜接電子發票開立！）
  - `FeeType` (`Int(2)`)：`1`=電支支援信用卡費率、`2`=電支不支援信用卡費率、`3`=台灣 Pay 費率
  - `BusDate` (`String(8)`)、`FiscSTAN` (`String(10)`)、`FiscRC` (`String(4)`)：財金跨行營業日、序號、回應碼
  - `QrRefNo` (`String(36)`)：TWQR 跨境交易序號

---

### 4. 交易退款 API（`STWQRRefund`）

**`EncryptData` 內層參數**：
- 必填：`TimeStamp`、`APIID=STWQRRefund`、`Version=1.0`、`UID`、**`MerchantRefundNo`**（`String(20)`，商店自定義退款請求序號，同一商店不可重複）、`RefundType`（固定 `1`）、`Currency`（固定 `TWD`）、`RefundAmt`（`Int(8)`，大於 0 之整數）。
- **訂單識別三擇一必填（⚠️ 嚴禁同時帶入，否則回 `STRD0018`）**：
  - `TradeNo` (`String(20)`)
  - `MerchantOrderNo` (`String(20)`)
  - `RefundBarCode` (`String(18)`，Code128 SetB 退款條碼)

**回傳 `Result` 核心欄位**：
- `OrderStatus`：`1`=待付款、`2`=已付款、`3`=部分退款、`4`/`5`=全額退款（4、5 皆代表全額退款）、`6`=付款失敗、`7`=等候付款結果中、`8`=訂單逾時未付款、`9`=刪除訂單、`10`=暫時無法確定
- `RefundStatus`：`1`=退款成功、`2`=退款失敗、`3`=退款處理中、`9`=無法確認退款請求狀態
- **`Rtoken`** (`String(64)`)：**每筆退款唯一 Token**（供 `SGetTWQRRefund` 查詢退款狀態）
- 其餘欄位：`RefundType`、`RefundBarCode`、`MerchantOrderNo`、`TradeNo`、`Currency`、`RefundAmt`、`RefundLimit`（剩餘可退金額）、`RefundTime`、`MerchantRefundNo`。

---

### 5. 訂單暨交易結果查詢 API（`SGetTWQR`）

- **`EncryptData` 內層參數**：`TimeStamp`、`APIID=SGetTWQR`、`Version=1.0`、`UID`，以及 **`MerchantOrderNo` 與 `TradeNo` 二擇一必填（不可同時帶入，否則回 `SGTR0116`）**。
- **回傳 `Result`**：包含 `OrderStatus` (`1`~`10`)、`MerchantOrderNo`、`TradeNo`、`Currency`、`OrgOrderAmt`、`OrderAmt`、`AmtPaid`、`PaymentType`、`TotalRefundAmt`、`RefundLimit`、`RequestTime`、`PaymentTime`、跨機構欄位（`CardNumber`、`BankCode`、`BankName`、`CarrierID`、`FeeType`、`BusDate`、`FiscSTAN`、`FiscRC`）及原建單設定（`Mode`［含 `5`=立牌模式］、`Template`、`LangType`、`WebToAppEnabled`、`PaymentPageURL`、`TWQRCode`、`ExpireTime`、`NotifyURL`、`ReturnURL`、`ClientBackURL`、`WebtoApp`）。

---

### 6. 退款查詢 API（`SGetTWQRRefund`）

- **`EncryptData` 內層參數**：`TimeStamp`、`APIID=SGetTWQRRefund`、`Version=1.0`、`UID`，以及 **`Rtoken` (String 64) 與 `MerchantRefundNo` (String 20) 二擇一必填（不可同時帶入，否則回 `SGRD0114`）**。
- **回傳 `Result`**：`RefundStatus` (`1`/`2`/`3`/`9`)、`MerchantOrderNo`、`TradeNo`、`MerchantRefundNo`、`Rtoken`、`RefundType`、`Currency`、`RefundAmt`、`RefundTime`、`RefundCompleteTime`。

---

## 五、Python 與 Node.js 串接範例（`SCreateTWQR` + 回傳解碼）

### Python 範例

```python
import hashlib
import json
import time
import urllib.parse
import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

UID = "PG300000725648"
HASH_KEY = "Ffp0r8VUgQYr8gwI4h87sDgF7xoJqvT5"  # 32 chars
HASH_IV = "C5z8QsHpnJ6JH9bP"                   # 16 chars
BASE_URL = "https://cpayment.ezpay.com.tw"

def twqr_encrypt(params: dict) -> tuple[str, str]:
    # Step 1: URL Encode (TimeStamp 放第一組)
    encoded = urllib.parse.urlencode(params)
    # Step 2: AES-256-CBC (BlockSize = 32, PKCS#7) -> 小寫 hex
    cipher = AES.new(HASH_KEY.encode("utf-8"), AES.MODE_CBC, HASH_IV.encode("utf-8"))
    encrypt_data = cipher.encrypt(pad(encoded.encode("utf-8"), 32, style="pkcs7")).hex()
    # Step 3 & 4: SHA256(HashKey=...&EncryptData&HashIV=...) -> 大寫 hex
    raw_sha = f"HashKey={HASH_KEY}&{encrypt_data}&HashIV={HASH_IV}"
    hash_data = hashlib.sha256(raw_sha.encode("utf-8")).hexdigest().upper()
    return encrypt_data, hash_data

def twqr_decrypt(encrypt_data_hex: str, hash_data: str) -> dict:
    expected_sha = hashlib.sha256(
        f"HashKey={HASH_KEY}&{encrypt_data_hex}&HashIV={HASH_IV}".encode("utf-8")
    ).hexdigest().upper()
    if expected_sha != hash_data:
        raise ValueError("HashData SHA256 驗章失敗")
    decipher = AES.new(HASH_KEY.encode("utf-8"), AES.MODE_CBC, HASH_IV.encode("utf-8"))
    decrypted = unpad(decipher.decrypt(bytes.fromhex(encrypt_data_hex)), 32, style="pkcs7").decode("utf-8")
    # 解密後為 URL-encoded query string（含 Result[key]=value）
    return {k: v[0] for k, v in urllib.parse.parse_qs(decrypted, keep_blank_values=True).items()}

def create_twqr_order(order_no: str, amount: int, item_desc: str) -> dict:
    inner = {
        "TimeStamp": str(int(time.time())),
        "APIID": "SCreateTWQR",
        "Version": "1.0",
        "UID": UID,
        "Mode": 1,
        "Template": "STANDARD01",
        "LangType": "1",
        "MerchantOrderNo": order_no,
        "NotifyURL": "https://your-domain.com/webhooks/ezpay-twqr",
        "ReturnURL": "https://your-domain.com/orders/return",
        "ClientBackURL": "https://your-domain.com/",
        "Currency": "TWD",
        "OrderAmt": amount,
        "ItemDesc": item_desc,
    }
    encrypt_data, hash_data = twqr_encrypt(inner)
    resp = requests.post(
        f"{BASE_URL}/API/Twqr/SCreateTWQR",
        data={
            "APIID": "SCreateTWQR",
            "Version": "1.0",
            "UID": UID,
            "EncryptData": encrypt_data,
            "HashData": hash_data,
        },
        timeout=15,
    )
    outer = json.loads(resp.text)
    if outer.get("Status") != "SUCCESS":
        raise RuntimeError(f"建單失敗: {outer.get('Status')} {outer.get('Message')}")
    return twqr_decrypt(outer["EncryptData"], outer["HashData"])
```

### Node.js 範例

```javascript
const crypto = require('crypto');

function twqrEncrypt(params, hashKey, hashIV) {
  const encoded = new URLSearchParams(params).toString();
  const blockSize = 32;
  const padLen = blockSize - (Buffer.byteLength(encoded, 'utf8') % blockSize);
  const padded = Buffer.concat([Buffer.from(encoded, 'utf8'), Buffer.alloc(padLen, padLen)]);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(hashKey), Buffer.from(hashIV));
  cipher.setAutoPadding(false);
  const encryptData = Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');
  const hashData = crypto
    .createHash('sha256')
    .update(`HashKey=${hashKey}&${encryptData}&HashIV=${hashIV}`)
    .digest('hex')
    .toUpperCase();
  return { encryptData, hashData };
}

function twqrDecrypt(encryptDataHex, hashData, hashKey, hashIV) {
  const expected = crypto
    .createHash('sha256')
    .update(`HashKey=${hashKey}&${encryptDataHex}&HashIV=${hashIV}`)
    .digest('hex')
    .toUpperCase();
  if (expected !== hashData) throw new Error('HashData mismatch');

  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(hashKey), Buffer.from(hashIV));
  decipher.setAutoPadding(false);
  const buf = Buffer.concat([decipher.update(Buffer.from(encryptDataHex, 'hex')), decipher.final()]);
  const padLen = buf[buf.length - 1];
  const queryStr = buf.subarray(0, buf.length - padLen).toString('utf8');
  return Object.fromEntries(new URLSearchParams(queryStr));
}
```

---

## 六、官方 PDF（W1.0.2）勘誤與必防踩坑

1. **外層欄位沒有底線 `_`**：官方 PDF 附件一 Step 5（第 60 頁）範例誤印為 JSON 與 `"EncryptData_"`、`"HashData_"`，但實際所有端點與錯誤碼（`SCTE0006` / `SCTE0007`）皆要求 **`application/x-www-form-urlencoded`** 且欄位名為 **`EncryptData`** 與 **`HashData`**（無底線）。
2. **SHA256 前後綴名稱**：官方 PDF 附件三（第 65 頁）上方公式框誤印為 `Haskey={金鑰}&...&IV={IV 值}`，實際運算（經附件一與附件三測試向量驗證）固定為 **`HashKey={HashKey}&{EncryptData}&HashIV={HashIV}`**。
3. **退款查詢欄位為 `Rtoken` 而非 `RscNo`**：附件二/三舊範例明文寫 `RscNo=...`，但第十章 `SGetTWQRRefund` 正式規格與錯誤碼（`SGRD0113`~`SGRD0116`）皆為 **`Rtoken`**（64 碼）。
4. **回傳 `EncryptData` 解密後不是 JSON**：與傳統 MPG `TradeInfo` 解密為 JSON 不同，`/API/Twqr/*` 全系列 `EncryptData` 解密後皆為 **URL-encoded query string**（`Result[Ptoken]=...`）。
5. **查詢與退款的識別欄位互斥**：`SGetTWQR`（`TradeNo` / `MerchantOrderNo`）、`STWQRRefund`（`RefundBarCode` / `MerchantOrderNo` / `TradeNo`）、`SGetTWQRRefund`（`Rtoken` / `MerchantRefundNo`）皆為**擇一帶入，不可同時帶入**！

---

## 七、錯誤代碼速查（依前綴分類）

| 代碼前綴 | 對應 API | 常見關鍵錯誤碼 |
|---|---|---|
| `SCTE*` | `SCreateTWQR` 訂單建立 | `SCTE0009` HashData 錯誤、`SCTE0303`~`0310` `Mode` 與單號/金額必填必空衝突、`SCTE0315` `ExpireTime` 為過去時間、`SCTE0324` `OrderAmt > OrgOrderAmt`、`SCTE0602` 未啟用 TWQR、`SCTE0603`/`0604` 商店訂單編號重複 |
| `SUTR*` | `SUpdateTWQR` 修改/取消 | `SUTR0202` `Ptoken` 不相符、`SUTR0203` 訂單不為待付款狀態 |
| `SPTN*` | `SPayTWQRNotify` 背景通知 | `SPTN0203` 訂單及商店未設定 Notify 網址 |
| `STRN*` | `STWQRReturn` 前景轉導 | `STRN0202` 商店交易設定及 ReturnURL 查詢失敗 |
| `STRD*` | `STWQRRefund` 交易退款 | `STRD0017` 三項識別皆空、`STRD0018` 三項識別同時帶入、`STRD0027` `MerchantRefundNo` 重複、`STRD0028`/`0202` 不可退款/非已付款、`STRD0203` 超過可退金額 |
| `SGTR*` | `SGetTWQR` 訂單查詢 | `SGTR0116` `TradeNo` 與 `MerchantOrderNo` 同時帶入、`SGTR0117` 兩者皆空、`SGTR0201` 訂單查詢失敗 |
| `SGRD*` | `SGetTWQRRefund` 退款查詢 | `SGRD0113` `Rtoken` 與 `MerchantRefundNo` 皆空、`SGRD0114` 兩者同時帶入 |
