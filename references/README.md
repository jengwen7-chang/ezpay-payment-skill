# references/

本目錄保存 ezPay 簡單付官方 PDF 與規格來源檔，作為本 Skill 的唯一事實依據。

## 已納入文件

| 檔案名稱 | 官方手冊標題 | 程式版本 | 文件版本 | 更新日期 | 涵蓋範圍 |
|----------|--------------|----------|----------|----------|----------|
| `API_E_wallet_ezPay_1.0.0.pdf` | ezPay 簡單付電子支付平台 技術串接手冊（標準版） | `1.0.0`（API 帶 `1.0`） | `W1.0.2` | 2026/04/20 | **新版電子錢包 / TWQR 整合支付**（`/API/Twqr/*` 共 7 支 API：`EPACC`、`ACCLINK`、`CREDIT`、`TWQR`） |
| `API_Cross_Trans_physical_ezPay_1.0.0.pdf` | ezPay 簡單付電子支付平台 跨境實體商店串接手冊（標準版） | 付款/查詢/通知 `2.0`、退款 `3.0` | `ezPay_2.0.0` | 2019/11/05 | **跨境實體商店 O2O 條碼收款**（`o2o.ezpay.com.tw/APIS/*`：`ALIPAY`、`WECHATPAY`、`REROUTE`） |
| `API_Cross_Trans_ezPay_1.0.1...pdf` | 跨境網路交易 串接手冊 | `1.0` | `ezPay_1.0.1` | 2025/05/14 | 跨境網路交易 MPG（`ALIPAY`、`WECHAT`） |
| `API_Cross_Trans_refund_ezPay_1.0.3...pdf` | 跨境交易退款 串接手冊 | `2.1` | `ezPay_1.0.3` | 2025/05/14 | 跨境網路交易退款（`/API/merchant_trade/trade_refund`） |
| `API_Cross_Trans_search_ezPay_1.0.1...pdf` | 跨境交易單筆查詢 串接手冊 | `1.0` | `ezPay_1.0.1` | 2025/05/14 | 跨境網路交易單筆查詢（`/API/merchant_trade/query_trade_info`） |
| `API_E_wallet_ezPay_1.0.2...pdf` | ezPay 簡單付電子支付平台 技術串接手冊（舊版 MPG） | `1.0` | `ezPay_1.0.2` | 2017/09/11 | 傳統 MPG 幕前表單交易（`/MPG/mpg_gateway`：`P2GEACC`、`ACCLINK`、`CREDIT`、`WEBATM`、`VACC`、`CVS`） |
| `API_Trans_ezPay_1.0.0...pdf` | 交易狀態查詢 技術串接手冊 | `1.0` | `ezPay_1.0.0` | 2017/03/23 | 傳統 MPG 交易狀態查詢（`/API/merchant_trade/query_trade_info`） |
| `BDV_1_0_0.pdf` / `EZP_INVI v1.2.2` | 電子發票加值服務平台串接手冊 | `1.0` ~ `1.5` | `v1.2.2` | — | 電子發票開立、作廢、折讓、查詢、字軌與載具驗證 |

> **檔名說明**：ezPay 官網下載連結檔名仍維持 `API_E_wallet_ezPay_1.0.0.pdf` 與 `API_Cross_Trans_physical_ezPay_1.0.0.pdf`，但手冊內頁實際文件版本已分別演進至 **`W1.0.2`**（2026/04/20）與 **`ezPay_2.0.0`**（2019/11/05）。

## 使用原則

- 加密規格、外層參數名（`EncryptData`/`HashData` vs `TradeInfo`/`TradeSha` vs `PostData_`）、版本號與回傳格式，一律以此目錄文件為準
- 不依第三方 SDK 猜測，不依部落格文章推導
- 若 Skill 文件與官方 PDF 衝突，以官方 PDF（含已驗證之測試向量）重新校正 Skill
