# 正式環境唯讀探針與切換檢查

> 部署正式環境前，依序確認下列檢查點與唯讀查詢探針（Read-Only Probe），在不產生真實扣款的前提下驗證金鑰與連通性。

---

## 一、測試環境 → 正式環境網域切換表

| 產品線 | 測試環境網域 | 正式環境網域 |
|---|---|---|
| **新版電子錢包 / TWQR**（`/API/Twqr/*`） | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` |
| **傳統 MPG / 跨境網路**（`/MPG/*`, `/API/merchant_trade/*`） | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` |
| **跨境實體商店 O2O**（`/APIS/Trade`, `/APIS/Query`） | `https://co2o.ezpay.com.tw` | `https://o2o.ezpay.com.tw` |
| **電子發票**（`/Api/*`） | `https://cinv.ezpay.com.tw` | `https://inv.ezpay.com.tw` |

---

## 二、正式環境唯讀探針（不產生金流扣款）

上線切換 `UID` / `MerchantID`、`HashKey`（32 碼）、`HashIV`（16 碼）後，可呼叫「查詢不存在的測試單號」來驗證**金鑰配對與簽章邏輯 100% 正確**：

### 探針 A：新版電子錢包 / TWQR（`SGetTWQR`）
呼叫 `POST https://payment.ezpay.com.tw/API/Twqr/SGetTWQR`（查詢一筆不存在的 `MerchantOrderNo=PROBE_CHECK_001`）：
- ✅ **金鑰與加密正確**：回傳 `SGTR0201`（訂單查詢失敗 / 查無訂單），代表已通過 `SGTR0008`（UID 檢核）、`SGTR0009`（HashData 簽章檢核）與 AES 解密！
- ❌ **設定有誤**：回傳 `SGTR0008`（UID 錯誤）、`SGTR0009`（HashData 錯誤）、`SGTR0010`（商店未啟用）或 `SGTR0120`（商店未啟用 TWQR）。

### 探針 B：跨境實體商店 O2O（`SCBGetTradeInfo`）
呼叫 `POST https://o2o.ezpay.com.tw/APIS/Query`（`APIID=SCBGetTradeInfo`, `Version=2.0`, `MerchantOrderNo=PROBE_CHECK_001`）：
- ✅ **金鑰與加密正確**：回傳 `CTQ06001`（查無符合交易紀錄）。
- ❌ **設定有誤**：回傳 `CTQ02001`（查無商店）、`CTQ02002`（解密失敗）、`CTQ03001`（SHA256 不符）或 `CTQ04001`（商店屬性不符）。

### 探針 C：傳統 MPG / 跨境網路（`query_trade_info`）
呼叫 `POST https://payment.ezpay.com.tw/API/merchant_trade/query_trade_info`（`Version=1.0`, `MerchantOrderNo=PROBE_CHECK_001`）：
- ✅ **金鑰與加密正確**：回傳 `MTQ01005`（查無訂單資料）。
- ❌ **設定有誤**：回傳 `MTQ01002`（查無商店）或 `MTQ01003`（查詢驗證不通過）。

---

## 三、NotifyURL 可達性探針

確認正式站 Webhook 端點使用公開有效之 TLS 1.2+ HTTPS 憑證：

```bash
# 確認外部網路可 POST 連通（驗章失敗回 400 FAIL 代表路由已通且有驗章保護）
curl -i -X POST https://your-domain.com/webhooks/twqr \
  -d "Status=SUCCESS&APIID=SPayTWQRNotify&Version=1.0&UID=test&EncryptData=00&HashData=00"
```

---

## 四、正式環境部署前檢核表

- [ ] `UID` / `MerchantID`、`HashKey`、`HashIV` 已更換為正式站後台金鑰，且透過環境變數注入（未寫入 Git）
- [ ] 網域已完全移除 `c` 前綴（`cpayment` → `payment`、`co2o` → `o2o`、`cinv` → `inv`）
- [ ] O2O 測試參數 `TestMode` 已自正式環境程式碼移除
- [ ] 後台【管理商店/商店資料設定】已確認各支付工具（信用卡、TWQR、支付寶、微信支付）審核通過並處於「啟用」狀態
- [ ] 跨境實體 O2O 退款服務已妥善處理每日 **`23:55 ~ 00:05`** 結帳暫停時段（`CTR08002`）與在途金額不足（`CTR08003`）例外
- [ ] 跨境網路退款服務已妥善處理每週日 **`23:50 ~ 週一 00:05`** 清算暫停時段
