# commands/

本目錄提供給 Claude Code / OpenClaw / Cursor / 其他 AI coding assistant 的快速入口提示。

## 可用入口

- `ezpay-pay.md` — 金流全系列（新版電子錢包 TWQR / 跨境實體 O2O / 傳統 MPG / 查詢 / 退款）
- `ezpay-invoice.md` — 電子發票（開立 / 作廢 / 折讓 / 查詢 / 載具驗證）
- `ezpay-debug.md` — 加密 / 簽章 / 外層封包 / 錯誤碼排查
- `ezpay-go-live.md` — 正式環境切換與唯讀探針檢查清單

## 使用原則

- 入口只是路由提示模板，不是 API 規格本體
- 實際欄位、版本、加密規則一律以 `references/` 官方 PDF 與 `guides/` 為準
- 若入口內容與官方 PDF 衝突，必須以官方 PDF 修正 Skill
