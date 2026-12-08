# Webhook 冪等性（Idempotency）與三種通知格式

> ⚠️ **上線前必讀！** ezPay 可能對同一筆訂單發送多次背景異步通知（網路瞬斷、逾時重試）。若未實作驗章與資料庫寫入鎖冪等機制，將造成重複入帳或重複出貨。

---

## 一、ezPay 三種異步通知（Notify）格式對照

實作 Webhook 端點前，請先確認你串接的產品線採用哪一種入參格式：

| 產品線 | `Content-Type` | 外層接收欄位 | 解密後格式 | 重送與回應規範 |
|---|---|---|---|---|
| **1. 新版電子錢包 / TWQR**<br>（`SPayTWQRNotify`, v1.0） | `application/x-www-form-urlencoded` | `Status`, `APIID`(`SPayTWQRNotify`), `Version`(`1.0`), `UID`, `Message`, `EncryptData`, `HashData` | **URL-encoded Query String**<br>（取 `Result[MerchantOrderNo]`, `Result[OrderStatus]==2`） | HTTP 200 純文字 `SUCCESS` |
| **2. 跨境實體商店 O2O**<br>（`SCBOOTradeInfoNotify`, v2.0） | **`application/json`** ⚠️ | JSON 物件：`Status`, `APIID`(`SCBOOTradeInfoNotify`), `Version`(`2.0`), `UID`, `EncryptData`, `HashData` | **URL-encoded Query String**<br>（取 `Result[MerchantOrderNo]`, `Result[OrderStatus]==2`） | **HTTP Status = 200** 即視為成功；非 200 將**重送至多 3 次**後停止 |
| **3. 傳統 MPG / 跨境網路**<br>（`NotifyURL`, v1.0） | `application/x-www-form-urlencoded` | `Status`, `MerchantID`, `Version`, `TradeInfo`, `TradeSha` | **JSON 字串**<br>（取 `Result.MerchantOrderNo`, `Status=="SUCCESS"`） | HTTP 200 純文字 `SUCCESS` |

> 註：電子發票 API（`inv.ezpay.com.tw`）**沒有 Webhook**，預約開立需排程呼叫 `/Api/invoice_search` 確認狀態。

---

## 二、核心防重送原則

1. **先驗章（Constant-time 比對 SHA256），驗章通過立即回 HTTP 200 `SUCCESS`**，避免業務邏輯耗時觸發 ezPay 重送。
2. **以 `MerchantOrderNo`（或 `TradeNo`）建立資料庫 `UNIQUE` 索引**。
3. **使用資料庫交易鎖定**（PostgreSQL/MySQL `SELECT ... FOR UPDATE`，或 SQLite `BEGIN IMMEDIATE`）確保併發通知下只執行一次狀態轉移。
4. **業務邏輯預期內的付款失敗（`Status != SUCCESS` 或 `OrderStatus == 6`）也要回 HTTP 200 `SUCCESS`**，否則 ezPay 會持續重送失敗通知。

---

## 三、FastAPI 實作範例（同時支援新版 TWQR 與跨境實體 O2O）

```python
import hashlib
import hmac
import urllib.parse
import sqlite3
from fastapi import FastAPI, Request, BackgroundTasks
from fastapi.responses import PlainTextResponse
from Crypto.Cipher import AES
from Crypto.Util.Padding import unpad

app = FastAPI()
HASH_KEY = "你的32碼HashKey"
HASH_IV = "你的16碼HashIV"
DB_PATH = "payments.db"

def verify_and_decrypt_urlencoded(encrypt_data: str, hash_data: str) -> dict:
    expected = hashlib.sha256(
        f"HashKey={HASH_KEY}&{encrypt_data}&HashIV={HASH_IV}".encode("utf-8")
    ).hexdigest().upper()
    if not hmac.compare_digest(expected, hash_data.upper()):
        raise ValueError("HashData 簽章不符")
    decipher = AES.new(HASH_KEY.encode("utf-8"), AES.MODE_CBC, HASH_IV.encode("utf-8"))
    plain = unpad(decipher.decrypt(bytes.fromhex(encrypt_data)), 32, style="pkcs7").decode("utf-8")
    return {k: v[0] for k, v in urllib.parse.parse_qs(plain, keep_blank_values=True).items()}

# 1) 新版電子錢包 / TWQR 背景通知 (application/x-www-form-urlencoded)
@app.post("/webhooks/ezpay-twqr")
async def twqr_notify(request: Request, background: BackgroundTasks):
    form = await request.form()
    enc_data = str(form.get("EncryptData", ""))
    hash_data = str(form.get("HashData", ""))
    try:
        parsed = verify_and_decrypt_urlencoded(enc_data, hash_data)
    except Exception:
        return PlainTextResponse("FAIL", status_code=400)

    background.add_task(settle_order_idempotent, parsed)
    return PlainTextResponse("SUCCESS", status_code=200)

# 2) 跨境實體商店 O2O 異步通知 (application/json)
@app.post("/webhooks/ezpay-o2o")
async def o2o_notify(request: Request, background: BackgroundTasks):
    body = await request.json()
    enc_data = str(body.get("EncryptData", ""))
    hash_data = str(body.get("HashData", ""))
    try:
        parsed = verify_and_decrypt_urlencoded(enc_data, hash_data)
    except Exception:
        return PlainTextResponse("FAIL", status_code=400)

    background.add_task(settle_order_idempotent, parsed)
    return PlainTextResponse("SUCCESS", status_code=200)  # HTTP 200 停止重送

def settle_order_idempotent(parsed: dict):
    order_no = parsed.get("Result[MerchantOrderNo]", "")
    trade_no = parsed.get("Result[TradeNo]", "")
    order_status = parsed.get("Result[OrderStatus]", "")
    if not order_no:
        return

    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    try:
        cur.execute("BEGIN IMMEDIATE")
        cur.execute("SELECT status FROM orders WHERE merchant_order_no = ?", [order_no])
        row = cur.fetchone()
        if row and row["status"] == "PAID":
            conn.rollback()
            return  # 冪等跳過

        if order_status == "2" and parsed.get("Status") == "SUCCESS":
            cur.execute(
                "UPDATE orders SET status = 'PAID', trade_no = ? WHERE merchant_order_no = ?",
                [trade_no, order_no],
            )
            conn.commit()
        else:
            conn.rollback()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
```

---

## 四、MySQL / PostgreSQL 生產環境建議

```sql
CREATE TABLE orders (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    merchant_order_no VARCHAR(40) UNIQUE NOT NULL,
    ptoken VARCHAR(64),
    trade_no VARCHAR(30),
    status ENUM('PENDING','PROCESSING','PAID','REFUNDED','FAILED') DEFAULT 'PENDING',
    amt INT NOT NULL,
    paid_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

在交易中使用 `SELECT status FROM orders WHERE merchant_order_no = %s FOR UPDATE` 鎖定該筆訂單列：若已是 `PAID` 直接 `COMMIT/RETURN`，否則更新為 `PAID` 並寫入 `trade_no`。

---

## 五、上線前檢核清單

- [ ] `NotifyURL` 為公開可存取之 **HTTPS** 網址（不可為 `localhost` 或內網 IP）
- [ ] 新版 TWQR / MPG 使用 `form-urlencoded` 解析；跨境實體 O2O 使用 **`application/json`** 解析
- [ ] 先驗 `HashData` / `TradeSha`（使用 `hmac.compare_digest` / `crypto.timingSafeEqual`）再解密
- [ ] 使用 `SELECT ... FOR UPDATE` 或 `BEGIN IMMEDIATE` 防止併發重送 race condition
- [ ] `ReturnURL`（前景轉導 `STWQRReturn`）僅作畫面顯示，**絕不**單獨作為入帳依據
