# 加密演算法深度解析

> 基於官方文件交叉驗證：
> - `API_E_wallet_ezPay_1.0.0.pdf`（文件版本 `W1.0.2`，新版電子錢包 / TWQR）
> - `API_Cross_Trans_physical_ezPay_1.0.0.pdf`（文件版本 `ezPay_2.0.0`，跨境實體商店 O2O）
> - `API_E_wallet_ezPay_1.0.2.pdf` / `API_Cross_Trans_ezPay_1.0.1.pdf`（傳統 MPG / 跨境網路交易）
> - `EZP_INVI v1.2.2` / `BDV_1_0_0.pdf`（電子發票）
>
> ⚠️ **ezPay 全線 API 的 AES Block Size 皆為 `32 bytes`（非標準 16 bytes），Node.js 務必加上 `setAutoPadding(false)`！**

---

## 一、演算法核心規格

| 項目 | 一般 AES 標準 | ezPay 全線統一規格（官方確認） |
|------|------------|----------------|
| 演算法 | AES-256 | AES-256-CBC（舊 PHP 範例以 `MCRYPT_RIJNDAEL_128` 搭 32-byte key 實作） |
| 金鑰長度 | 32 / 16 bytes | `HashKey` = **32 字元**、`HashIV` = **16 字元** |
| Block size | 16 bytes | **`32 bytes`** ⚠️（PKCS#7 手動補齊至 32 的倍數；剛好整除時補 32 個 `0x20`） |
| 密文輸出 | 多為 Base64 | **小寫十六進位字串（Hex / `bin2hex`）**，無需轉 Base64 |
| 加密前明文 | JSON 或 Query | **URL-encoded Query String**（建議以 `TimeStamp` 作為第一組參數） |
| SHA256 格式 | 各家不同 | `SHA256("HashKey={HashKey}&{AES_hex}&HashIV={HashIV}")` → **轉大寫 64 碼 Hex** |

---

## 二、四大 API 家族外層參數與回傳解密格式對照（必讀！）

ezPay 雖然底層 AES-256-CBC + SHA256 完全相同，但不同世代的 API **外層欄位名稱**與**回傳密文解密後的資料格式**不同：

| API 家族 | 請求 Content-Type | 外層 POST 欄位 | 回傳外層格式 | **密文解密後格式** |
|---|---|---|---|---|
| **新版電子錢包 / TWQR**<br>（`W1.0.2`, `/API/Twqr/*`） | `x-www-form-urlencoded` | `APIID`, `Version`(`1.0`), `UID`, `EncryptData`, `HashData` | 同步：JSON<br>通知：`form-urlencoded` | **URL-encoded Query String**<br>（`Result%5BPtoken%5D=...`，需 URL Decode） |
| **跨境實體商店 O2O**<br>（`ezPay_2.0.0`, `o2o.ezpay.com.tw`） | `x-www-form-urlencoded` | `APIID`, `Version`(`2.0`/退款`3.0`), `UID`, `EncryptData`, `HashData` | 同步：JSON<br>通知：**`application/json`** | **URL-encoded Query String**<br>（`Result%5BOrderStatus%5D=...`，需 URL Decode） |
| **傳統 MPG / 跨境網路**<br>（`ezPay_1.0.2` / `1.0.1`） | `x-www-form-urlencoded` | `MerchantID`, `Version`, `TradeInfo`/`QueryInfo`/`RefundInfo`, `TradeSha`/`QuerySha`/`RefundSha` | 同步：JSON 或 HTML<br>通知：`form-urlencoded` | **JSON 字串**<br>（`{"Status":"SUCCESS","Result":{...}}`） |
| **電子發票**<br>（`EZP_INVI v1.2.2`） | `x-www-form-urlencoded` | `MerchantID_`, `PostData_`（⚠️ **有底線**；BDV 另含 `CheckValue`） | JSON | JSON（多數 API 外層直接回 JSON；BDV `Result` 需解密） |

---

## 三、多語言標準加解密實作

### Python 實作（推薦，`pycryptodome`）

```python
import hashlib
import urllib.parse
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

def aes_encrypt(plaintext: str, hash_key: str, hash_iv: str) -> str:
    """AES-256-CBC + PKCS7（block size = 32）+ 小寫 hex"""
    padded = pad(plaintext.encode('utf-8'), 32, style='pkcs7')
    cipher = AES.new(hash_key.encode('utf-8'), AES.MODE_CBC, hash_iv.encode('utf-8'))
    return cipher.encrypt(padded).hex()

def aes_decrypt(encrypted_hex: str, hash_key: str, hash_iv: str) -> str:
    """AES-256-CBC 解密並移除 32-byte PKCS7 padding"""
    decipher = AES.new(hash_key.encode('utf-8'), AES.MODE_CBC, hash_iv.encode('utf-8'))
    decrypted = decipher.decrypt(bytes.fromhex(encrypted_hex))
    return unpad(decrypted, 32, style='pkcs7').decode('utf-8')

def sha256_sign(aes_hex_str: str, hash_key: str, hash_iv: str) -> str:
    """SHA256(HashKey={key}&{aes_hex}&HashIV={iv}) → 大寫 64 碼 hex"""
    raw = f"HashKey={hash_key}&{aes_hex_str}&HashIV={hash_iv}"
    return hashlib.sha256(raw.encode('utf-8')).hexdigest().upper()

def build_urlencoded_payload(params: dict) -> str:
    """組裝 URL-encoded 明文（新版電子錢包 W1.0.2 / 跨境實體 O2O 標準）"""
    return urllib.parse.urlencode(params)
```

### Node.js 實作（推薦，內建 `crypto`）

> ⚠️ **必加 `setAutoPadding(false)`**：Node.js 預設會自動補 16-byte PKCS7 padding；若已手動補齊 32-byte padding 卻未關閉 `autoPadding`，密文尾端會多出 16 bytes 導致 ezPay 解密或驗章失敗！

```javascript
const crypto = require('crypto');

function aesEncrypt(plaintext, hashKey, hashIV) {
    const blockSize = 32;
    const buf = Buffer.from(plaintext, 'utf8');
    const padLen = blockSize - (buf.length % blockSize);
    const padded = Buffer.concat([buf, Buffer.alloc(padLen, padLen)]);

    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(hashKey, 'utf8'), Buffer.from(hashIV, 'utf8'));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');
}

function aesDecrypt(encryptedHex, hashKey, hashIV) {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(hashKey, 'utf8'), Buffer.from(hashIV, 'utf8'));
    decipher.setAutoPadding(false);
    const dec = Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]);
    const padLen = dec[dec.length - 1];
    if (padLen < 1 || padLen > 32) {
        throw new Error(`Invalid 32-byte PKCS7 padding length: ${padLen}`);
    }
    return dec.subarray(0, dec.length - padLen).toString('utf8');
}

function sha256Sign(aesHexStr, hashKey, hashIV) {
    const str = `HashKey=${hashKey}&${aesHexStr}&HashIV=${hashIV}`;
    return crypto.createHash('sha256').update(str, 'utf8').digest('hex').toUpperCase();
}
```

### PHP 實作（PHP 7.2+ `openssl_encrypt`，取代已廢棄之 `mcrypt`）

```php
function aes_encrypt(string $plaintext, string $hashKey, string $hashIV): string {
    $blockSize = 32;
    $pad = $blockSize - (strlen($plaintext) % $blockSize);
    $padded = $plaintext . str_repeat(chr($pad), $pad);

    $encrypted = openssl_encrypt(
        $padded,
        'AES-256-CBC',
        $hashKey,
        OPENSSL_RAW_DATA | OPENSSL_ZERO_PADDING,
        $hashIV
    );
    return bin2hex($encrypted);
}

function sha256_sign(string $aesHexStr, string $hashKey, string $hashIV): string {
    return strtoupper(hash('sha256', "HashKey={$hashKey}&{$aesHexStr}&HashIV={$hashIV}"));
}
```

---

## 四、官方標準測試向量（取自 `API_E_wallet_ezPay_1.0.0.pdf`［W1.0.2］附件二、三）

- **HashKey**：`Ffp0r8VUgQYr8gwI4h87sDgF7xoJqvT5`
- **HashIV**：`C5z8QsHpnJ6JH9bP`
- **加密前明文**（附件二）：
  ```text
  TimeStamp=1400137200&APIID=SGetTWQRRefund&Version=1.0&UID=300000000066&RscNo=12345678901234567890&MerchantRefundNo=12345678901234567890
  ```
- **預期 `EncryptData`（AES-256-CBC, BlockSize=32, Hex）**：
  ```text
  1eaab8a6e7614649770ba4888956af8ab3acc7e3775685c912bf5cb24eca1ee7fd310b29ce8b36f0e5f3ac55136c86b3345a51f86707de37b06119a45f3a3253c495177bfb324c5d1e2b0f814f8b17b1f2bf938c9f93df022b45343a125f3f2265c5127c483f974086672ab19450da1bd22bf790bf08aa37ce55d7b37a0460b53d795c5e048ed1458d36cb8d652ce6a8bcd6d532b01918903e6840860f1537c3
  ```
- **更多完整向量**（含 `SCreateTWQR` 建單請求與回傳解碼向量）：請執行 `node test-vectors/verify-node.js` 或 `python3 test-vectors/verify.py`。

---

## 五、地雷與官方手冊筆誤總整理

1. **Block size = 32**：不是 16；且 Node.js 必須設定 `cipher.setAutoPadding(false)`。
2. **輸出是小寫 Hex，SHA256 是大寫 Hex**：不要用 Base64。
3. **SHA256 前後綴固定為 `HashKey=` 與 `&HashIV=`**：
   - ⚠️ `API_E_wallet_ezPay_1.0.0.pdf`（W1.0.2）第 65 頁公式框誤印為 `Haskey={金鑰}&{加密後字串}&IV={IV 值}`，**請勿照該行拼字實作**；同頁下方範例與實際系統皆為 `HashKey={HashKey}&{EncryptData}&HashIV={HashIV}`。
4. **外層欄位是否有底線 `_`**：
   - 電子發票 API：`MerchantID_`、`PostData_`（**有底線**）
   - 新版電子錢包 TWQR / 跨境實體商店 O2O：`UID`、`EncryptData`、`HashData`（**無底線**！W1.0.2 附件一第 60 頁 Step 5 印成 `"EncryptData_"` 為文件筆誤）
5. **不需要 `ksort`**：加密前參數無須按字母排序，官方建議將 **`TimeStamp` 放在第一組參數**。
