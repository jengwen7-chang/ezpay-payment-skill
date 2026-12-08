# Test Vectors（官方標準測試向量）

本目錄存放 ezPay 串接的跨語言加解密驗證向量，所有標準答案皆直接萃取自 `references/` 官方 PDF：

- **AES-256-CBC** + **PKCS#7（BlockSize = 32 bytes）** + **小寫 Hex**（Node.js 必須 `setAutoPadding(false)`）
- **SHA256**（`HashData` / `TradeSha` / `CheckValue`）：`SHA256("HashKey={key}&{AES_hex}&HashIV={iv}")` 轉**大寫 64 碼 Hex**

## 檔案說明

| 檔案 | 內容 |
|------|------|
| `aes-encryption.json` | 金流全系列官方標準向量：新版電子錢包 / TWQR（`W1.0.2` 建單請求、回傳 32-byte 滿塊 padding、附件二）、跨境網路（`1.0.1`）、傳統 MPG（`1.0.2`）、跨境實體 O2O（`2.0.0`） |
| `invoice-barcode.json` | 發票 `checkBarCode` 測試請求樣本 |
| `invoice-vectors.json` | 電子發票全 API 加解密與 `CheckCode` / `CheckValue` 向量 |
| `verify-node.js` | Node.js 自動驗算腳本（驗證 AES Hex、SHA256 與解密還原） |
| `verify.py` | Python 自動驗算腳本（驗證 AES Hex、SHA256 與解密還原） |

## 執行驗證

```bash
# Node.js（內建 crypto，零相依）
node test-vectors/verify-node.js

# Python（需 pycryptodome）
python3 test-vectors/verify.py
```
