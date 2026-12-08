# FastAPI 完整參考實作（TWQR 電子錢包 / O2O 實體跨境 / 傳統 MPG）

## 模組相依

```bash
pip install pycryptodome requests fastapi uvicorn python-multipart aiosqlite
```

## ezpay.py（加解密與封包模組）

```python
import hashlib
import hmac
import json
import os
import time
import urllib.parse
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

UID = os.getenv("EZPAY_MERCHANT_ID", "PG300000725648")
HASH_KEY = os.getenv("EZPAY_HASH_KEY", "你的32碼HashKey________________")
HASH_IV = os.getenv("EZPAY_HASH_IV", "你的16碼HashIV__")
IS_PROD = os.getenv("EZPAY_PRODUCTION", "false").lower() == "true"

PAYMENT_URL = "https://payment.ezpay.com.tw" if IS_PROD else "https://cpayment.ezpay.com.tw"
O2O_URL = "https://o2o.ezpay.com.tw" if IS_PROD else "https://co2o.ezpay.com.tw"

def aes_encrypt(plaintext: str, key: str = HASH_KEY, iv: str = HASH_IV) -> str:
    """AES-256-CBC + PKCS7 (block size 32) + 小寫 hex"""
    padded = pad(plaintext.encode("utf-8"), 32, style="pkcs7")
    cipher = AES.new(key.encode("utf-8"), AES.MODE_CBC, iv.encode("utf-8"))
    return cipher.encrypt(padded).hex()

def aes_decrypt(encrypted_hex: str, key: str = HASH_KEY, iv: str = HASH_IV) -> str:
    """AES-256-CBC 解密並移除 32-byte PKCS7 padding"""
    decipher = AES.new(key.encode("utf-8"), AES.MODE_CBC, iv.encode("utf-8"))
    decrypted = decipher.decrypt(bytes.fromhex(encrypted_hex))
    return unpad(decrypted, 32, style="pkcs7").decode("utf-8")

def sha256_sign(aes_hex_str: str, key: str = HASH_KEY, iv: str = HASH_IV) -> str:
    """SHA256(HashKey={key}&{aes_hex}&HashIV={iv}) -> 大寫 64 碼 hex"""
    raw = f"HashKey={key}&{aes_hex_str}&HashIV={iv}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest().upper()

def verify_sha256(aes_hex_str: str, received_hash: str, key: str = HASH_KEY, iv: str = HASH_IV) -> bool:
    expected = sha256_sign(aes_hex_str, key, iv)
    return hmac.compare_digest(expected, (received_hash or "").upper())

def build_api_envelope(api_id: str, version: str, inner_params: dict, uid: str = UID) -> dict:
    """新版電子錢包 / TWQR (W1.0.2) 與跨境實體 O2O (ezPay_2.0.0) 共用請求封包"""
    ordered = {
        "TimeStamp": str(int(time.time())),
        "APIID": api_id,
        "Version": version,
        "UID": uid,
        **inner_params,
    }
    encoded = urllib.parse.urlencode(ordered)
    encrypt_data = aes_encrypt(encoded)
    hash_data = sha256_sign(encrypt_data)
    return {
        "APIID": api_id,
        "Version": version,
        "UID": uid,
        "EncryptData": encrypt_data,
        "HashData": hash_data,
    }

def decrypt_urlencoded_envelope(encrypt_data_hex: str, hash_data: str) -> dict:
    """驗章並解密 TWQR / O2O 回傳或通知的 EncryptData（URL-encoded query string）"""
    if not verify_sha256(encrypt_data_hex, hash_data):
        raise ValueError("HashData SHA256 驗章失敗")
    plain = aes_decrypt(encrypt_data_hex)
    return {k: v[0] for k, v in urllib.parse.parse_qs(plain, keep_blank_values=True).items()}

def create_mpg_order(params: dict) -> tuple[dict, str, str]:
    """傳統 MPG (ezPay_1.0.2) 建單"""
    timestamp = str(int(time.time()))
    trade = {
        "MerchantID": UID,
        "TimeStamp": timestamp,
        "Version": "1.0",
        "MerchantOrderNo": params["MerchantOrderNo"],
        "Amt": str(params["Amt"]),
        "ItemDesc": params["ItemDesc"],
        "ReturnURL": params.get("ReturnURL", ""),
        "ClientBackURL": params.get("ClientBackURL", ""),
        "NotifyURL": params.get("NotifyURL", ""),
    }
    encoded = urllib.parse.urlencode(trade)
    trade_info = aes_encrypt(encoded)
    trade_sha = sha256_sign(trade_info)
    return trade, trade_info, trade_sha

def decrypt_mpg_response(trade_info_hex: str, trade_sha: str) -> dict:
    """傳統 MPG 回傳 TradeInfo 解密後為 JSON"""
    if not verify_sha256(trade_info_hex, trade_sha):
        raise ValueError("TradeSha SHA256 驗章失敗")
    return json.loads(aes_decrypt(trade_info_hex))
```

---

## main.py（FastAPI 服務實作）

```python
import json
import os
import aiosqlite
import requests
from fastapi import FastAPI, Request, BackgroundTasks, Form, HTTPException
from fastapi.responses import PlainTextResponse, HTMLResponse
from pydantic import BaseModel

import ezpay

app = FastAPI(title="ezPay 簡單付 API 整合服務")
DB_PATH = "payments.db"
BASE_URL = os.getenv("BASE_URL", "https://your-domain.com")

async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                merchant_order_no TEXT UNIQUE NOT NULL,
                ptoken TEXT,
                trade_no TEXT,
                status TEXT DEFAULT 'PENDING',
                amt INTEGER,
                paid_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.commit()

@app.on_event("startup")
async def startup():
    await init_db()

# =========================================================
# 1. 新版電子錢包 / TWQR 建單與查詢 (W1.0.2)
# =========================================================
class TwqrOrderReq(BaseModel):
    order_no: str
    amt: int
    item_desc: str

@app.post("/twqr/orders")
async def create_twqr_order(body: TwqrOrderReq):
    envelope = ezpay.build_api_envelope("SCreateTWQR", "1.0", {
        "Mode": 1,
        "Template": "STANDARD01",
        "LangType": "1",
        "MerchantOrderNo": body.order_no,
        "NotifyURL": f"{BASE_URL}/webhooks/twqr",
        "ReturnURL": f"{BASE_URL}/return/twqr",
        "ClientBackURL": f"{BASE_URL}/",
        "Currency": "TWD",
        "OrderAmt": body.amt,
        "ItemDesc": body.item_desc,
    })
    resp = requests.post(f"{ezpay.PAYMENT_URL}/API/Twqr/SCreateTWQR", data=envelope, timeout=15)
    outer = json.loads(resp.text)
    if outer.get("Status") != "SUCCESS":
        raise HTTPException(400, detail=outer)

    inner = ezpay.decrypt_urlencoded_envelope(outer["EncryptData"], outer["HashData"])
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR IGNORE INTO orders (merchant_order_no, ptoken, trade_no, amt) VALUES (?, ?, ?, ?)",
            [body.order_no, inner.get("Result[Ptoken]"), inner.get("Result[TradeNo]"), body.amt],
        )
        await db.commit()
    return {"status": "SUCCESS", "data": inner}

@app.post("/webhooks/twqr")
async def twqr_webhook(request: Request, background: BackgroundTasks):
    form = await request.form()
    try:
        parsed = ezpay.decrypt_urlencoded_envelope(
            str(form.get("EncryptData", "")),
            str(form.get("HashData", "")),
        )
    except Exception:
        return PlainTextResponse("FAIL", status_code=400)

    background.add_task(
        mark_order_paid_idempotent,
        parsed.get("Result[MerchantOrderNo]", ""),
        parsed.get("Result[TradeNo]", ""),
        parsed.get("Status") == "SUCCESS" and parsed.get("Result[OrderStatus]") == "2",
    )
    return PlainTextResponse("SUCCESS", status_code=200)

# =========================================================
# 2. 跨境實體商店 O2O 條碼收款與 JSON Webhook (ezPay_2.0.0)
# =========================================================
class O2OPayReq(BaseModel):
    order_no: str
    barcode: str
    order_amt: int
    amt_payable: int | None = None
    item_desc: str

@app.post("/o2o/pay")
async def o2o_pay(body: O2OPayReq):
    envelope = ezpay.build_api_envelope("SCBOOTradeInfo", "2.0", {
        "MerchantOrderNo": body.order_no,
        "PaymentType": "REROUTE",
        "BarCode": body.barcode,
        "Currency": "TWD",
        "OrderAmt": body.order_amt,
        "AmtPayable": body.amt_payable or body.order_amt,
        "ItemDesc": body.item_desc,
    })
    resp = requests.post(f"{ezpay.O2O_URL}/APIS/Trade", data=envelope, timeout=20)
    outer = resp.json()
    inner = (
        ezpay.decrypt_urlencoded_envelope(outer["EncryptData"], outer["HashData"])
        if outer.get("EncryptData")
        else None
    )
    # 若 outer["Status"] == "UNKNOW"，前端或背景任務須每 >=2 秒呼叫 SCBGetTradeInfo (/APIS/Query)
    return {"status": outer.get("Status"), "data": inner}

@app.post("/webhooks/o2o")
async def o2o_webhook(request: Request, background: BackgroundTasks):
    body = await request.json()  # O2O Notify 為 application/json！
    try:
        parsed = ezpay.decrypt_urlencoded_envelope(
            str(body.get("EncryptData", "")),
            str(body.get("HashData", "")),
        )
    except Exception:
        return PlainTextResponse("FAIL", status_code=400)

    background.add_task(
        mark_order_paid_idempotent,
        parsed.get("Result[MerchantOrderNo]", ""),
        parsed.get("Result[TradeNo]", ""),
        parsed.get("Status") == "SUCCESS" and parsed.get("Result[OrderStatus]") == "2",
    )
    return PlainTextResponse("SUCCESS", status_code=200)

# =========================================================
# 3. 傳統 MPG 幕前表單收款
# =========================================================
@app.post("/mpg/checkout")
async def mpg_checkout(MerchantOrderNo: str = Form(...), Amt: int = Form(...), ItemDesc: str = Form(...)):
    _, trade_info, trade_sha = ezpay.create_mpg_order({
        "MerchantOrderNo": MerchantOrderNo,
        "Amt": Amt,
        "ItemDesc": ItemDesc,
        "NotifyURL": f"{BASE_URL}/webhooks/mpg",
        "ReturnURL": f"{BASE_URL}/return/mpg",
    })
    return HTMLResponse(f"""<!DOCTYPE html>
<html><body onload="document.f.submit()">
<form name="f" action="{ezpay.PAYMENT_URL}/MPG/mpg_gateway" method="POST">
<input type="hidden" name="MerchantID" value="{ezpay.UID}">
<input type="hidden" name="Version" value="1.0">
<input type="hidden" name="TradeInfo" value="{trade_info}">
<input type="hidden" name="TradeSha" value="{trade_sha}">
<button type="submit">前往付款</button>
</form></body></html>""")

async def mark_order_paid_idempotent(order_no: str, trade_no: str, is_paid: bool):
    if not order_no or not is_paid:
        return
    async with aiosqlite.connect(DB_PATH, timeout=5) as db:
        db.row_factory = aiosqlite.Row
        try:
            await db.execute("BEGIN IMMEDIATE")
            cur = await db.execute("SELECT status FROM orders WHERE merchant_order_no = ?", [order_no])
            row = await cur.fetchone()
            if row and row["status"] == "PAID":
                await db.rollback()
                return
            await db.execute(
                """INSERT INTO orders (merchant_order_no, status, trade_no, paid_at)
                   VALUES (?, 'PAID', ?, datetime('now'))
                   ON CONFLICT(merchant_order_no) DO UPDATE SET status='PAID', trade_no=excluded.trade_no, paid_at=datetime('now')""",
                [order_no, trade_no],
            )
            await db.commit()
        except Exception:
            await db.rollback()
            raise
```
