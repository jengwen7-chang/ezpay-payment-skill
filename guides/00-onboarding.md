# ezPay 快速開始（Onboarding）

ezPay 簡單付共有**四大 API 產品線**，底層皆共用同一套 **AES-256-CBC（BlockSize=32）+ SHA256** 加解密，但**網域、外層欄位與版本號不同**。開始寫程式前請先確認你要串接哪一套：

| 產品線 | 適用情境 | 測試環境 URL 前綴 | 正式環境 URL 前綴 | 專屬指南 |
|---|---|---|---|---|
| **1. 新版電子錢包 / TWQR**（`W1.0.2`） | 電子帳戶(`EPACC`)、約定連結帳戶(`ACCLINK`)、信用卡(`CREDIT`)、**TWQR 跨機構錢包**（街口/全支付/台灣Pay/悠遊付/一卡通等） | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` | [08-ewallet-twqr-api.md](08-ewallet-twqr-api.md) |
| **2. 傳統 MPG / 跨境網路交易** | 幕前表單跳轉（含 `VACC` ATM、`CVS` 超商代碼、`WEBATM`、線上 `ALIPAY` / `WECHAT`） | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` | 本篇 + [03](03-express-reference.md) / [04](04-fastapi-reference.md) |
| **3. 跨境實體商店 O2O**（`ezPay_2.0.0`） | 實體門市 POS / 設備掃描消費者條碼（`ALIPAY`、`WECHATPAY`、`REROUTE`） | `https://co2o.ezpay.com.tw` | `https://o2o.ezpay.com.tw` | [09-cross-border-physical-api.md](09-cross-border-physical-api.md) |
| **4. 電子發票**（`EZP_INVI v1.2.2`） | B2C / B2B 開立、作廢、折讓、查詢、手機條碼/捐贈碼驗證 | `https://cinv.ezpay.com.tw` | `https://inv.ezpay.com.tw` | [02-invoice-api.md](02-invoice-api.md) |

> ⚠️ 金流（`payment` / `o2o`）與電子發票（`inv`）的商店金鑰（`HashKey` 32 碼 / `HashIV` 16 碼）各自獨立，**不可混用**。

---

## 安裝依賴

```bash
# Python
pip install pycryptodome requests fastapi uvicorn python-multipart

# Node.js
npm install express axios dotenv
```

---

## 快速開始 A：新版電子錢包 / TWQR 建單（`SCreateTWQR`，W1.0.2 推薦）

呼叫 `/API/Twqr/SCreateTWQR` 後可同時取得 **`PaymentPageURL`（導向支付頁）** 與 **`TWQRCode`（產生 QR Code 供 11 家 TWQR 錢包掃描）**。

### Python

```python
import hashlib, json, time, urllib.parse, requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

UID = "你的商店代號（如 PG300000725648）"
HASH_KEY = "你的HashKey（32字元）"
HASH_IV = "你的HashIV（16字元）"
API_URL = "https://cpayment.ezpay.com.tw/API/Twqr/SCreateTWQR"

def encrypt_payload(params: dict) -> tuple[str, str]:
    encoded = urllib.parse.urlencode(params)
    cipher = AES.new(HASH_KEY.encode(), AES.MODE_CBC, HASH_IV.encode())
    enc_hex = cipher.encrypt(pad(encoded.encode(), 32, style="pkcs7")).hex()
    sha_hex = hashlib.sha256(f"HashKey={HASH_KEY}&{enc_hex}&HashIV={HASH_IV}".encode()).hexdigest().upper()
    return enc_hex, sha_hex

def create_twqr_order(order_no: str, amt: int, desc: str) -> dict:
    inner = {
        "TimeStamp": str(int(time.time())),
        "APIID": "SCreateTWQR",
        "Version": "1.0",
        "UID": UID,
        "Mode": 1,  # 1 = 商店指定金額 + 唯一商店自訂單號
        "MerchantOrderNo": order_no,
        "NotifyURL": "https://your-domain.com/notify/twqr",
        "ReturnURL": "https://your-domain.com/return/twqr",
        "Currency": "TWD",
        "OrderAmt": amt,
        "ItemDesc": desc,
    }
    enc_data, hash_data = encrypt_payload(inner)
    resp = requests.post(API_URL, data={
        "APIID": "SCreateTWQR",
        "Version": "1.0",
        "UID": UID,
        "EncryptData": enc_data,
        "HashData": hash_data,
    }, timeout=15)
    outer = json.loads(resp.text)
    if outer.get("Status") != "SUCCESS":
        raise RuntimeError(outer)
    # 解密回傳 EncryptData（URL-encoded query string）
    dec = AES.new(HASH_KEY.encode(), AES.MODE_CBC, HASH_IV.encode())
    raw = unpad(dec.decrypt(bytes.fromhex(outer["EncryptData"])), 32, style="pkcs7").decode()
    return {k: v[0] for k, v in urllib.parse.parse_qs(raw).items()}
```

> 完整 7 支 API（含修改/取消 `SUpdateTWQR`、退款 `STWQRRefund`、查詢 `SGetTWQR`）詳見 [08-ewallet-twqr-api.md](08-ewallet-twqr-api.md)。

---

## 快速開始 B：傳統 MPG 幕前表單收款（信用卡 / ATM / 超商代碼）

### Node.js（Express）

```javascript
const express = require('express');
const crypto = require('crypto');
const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const MERCHANT_ID = "你的商店代號";
const HASH_KEY = "你的HashKey（32字元）";
const HASH_IV = "你的HashIV（16字元）";
const API_URL = "https://cpayment.ezpay.com.tw/MPG/mpg_gateway";

function aesEncrypt(text) {
    const blockSize = 32;
    const buf = Buffer.from(text, 'utf8');
    const padLen = blockSize - (buf.length % blockSize);
    const padded = Buffer.concat([buf, Buffer.alloc(padLen, padLen)]);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(HASH_KEY), Buffer.from(HASH_IV));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');
}

function aesDecrypt(encryptedHex) {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(HASH_KEY), Buffer.from(HASH_IV));
    decipher.setAutoPadding(false);
    const dec = Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]);
    const padLen = dec[dec.length - 1];
    return dec.subarray(0, dec.length - padLen).toString('utf8');
}

function sha256Sign(aesStr) {
    return crypto.createHash('sha256')
        .update(`HashKey=${HASH_KEY}&${aesStr}&HashIV=${HASH_IV}`)
        .digest('hex').toUpperCase();
}

app.post('/create-order', (req, res) => {
    const { order_no, amt, item_desc } = req.body;
    const trade = {
        MerchantID: MERCHANT_ID,
        TimeStamp: Math.floor(Date.now() / 1000).toString(),
        Version: '1.0',
        MerchantOrderNo: order_no,
        Amt: String(amt),
        ItemDesc: item_desc,
        NotifyURL: 'https://your-domain.com/notify',
        ReturnURL: 'https://your-domain.com/return',
    };
    const paramStr = new URLSearchParams(trade).toString();
    const TradeInfo = aesEncrypt(paramStr);
    const TradeSha = sha256Sign(TradeInfo);
    res.json({ url: API_URL, params: { MerchantID: MERCHANT_ID, Version: '1.0', TradeInfo, TradeSha } });
});

app.post('/notify', (req, res) => {
    const { TradeInfo, TradeSha } = req.body;
    if (sha256Sign(TradeInfo) !== TradeSha) return res.status(400).send('FAIL');
    const data = JSON.parse(aesDecrypt(TradeInfo));
    // 實務上請先回 SUCCESS 再做冪等入帳（見 guides/05-webhook-idempotency.md）
    res.send('SUCCESS');
});
```

### 測試環境專用信用卡號（官方手冊規範）

- **一次付清 / 分期付款 / 約定信用卡測試卡號**：`4000-2222-2222-2222`
- **紅利折抵測試卡號**：`4003-5522-2222-2222`
- **有效月年 / 末三碼 CVV**：任意填寫未來有效月年與任意 3 碼（測試區以其他卡號交易皆會失敗）

---

## 快速開始 C：跨境實體商店 POS 條碼收款（O2O）

門市掃描消費者支付寶 / 微信付款碼，POST 至 `https://co2o.ezpay.com.tw/APIS/Trade`（`APIID=SCBOOTradeInfo`、`Version=2.0`）；若回傳 `Status=UNKNOW`，須每 **2 秒以上** 輪詢 `SCBGetTradeInfo`（`/APIS/Query`）。完整實作見 [09-cross-border-physical-api.md](09-cross-border-physical-api.md)。

---

## 快速開始 D：電子發票快速開立（B2C）

1. 至 `https://cinv.ezpay.com.tw/` 註冊測試商店並新增測試字軌。
2. 外層 POST 欄位固定為 `MerchantID_` 與 `PostData_`（**後方有底線 `_`**）。

```python
import time, urllib.parse
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

MERCHANT_ID = "你的發票商店代號"
HASH_KEY = "你的發票HashKey（32字元）"
HASH_IV = "你的發票HashIV（16字元）"
API_URL = "https://cinv.ezpay.com.tw/Api/invoice_issue"

def issue_invoice_b2c(order_no: str, buyer_name: str, total_amt: int) -> dict:
    tax_amt = round(total_amt - (total_amt / 1.05))
    amt = total_amt - tax_amt
    params = {
        "RespondType": "JSON",
        "Version": "1.5",
        "TimeStamp": str(int(time.time())),
        "MerchantOrderNo": order_no,
        "Status": "1",
        "Category": "B2C",
        "BuyerName": buyer_name,
        "PrintFlag": "N",
        "CarrierType": "2",
        "CarrierNum": "/ABC1234",
        "TaxType": "1",
        "TaxRate": "5",
        "Amt": str(amt),
        "TaxAmt": str(tax_amt),
        "TotalAmt": str(total_amt),
        "ItemName": "測試商品",
        "ItemCount": "1",
        "ItemUnit": "式",
        "ItemPrice": str(total_amt),  # B2C 含稅
        "ItemAmt": str(total_amt),
    }
    query = urllib.parse.urlencode(params)
    cipher = AES.new(HASH_KEY.encode(), AES.MODE_CBC, HASH_IV.encode())
    post_data = cipher.encrypt(pad(query.encode(), 32, style="pkcs7")).hex()
    return {"url": API_URL, "MerchantID_": MERCHANT_ID, "PostData_": post_data}
```

---

## 下一步必讀

- [ ] [01-encryption-deepdive.md](01-encryption-deepdive.md) — 加密核心與四大 API 外層/回傳差異對照
- [ ] [08-ewallet-twqr-api.md](08-ewallet-twqr-api.md) — 新版電子錢包與 TWQR 7 支 API 詳解
- [ ] [09-cross-border-physical-api.md](09-cross-border-physical-api.md) — 跨境實體商店 O2O 與 `UNKNOW` 輪詢機制
- [ ] [05-webhook-idempotency.md](05-webhook-idempotency.md) — **上線前必讀** Webhook 驗章與冪等設計
- [ ] [10-refund-safety.md](10-refund-safety.md) — 三套退款 API 限制與安全防護
