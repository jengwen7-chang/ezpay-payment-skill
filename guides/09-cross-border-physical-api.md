# 跨境實體商店（O2O 條碼收款）API 指南（ezPay_2.0.0）

> **事實來源**：`references/API_Cross_Trans_physical_ezPay_1.0.0.pdf`（官方下載檔名為 `1.0.0`，內頁實際文件版本號：**`ezPay_2.0.0`**，2019/11/05 更新）

本手冊適用於**實體門市 POS 機、端末設備或收銀 App** 進行跨境被掃交易（店員掃描境外消費者出示之支付寶 / 微信支付一維 `BarCode` 或二維 `QRCode`），支援同步付款、等候確認輪詢、異步通知、狀態查詢與退款。

> ⚠️ **切勿與「跨境網路交易 MPG」混淆**：
> - **跨境網路交易**（`API_Cross_Trans_ezPay_1.0.1`）走 `payment.ezpay.com.tw/MPG/mpg_gateway`、微信代碼為 `WECHAT`。
> - **跨境實體商店 O2O**（本指南）走獨立網域 **`o2o.ezpay.com.tw/APIS/*`**、外層採用 `APIID` + `UID` + `EncryptData` + `HashData`，且微信代碼為 **`WECHATPAY`**（另支援 `REROUTE` 自動分流）！

---

## 一、環境網域與 4 項服務端點

- **測試環境網域**：`https://co2o.ezpay.com.tw`
- **正式環境網域**：`https://o2o.ezpay.com.tw`

| 串接服務 | `APIID` | **`Version`** | 測試環境 URL | 正式環境 URL |
|---|---|---|---|---|
| 跨境交易付款 | `SCBOOTradeInfo` | **`2.0`** | `https://co2o.ezpay.com.tw/APIS/Trade` | `https://o2o.ezpay.com.tw/APIS/Trade` |
| 跨境交易結果異步通知 | `SCBOOTradeInfoNotify` | **`2.0`** | 商店後台設定之 Notify URL | 商店後台設定之 Notify URL |
| 交易狀態查詢 | `SCBGetTradeInfo` | **`2.0`** | `https://co2o.ezpay.com.tw/APIS/Query` | `https://o2o.ezpay.com.tw/APIS/Query` |
| 跨境交易退款 | `SCBRefundTradeInfo` | **`3.0`** ⚠️ | `https://co2o.ezpay.com.tw/APIS/Trade` | `https://o2o.ezpay.com.tw/APIS/Trade` |

> ⚠️ **版本號陷阱**：付款與查詢的 `Version` 皆為 **`2.0`**，唯獨退款 `SCBRefundTradeInfo` 的 `Version` 必須帶 **`3.0`**（帶 `2.0` 會觸發 `CTR05002 版本比對不符合`）！

---

## 二、電文與加解密標準

1. **請求格式（商戶 → ezPay）**：
   - `POST`，`Content-Type: application/x-www-form-urlencoded;charset=utf-8`
   - 外層參數：`APIID`、`Version`、`UID`（商店代號，如 `PG300000000066`）、`EncryptData`、`HashData`
2. **響應與異步通知格式（ezPay → 商戶）**：
   - `Content-Type: application/json;charset=utf-8`
   - 外層 JSON：`{"Status":"SUCCESS","APIID":"...","Version":"2.0","UID":"...","EncryptData":"...","HashData":"..."}`
   - 異步通知（`SCBOOTradeInfoNotify`）以 `POST` + **`application/json`** 傳送至商店後台設定之 Notify URL；商戶回應 **HTTP Status `200`** 即視為成功，非 HTTP 200 將重送**至多 3 次**後停止。
3. **加解密演算法**：
   - 內層參數先進行 **URL Encode** 組成 `&` 串接字串（官方強烈建議以 **`TimeStamp` 作為第一組參數**以提升 CBC 首塊隨機度）。
   - `EncryptData`：**AES-256-CBC**（HashKey 32 字元、HashIV 16 字元、**BlockSize = 32**、PKCS#7 Padding），輸出十六進位 Hex 字串（無需轉 Base64）。
   - `HashData`：`SHA256("HashKey=" + HashKey + "&" + EncryptData + "&HashIV=" + HashIV)` 轉**大寫** 64 碼十六進位字串。

---

## 三、跨境交易付款請求（`SCBOOTradeInfo`，`Version=2.0`）

### 1. `EncryptData` 內層參數

| 參數名稱 | 必填 | 型態 | 說明 |
|---|---|---|---|
| `TimeStamp` | V | String(50) | Unix 秒級時間戳（建議放第一欄） |
| `APIID` | V | String(20) | 固定 `SCBOOTradeInfo` |
| `Version` | V | String(5) | 固定 `2.0` |
| `UID` | V | String(15) | 商店代號（如 `PG300000000066`） |
| `MerchantOrderNo` | V | String(40) | 商店自訂單號（限英、數、`_`，不可重複） |
| `PaymentType` | V | String(10) | `ALIPAY`（支付寶）、`WECHATPAY`（微信錢包）、`REROUTE`（自動分流） |
| `BarCode` | V | String(32) | 消費者出示之境外支付機構一維/二維條碼內容 |
| `Currency` | V | String(3) | 固定 `TWD` |
| `OrderAmt` | V | Int(10) | 訂單原始金額（新台幣整數 > 0，**須 `>= AmtPayable`**，否則回 `CTI05014`） |
| `AmtPayable` | V | Int(10) | 應付金額（扣除門市折扣後商店實際欲收款金額，整數 > 0，`<= OrderAmt`） |
| `ItemDesc` | V | String(50) | 商品資訊（UTF-8） |
| `SeqNo` | | String(64) | 選填，實體商店自訂端末機交易序號 |
| `StoreNo` | | String(64) | 選填，實體商店自訂門市代號 |
| `POSNo` | | String(64) | 選填，實體商店自訂 POS 機代號 |
| `TestMode` | | String(2) | 選填，**僅測試環境生效**：<br>`0` = 模擬立即付款完成（回傳 `Status=SUCCESS`）<br>`1` = 模擬須等候消費者輸入密碼確認（回傳 `Status=UNKNOW`） |

### 2. 付款響應三態與 `UNKNOW` 輪詢狀態機（核心必實作！）

外層 JSON `Status` 可能回傳三種結果：

1. **`SUCCESS`**：立即扣款完成。解密 `EncryptData` 可取得 `Result`（`OrderStatus=2` 已付款、`TradeNo`、`CrossID`、`OrderAmt`、`AmtPayable`、`AmtPaid`、`CNYAmtPaid`、`USDAmtPaid`、`RequestTime`、`PaymentTime` 等）。
2. **`UNKNOW`**（⚠️ 注意官方拼字無尾端 `N`）：代表消費者端需輸入支付密碼確認（免密額度外或風控觸發）。
   - POS / 後端**必須持續以間隔「2 秒以上」發動 `SCBGetTradeInfo` 交易狀態查詢**；
   - 直至查詢結果 `OrderStatus` 變為 **`2`（已付款）**、**`5`（取消付款）** 或 **`6`（付款失敗）**，或收到 `SCBOOTradeInfoNotify` 異步通知為止；
   - 若因網路瞬斷等異常最終仍無法確認是否扣款成功，官方規範建議於連線恢復後發動退款，避免消費者重複扣款爭議。
3. **錯誤代碼**（`CTI01001` ~ `CTI06003`）：交易失敗。

---

## 四、交易狀態查詢（`SCBGetTradeInfo`，`Version=2.0`）

- **端點**：`POST /APIS/Query`
- **`EncryptData` 內層參數**：
  - 必填：`TimeStamp`、`APIID=SCBGetTradeInfo`、`Version=2.0`、`UID`
  - 二擇一必填（**不可同時帶入**，否則回 `CTQ05006`）：`MerchantOrderNo` (String 40) 或 `TradeNo` (String 20)
- **回傳 `Result` 欄位**：
  - `OrderStatus` (`Int(2)`)：`1`=待付款、`2`=已付款、`3`=部分退款、`4`=全額退款、`5`=取消付款、`6`=付款失敗
  - 金額與匯率明細：`Currency` (`TWD`)、`OrderAmt`、`AmtPayable`、`AmtPaid`、`FeeAmt`（平台手續費 TWD）、`CNYAmtPaid`、`USDAmtPaid`、`TotalRefundAmt`（已退金額）、`RefundLimit`（剩餘可退金額）
  - 識別與時間：`MerchantOrderNo`、`TradeNo`、`CrossID`、`PaymentType` (`ALIPAY` / `WECHATPAY`)、`SeqNo`、`StoreNo`、`POSNo`、`RequestTime`、`PaymentTime`（待確認時為 `"-"`）、`CloseDT`（實際撥款日，未撥付為 `"-"`）。

---

## 五、跨境交易退款（`SCBRefundTradeInfo`，`Version=3.0`）

- **端點**：`POST /APIS/Trade`
- **`EncryptData` 內層參數**：
  - 必填：`TimeStamp`、`APIID=SCBRefundTradeInfo`、**`Version=3.0`**、`UID`、`RefundType=1`、`Currency=TWD`、`RefundAmt`（`Int(10)`，整數金額）
  - 二擇一必填（**不可同時帶入**，否則回 `CTR05006`）：`MerchantOrderNo` (String 40) 或 `TradeNo` (String 20)
- **回傳 `Result` 欄位**：`OrderStatus` (`3`=部分退款、`4`=全額退款等)、`RefundType`、`MerchantOrderNo`、`TradeNo`、`Currency`、`RefundAmt`、`RefundLimit`、`RefundTime` (`yyyy-mm-dd hh:mm:ss`)。

### ⚠️ 跨境實體商店每日結帳與退款限制（與跨境網路退款不同！）

| 項目 | 跨境實體商店 O2O (`SCBRefundTradeInfo` v3.0) | 跨境網路交易 (`trade_refund` v2.1) |
|---|---|---|
| **每日結帳時間** | 每日 **`00:00` ~ `00:05`** 執行當日結帳 | 依平台撥款週期 |
| **暫停退款時段** | **每日 `23:55` ~ 隔日 `00:05`**（回 `CTR08002`） | 每週日 `23:50` ~ 週一 `00:05` |
| **在途金額限制** | **當日未結帳累計金額 < 欲退款金額時拒絕退款**（回 `CTR08003`） | 未撥款可退餘額 = 未撥款金額 - 手續費 |

---

## 六、Python 實作範例（含 `UNKNOW` 2 秒輪詢）

```python
import hashlib
import time
import urllib.parse
import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

O2O_BASE = "https://co2o.ezpay.com.tw"  # 正式環境改為 https://o2o.ezpay.com.tw
UID = "PG300000000066"
HASH_KEY = "你的32碼HashKey"
HASH_IV = "你的16碼HashIV"

def o2o_post(path: str, api_id: str, version: str, payload: dict) -> dict:
    # TimeStamp 放第一組參數
    ordered = {"TimeStamp": str(int(time.time())), "APIID": api_id, "Version": version, "UID": UID, **payload}
    encoded = urllib.parse.urlencode(ordered)
    cipher = AES.new(HASH_KEY.encode("utf-8"), AES.MODE_CBC, HASH_IV.encode("utf-8"))
    encrypt_data = cipher.encrypt(pad(encoded.encode("utf-8"), 32, style="pkcs7")).hex()
    hash_data = hashlib.sha256(
        f"HashKey={HASH_KEY}&{encrypt_data}&HashIV={HASH_IV}".encode("utf-8")
    ).hexdigest().upper()

    resp = requests.post(
        f"{O2O_BASE}{path}",
        data={"APIID": api_id, "Version": version, "UID": UID, "EncryptData": encrypt_data, "HashData": hash_data},
        timeout=20,
    )
    outer = resp.json()
    decrypted = None
    if outer.get("EncryptData"):
        expected = hashlib.sha256(
            f"HashKey={HASH_KEY}&{outer['EncryptData']}&HashIV={HASH_IV}".encode("utf-8")
        ).hexdigest().upper()
        if expected != outer.get("HashData"):
            raise ValueError("HashData 驗證失敗")
        dec = AES.new(HASH_KEY.encode("utf-8"), AES.MODE_CBC, HASH_IV.encode("utf-8"))
        raw = unpad(dec.decrypt(bytes.fromhex(outer["EncryptData"])), 32, style="pkcs7").decode("utf-8")
        decrypted = {k: v[0] for k, v in urllib.parse.parse_qs(raw, keep_blank_values=True).items()}
    return {"outer": outer, "inner": decrypted}

def pos_barcode_pay(order_no: str, barcode: str, order_amt: int, amt_payable: int, item_desc: str):
    res = o2o_post("/APIS/Trade", "SCBOOTradeInfo", "2.0", {
        "MerchantOrderNo": order_no,
        "PaymentType": "REROUTE",  # 或 ALIPAY / WECHATPAY
        "BarCode": barcode,
        "Currency": "TWD",
        "OrderAmt": order_amt,
        "AmtPayable": amt_payable,
        "ItemDesc": item_desc,
    })
    status = res["outer"].get("Status")
    if status == "SUCCESS":
        return res
    if status == "UNKNOW":
        # 每 2.5 秒輪詢一次（官方規範間隔須 >= 2 秒）
        for _ in range(24):
            time.sleep(2.5)
            q = o2o_post("/APIS/Query", "SCBGetTradeInfo", "2.0", {"MerchantOrderNo": order_no})
            order_status = (q["inner"] or {}).get("Result[OrderStatus]")
            if order_status in ("2", "5", "6"):
                return q
        raise TimeoutError("等候消費者確認逾時，請確認狀態或發動沖正退款")
    raise RuntimeError(f"跨境實體扣款失敗: {status}")
```

---

## 七、錯誤代碼速查表

### 1. 跨境交易付款（`CTI*`）
- `CTI01001`：資料不齊全（缺少必要參數）
- `CTI02001` / `CTI02002` / `CTI03001`：查無商店 / 資料解密失敗 / SHA256 檢查不符
- `CTI04001` / `CTI04002`：商店暫停或關閉 / **商店屬性不符**（必須申請為「跨境實體商店」）
- `CTI05001`~`CTI05009`：缺 TimeStamp / 版本不符 (`2.0`) / 商店代號不符 / 單號空白或格式錯誤 / 支付方式錯誤 / 條碼空白 / 幣別錯誤
- `CTI05010`~`CTI05015`：訂單金額或應付金額錯誤（僅支援整數）、**`CTI05014` 訂單金額不可低於應付金額**、商品資訊錯誤
- `CTI06001`~`CTI06003`：連線失敗 / 未有回傳結果 / 付款失敗

### 2. 交易狀態查詢（`CTQ*`）
- `CTQ01001`~`CTQ04001`：缺參數 / 查無商店 / 解密失敗 / SHA256 不符 / 商店屬性不符
- `CTQ05002`：版本比對不符（須為 `2.0`）
- `CTQ05005` / `CTQ05006`：未帶單號或序號 / **`TradeNo` 與 `MerchantOrderNo` 不可同時填寫（須擇一）**
- `CTQ06001`：查無符合交易紀錄

### 3. 跨境交易退款（`CTR*`）
- `CTR05002`：版本比對不符（⚠️ 退款須為 **`3.0`**）
- `CTR05005` / `CTR05006`：未帶單號或序號 / **兩者不可同時填寫（須擇一）**
- `CTR05007`~`CTR05009`：退款類型錯誤 (`1`) / 幣別錯誤 (`TWD`) / 退款金額格式錯誤（僅支援整數）
- `CTR06001` / `CTR07001` / `CTR07002`：查無交易 / 非已付款狀態 / 超過可退金額
- `CTR08001`：退款失敗
- **`CTR08002`：該時段無法退款**（每日 `23:55 ~ 00:05` 結帳暫停時段）
- **`CTR08003`：在途金額不足，無法退款**（當日未結帳累計金額小於欲退金額）
