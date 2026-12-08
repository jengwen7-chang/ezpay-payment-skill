# 退款安全機制與三套退款 API 對照

> 基於官方文件：
> - `API_E_wallet_ezPay_1.0.0.pdf`（文件版本 `W1.0.2`：新版電子錢包 / TWQR 退款 `STWQRRefund` + 退款查詢 `SGetTWQRRefund`）
> - `API_Cross_Trans_physical_ezPay_1.0.0.pdf`（文件版本 `ezPay_2.0.0`：跨境實體商店 O2O 退款 `SCBRefundTradeInfo`）
> - `API_Cross_Trans_refund_ezPay_1.0.3.pdf`（跨境網路交易退款 `trade_refund`）

---

## 一、ezPay 三套退款 API 規格與限制總覽

發動退款前，**必須**對照該筆交易原屬的產品線選擇正確端點與 `Version`：

| 項目 | 新版電子錢包 / TWQR<br>（`STWQRRefund`） | 跨境實體商店 O2O<br>（`SCBRefundTradeInfo`） | 跨境網路交易<br>（`trade_refund`） |
|---|---|---|---|
| **正式端點** | `https://payment.ezpay.com.tw/API/Twqr/STWQRRefund` | `https://o2o.ezpay.com.tw/APIS/Trade` | `https://payment.ezpay.com.tw/API/merchant_trade/trade_refund` |
| **測試端點** | `https://cpayment.ezpay.com.tw/API/Twqr/STWQRRefund` | `https://co2o.ezpay.com.tw/APIS/Trade` | `https://cpayment.ezpay.com.tw/API/merchant_trade/trade_refund` |
| **`Version`** | **`1.0`** | **`3.0`** ⚠️（非 2.0） | **`2.1`** |
| **外層欄位** | `APIID`, `Version`, `UID`, `EncryptData`, `HashData` | `APIID`, `Version`, `UID`, `EncryptData`, `HashData` | `MerchantID`, `Version`, `RefundInfo`, `RefundSha` |
| **自訂退款單號** | 必填 `MerchantRefundNo`（String 20，不可重複） | 無 | 無 |
| **原交易識別** | `TradeNo` / `MerchantOrderNo` / `RefundBarCode` **三擇一**（禁同時帶） | `TradeNo` / `MerchantOrderNo` **二擇一**（禁同時帶） | `TradeNo` / `MerchantOrderNo` 擇一（建議 `TradeNo`） |
| **暫停退款時段** | 依財金/機構維護公告 | **每日 `23:55` ~ 隔日 `00:05`**（`CTR08002`） | **每週日 `23:50` ~ 週一 `00:05`** |
| **餘額 / 天期限制** | 訂單須已付款且 `RefundAmt <= RefundLimit` | **當日未結帳累計金額須 >= 欲退金額**（`CTR08003`） | 交易起 **120 天內**；未撥款餘額扣除手續費須足夠 |
| **退款狀態反查** | 支援 `SGetTWQRRefund`（以 `Rtoken` 或 `MerchantRefundNo` 查詢） | 呼叫 `SCBGetTradeInfo` 確認 `OrderStatus=3/4` | 呼叫 `query_trade_info` 確認 `LastAmt` |

> 註：傳統信用卡分期付款與紅利折抵（舊版 MPG `ezPay_1.0.2`）僅支援**全額請退款**，無法部分退款。

---

## 二、退款前必做的四道安全防線

### 1. 嚴格管理員權限驗證（RBAC）
退款 API 一經發動成功即無法取消，端點絕對不可暴露給前台消費者直接觸發，必須限制後台管理員或受保護的內部沖正服務呼叫。

### 2. 發動前業務與時段檢核
- 訂單狀態必須為「已付款」（`PAID` / `OrderStatus=2`）且 `RefundAmt > 0`（整數）。
- `RefundAmt <= 剩餘可退金額 (RefundLimit)`。
- 若為**跨境實體 O2O**，檢查當前時間是否落在 **每日 `23:55 ~ 00:05` 結帳暫停視窗**；若是，應排入佇列待 `00:05` 後或轉人工處理，並注意 `CTR08003` 在途金額不足錯誤。
- 若為**跨境網路交易**，檢查交易時間是否在 **120 天內**，且避開週日 `23:50 ~ 週一 00:05` 清算視窗。

### 3. 唯一退款請求序號與稽核日誌（Audit Log）
- 新版電子錢包 `STWQRRefund` 原生強制要求唯一 `MerchantRefundNo`（20 碼內），務必在發送 API 前先寫入本地 `refund_log` 表並持久化回傳的 **`Rtoken`**（64 碼）。
- 當回傳 `RefundStatus=3`（退款處理中）或 `9`（無法確認狀態）或網路逾時時，**切勿直接換新 `MerchantRefundNo` 重送**！應先呼叫 `SGetTWQRRefund` 查詢原 `MerchantRefundNo` 或 `Rtoken`，確認真實狀態後再決定下一步。

```sql
CREATE TABLE refund_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    merchant_refund_no VARCHAR(20) UNIQUE NOT NULL,
    merchant_order_no VARCHAR(40) NOT NULL,
    trade_no VARCHAR(20),
    rtoken VARCHAR(64),
    refund_amt INT NOT NULL,
    refund_status VARCHAR(20) DEFAULT 'PENDING',
    operator VARCHAR(100) NOT NULL,
    reason TEXT,
    raw_response TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 4. 哪些情況不該自動退款

| 情境 | 正確處置 |
|---|---|
| 付款失敗 / 取消付款 | 未扣款，不需退款 |
| ATM / 超商代碼未繳費過期 | 訂單自動失效，不需退款 |
| 消費者申請退貨 | 須經客服/管理員審核通過後再由後台觸發退款 |
| O2O 條碼收款 `UNKNOW` 輪詢最終仍斷線無法確認 | 先以 `SCBGetTradeInfo` 反查；若仍無法確認付款結果，依實體手冊規範於連線恢復後發動沖正退款 |

---

## 三、新版電子錢包 / TWQR 退款與退款查詢範例（Python）

```python
import hashlib, json, time, urllib.parse, requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

BASE_URL = "https://cpayment.ezpay.com.tw"
UID = "你的商店代號"
HASH_KEY = "你的32碼HashKey"
HASH_IV = "你的16碼HashIV"

def _post_twqr(api_id: str, inner: dict) -> dict:
    encoded = urllib.parse.urlencode(inner)
    cipher = AES.new(HASH_KEY.encode(), AES.MODE_CBC, HASH_IV.encode())
    enc_data = cipher.encrypt(pad(encoded.encode(), 32, style="pkcs7")).hex()
    hash_data = hashlib.sha256(f"HashKey={HASH_KEY}&{enc_data}&HashIV={HASH_IV}".encode()).hexdigest().upper()

    resp = requests.post(
        f"{BASE_URL}/API/Twqr/{api_id}",
        data={"APIID": api_id, "Version": "1.0", "UID": UID, "EncryptData": enc_data, "HashData": hash_data},
        timeout=15,
    )
    outer = json.loads(resp.text)
    if not outer.get("EncryptData"):
        return outer
    dec = AES.new(HASH_KEY.encode(), AES.MODE_CBC, HASH_IV.encode())
    raw = unpad(dec.decrypt(bytes.fromhex(outer["EncryptData"])), 32, style="pkcs7").decode()
    return {"outer": outer, "inner": {k: v[0] for k, v in urllib.parse.parse_qs(raw).items()}}

def refund_twqr_by_trade_no(merchant_refund_no: str, trade_no: str, refund_amt: int) -> dict:
    # 注意：TradeNo / MerchantOrderNo / RefundBarCode 只能擇一帶入！
    return _post_twqr("STWQRRefund", {
        "TimeStamp": str(int(time.time())),
        "APIID": "STWQRRefund",
        "Version": "1.0",
        "UID": UID,
        "MerchantRefundNo": merchant_refund_no,
        "TradeNo": trade_no,
        "RefundType": 1,
        "Currency": "TWD",
        "RefundAmt": refund_amt,
    })

def query_twqr_refund(rtoken: str = "", merchant_refund_no: str = "") -> dict:
    # 注意：Rtoken 與 MerchantRefundNo 只能擇一帶入！
    if bool(rtoken) == bool(merchant_refund_no):
        raise ValueError("Rtoken 與 MerchantRefundNo 必須擇一帶入，不可同時帶入")
    payload = {
        "TimeStamp": str(int(time.time())),
        "APIID": "SGetTWQRRefund",
        "Version": "1.0",
        "UID": UID,
    }
    if rtoken:
        payload["Rtoken"] = rtoken
    else:
        payload["MerchantRefundNo"] = merchant_refund_no
    return _post_twqr("SGetTWQRRefund", payload)
```
