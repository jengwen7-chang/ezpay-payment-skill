# ezPay 簡單付 — AI API 整合技能

> Version: v1.3
> **專注於 ezPay 簡單付的 AI Skill** — 本 repo 為 ezPay 獨立串接知識庫，涵蓋電子錢包/TWQR、跨境實體 O2O、MPG/跨境網路金流與電子發票全系列 API。

## 目錄

- [這是什麼？](#這是什麼)
- [前置需求](#前置需求)
- [快速開始](#快速開始)
- [涵蓋服務](#涵蓋服務)
- [特色](#特色)
- [指南索引](#指南索引)
- [目錄結構](#目錄結構)
- [AI 查詢處理流程](#ai-查詢處理流程)
- [測試環境](#測試環境)
- [常見問題](#常見問題)
- [安全政策](#安全政策)
- [驗證與來源](#驗證與來源)

---

## 這是什麼？

ezPay API Skill 是一個 **AI 知識套件**——安裝到 AI 程式開發助手（Claude Code、Cursor、VS Code Copilot、GitHub Copilot CLI、Codex CLI、Gemini CLI 等），AI 就能根據你的需求，直接生成 ezPay 簡單付 API 串接程式碼、診斷加密錯誤、引導完整串接流程。

不需要自己翻文件，用自然語言描述需求即可。

### AI Skill 是什麼？

AI Skill 是一組 Markdown 文件（入口為 `SKILL.md`），包含決策樹、整合指南、官方測試向量和官方 API PDF 規格庫。AI 偵測到 ezPay / 簡單付 / TWQR 相關關鍵字時會自動啟動。

### 💼 給管理決策者

| 常見疑問 | 說明 |
|---------|------|
| **為什麼不直接看官方文件？** | 傳統做法：工程師逐頁翻 60+ 頁 API PDF → 踩到文件筆誤 → 除錯來回。安裝本 Skill 後：用中文描述需求 → AI 直接產出經官方向量驗證的可用程式碼，大幅縮短串接週期 |
| **安全嗎？** | 本 Skill 以 **Markdown 知識檔**為核心，不收集任何資料。密鑰由開發者自行透過環境變數管理，從不寫入 Skill 檔案 |
| **這個 Skill 能做什麼？** | 需求路由（TWQR / O2O 實體門市 / MPG / 電子發票）、程式碼生成（Express / FastAPI / 其他框架）、即時除錯（AES-256-CBC 32-byte padding / SHA256 / 錯誤碼）、Webhook 冪等設計、上線檢查 |

---

## 前置需求

使用本 Skill 需要以下任一 AI 程式開發助手：

| 平台 | 需求 | 安裝方式 |
|------|------|---------|
| **Claude Code** | Claude 訂閱或 API 帳號 | [安裝文件](https://code.claude.com/docs/en/overview) |
| **Cursor** | Cursor 安裝完成 | [下載頁面](https://cursor.com/download) |
| **VS Code Copilot Chat** | VS Code + GitHub Copilot 訂閱 | [SETUP.md](./SETUP.md) |
| **GitHub Copilot CLI** | GitHub Copilot 訂閱 | [安裝文件](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli) |
| **OpenAI Codex CLI** | OpenAI 帳號；`npm install -g @openai/codex` | [SETUP.md](./SETUP.md) |
| **Google Gemini CLI** | Google 帳號；`npm install -g @google/gemini-cli` | [SETUP.md](./SETUP.md) |
| **ChatGPT GPTs** | 可建立 GPTs 的 ChatGPT 方案 | [GPT Builder](https://chatgpt.com/gpts/editor) |

---

## 快速開始

### 三步驟

```mermaid
flowchart LR
    A["📦 1. 安裝<br/>git clone 到 skill 目錄"] --> B["💬 2. 提問<br/>用自然語言描述需求"] --> C["✅ 3. 完成！<br/>AI 產出可用程式碼<br/>+ 串接指引"]
```

① `git clone` 安裝 Skill → ② 用自然語言描述需求（例：「我要串接 ezPay TWQR 電子錢包收款」或「門市 POS 掃碼收支付寶/微信」）→ ③ AI 直接產出可用程式碼 + 串接指引

### 安裝

**Claude Code**
```bash
# 個人全域安裝（推薦，所有專案共享）
git clone https://github.com/jengwen7-chang/ezpay-payment-skill.git ~/.claude/skills/ezpay-payment-skill

# 或專案層級安裝
git clone https://github.com/jengwen7-chang/ezpay-payment-skill.git .claude/skills/ezpay-payment-skill
```

**Cursor**

Clone 後，在專案根目錄建立或編輯 `AGENTS.md`，加入：

```markdown
## ezPay Payment Skill
讀取 `.ezpay-skill/SKILL.md` 作為 ezPay 整合知識庫入口。
完整指南位於 `.ezpay-skill/guides/`。
```

**GitHub Copilot CLI**

Clone 之後，將 `.github/copilot-instructions.md` 的內容貼到目標專案的 `.github/copilot-instructions.md` 中。

**ChatGPT GPTs**

1. 開啟 [GPT Builder](https://chatgpt.com/gpts/editor)，建立新的 GPT
2. 在 Configure → **Knowledge**，上傳 `SKILL_OPENAI.md` 與核心 `guides/`
3. 在 **Instructions**，貼上 `SKILL_OPENAI.md` 的內容

**OpenAI Codex CLI / Google Gemini CLI**

讀取 `SETUP.md` 中的對應段落。

### 驗證安裝

安裝完成後，在 AI 助手中詢問：

> 「ezPay 新版 TWQR 電子錢包與跨境實體商店測試環境的 URL 分別是什麼？」

若 AI 正確回應 `https://cpayment.ezpay.com.tw/API/Twqr/*` 與 `https://co2o.ezpay.com.tw/APIS/*`，表示 Skill 已載入。

---

## 涵蓋服務

| 服務產品線 | 支援內容 | 對應指南 |
|------|------|---------|
| **新版電子錢包 / TWQR 整合支付**（`W1.0.2`） | `EPACC` 電子帳戶、`ACCLINK` 約定連結帳戶、`CREDIT` 信用卡、**`TWQR` 跨機構整合支付**（台灣 Pay、街口、全支付、悠遊付、一卡通等 11 家錢包），含建單、修改/取消、通知、退款、查詢共 7 支 API | `guides/08`, `00`, `03`, `04` |
| **跨境實體商店 O2O**（`ezPay_2.0.0`） | 實體門市 POS 被掃條碼（`ALIPAY`、`WECHATPAY`、`REROUTE` 自動分流）、`UNKNOW` 2 秒輪詢、JSON 異步通知、狀態查詢、v3.0 退款 | `guides/09`, `05`, `10` |
| **傳統 MPG / 跨境網路交易** | 信用卡一次付清/分期/紅利、`VACC`、`WEBATM`、`CVS`、線上跨境 `ALIPAY` / `WECHAT` | `guides/00`, `03`, `04`, `06` |
| **交易查詢與退款安全** | TWQR 查詢/退款（v1.0）、O2O 查詢（v2.0）/退款（v3.0）、MPG 查詢（v1.0）/跨境網路退款（v2.1） | `guides/08`, `09`, `10` |
| **Webhook 冪等防護** | `SPayTWQRNotify`、`SCBOOTradeInfoNotify`（JSON）、MPG `NotifyURL` 驗章與防重送鎖定 | `guides/05` |
| **電子發票加值服務** | B2C / B2B 開立、觸發、作廢、折讓、查詢、字軌管理、`checkBarCode` / `checkLoveCode` | `guides/02` ~ `02d` |

---

## 特色

- 以 **ezPay 最新官方 PDF 文件**（含 2026/04 更新之 `W1.0.2` 電子錢包/TWQR 與 `ezPay_2.0.0` 跨境實體商店手冊）為唯一事實來源
- 內建 **官方標準測試向量自動驗算**（`node test-vectors/verify-node.js` / `python3 test-vectors/verify.py`）
- 清楚標註官方手冊易踩坑筆誤（如 W1.0.2 附件誤印 `EncryptData_`、`Haskey`、`RscNo`，以及 Node.js `setAutoPadding(false)` 陷阱）
- 完整區分四大 API 家族的外層參數（`EncryptData`/`HashData` vs `TradeInfo`/`TradeSha` vs `PostData_`）與回傳解密格式（Query String vs JSON）
- 支援 Express.js、FastAPI 完整參考實作與資料庫冪等鎖定

---

## 指南索引

| # | 檔案 | 主題 |
|---|------|------|
| 00 | `guides/00-onboarding.md` | 四大產品線快速開始 |
| 01 | `guides/01-encryption-deepdive.md` | 加密深度解析（AES-256-CBC BlockSize=32 + SHA256 + 封包對照） |
| 02 | `guides/02-invoice-api.md` | 電子發票開立 API（B2C / B2B） |
| 02a | `guides/02a-void-invoice-api.md` | 作廢發票 API |
| 02b | `guides/02b-allowance-api.md` | 折讓（開立 / 觸發 / 作廢）API |
| 02c | `guides/02c-invoice-search-api.md` | 查詢發票與字軌管理 API |
| 02d | `guides/02d-barcode-lovecode-api.md` | 手機條碼 / 捐贈碼驗證 API |
| 03 | `guides/03-express-reference.md` | Express.js 完整參考實作（TWQR / O2O / MPG） |
| 04 | `guides/04-fastapi-reference.md` | FastAPI 完整參考實作（TWQR / O2O / MPG） |
| 05 | `guides/05-webhook-idempotency.md` | 三種 Webhook 格式與冪等性設計 |
| 06 | `guides/06-test-dashboard.md` | 測試環境驗證與錯誤碼排查 |
| 07 | `guides/07-prod-readonly.md` | 正式環境唯讀探針與切換清單 |
| **08** | **`guides/08-ewallet-twqr-api.md`** | **新版電子錢包與 TWQR 整合支付完整指南（W1.0.2）** |
| **09** | **`guides/09-cross-border-physical-api.md`** | **跨境實體商店 O2O 條碼收款完整指南（ezPay_2.0.0）** |
| 10 | `guides/10-refund-safety.md` | 三套退款 API 對照與退款安全機制 |

---

## 目錄結構

```text
ezpay-payment-skill/
├── SKILL.md                    # AI 主入口（決策樹 + 全端點速查表）
├── SKILL_OPENAI.md             # ChatGPT GPTs Instructions 設定檔
├── SETUP.md                    # 各平台安裝指南
├── README.md                   # 本文件
├── commands/                   # 快速指令模板
│   ├── ezpay-pay.md
│   ├── ezpay-invoice.md
│   ├── ezpay-debug.md
│   └── ezpay-go-live.md
├── guides/                     # 整合指南（00 ~ 10）
├── references/                 # 官方 PDF 規格書
│   ├── API_E_wallet_ezPay_1.0.0.pdf               # 新版電子錢包 / TWQR (W1.0.2)
│   ├── API_Cross_Trans_physical_ezPay_1.0.0.pdf   # 跨境實體商店 O2O (ezPay_2.0.0)
│   ├── API_Cross_Trans_ezPay_1.0.1...pdf          # 跨境網路交易
│   ├── API_Cross_Trans_refund_ezPay_1.0.3...pdf   # 跨境網路退款
│   ├── API_Cross_Trans_search_ezPay_1.0.1...pdf   # 跨境網路查詢
│   ├── API_E_wallet_ezPay_1.0.2...pdf             # 舊版 MPG 一般交易
│   ├── API_Trans_ezPay_1.0.0...pdf                # 傳統交易查詢
│   └── README.md
├── test-vectors/               # 官方標準 AES / SHA256 測試向量與驗算腳本
│   ├── aes-encryption.json
│   ├── invoice-barcode.json
│   ├── invoice-vectors.json
│   ├── verify-node.js
│   └── verify.py
├── scripts/                    # Repo 結構與版本驗證腳本
└── .github/
    ├── copilot-instructions.md
    └── workflows/ci.yaml
```

---

## AI 查詢處理流程

```text
開發者提問 → SKILL.md 決策樹分析需求
  ├── 判斷產品線（新版 TWQR 電子錢包 / 跨境實體 O2O / 傳統 MPG / 電子發票）
  ├── 確認外層欄位與回傳解密格式（Query String vs JSON）
  └── 路由到對應的 guides/XX

guides/XX  →  了解「怎麼做」與防踩坑規則
references/ → 取得「官方 PDF 精確欄位與錯誤碼」
```

---

## 測試環境

| 產品線 | 測試環境網域 | 正式環境網域 | API 版本 |
|------|------|------|------|
| 新版電子錢包 / TWQR | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` | `1.0`（文件 `W1.0.2`） |
| 跨境實體商店 O2O | `https://co2o.ezpay.com.tw` | `https://o2o.ezpay.com.tw` | 付款/查詢 `2.0`、退款 **`3.0`** |
| 傳統 MPG / 跨境網路 | `https://cpayment.ezpay.com.tw` | `https://payment.ezpay.com.tw` | MPG/查詢 `1.0`、跨境退款 `2.1` |
| 電子發票 | `https://cinv.ezpay.com.tw` | `https://inv.ezpay.com.tw` | `1.0` ~ `1.5` |

正式環境請至 ezPay 後台取得真實金鑰，切勿將測試範例金鑰用於正式環境。

---

## 常見問題

**Q：加密要用哪個模式？**
A：全線統一 **AES-256-CBC + 小寫 hex 輸出**，block size = **32 bytes**（Node.js 必加 `setAutoPadding(false)`），SHA256 格式為 `HashKey={key}&{AES_hex}&HashIV={iv}` 轉大寫。詳見 `guides/01-encryption-deepdive.md`。

**Q：新版電子錢包（`API_E_wallet_ezPay_1.0.0.pdf`［W1.0.2］）跟舊版 MPG 差在哪？**
A：新版改走 `/API/Twqr/*` 共 7 支 API，整合 **TWQR 11 家跨機構電子錢包**，電子帳戶代碼改為 `EPACC`（舊版為 `P2GEACC`），外層欄位為 `APIID`/`Version`/`UID`/`EncryptData`/`HashData`，且 `EncryptData` 解密後為 URL-encoded Query String（舊版 MPG `TradeInfo` 解密後為 JSON）。詳見 `guides/08-ewallet-twqr-api.md`。

**Q：跨境實體商店（POS 掃碼）收到 `Status=UNKNOW` 怎麼辦？**
A：代表消費者需於手機輸入密碼確認，請以 **2 秒以上間隔** 輪詢 `SCBGetTradeInfo`（`/APIS/Query`），直到 `OrderStatus` 變為 `2`（已付款）、`5`（取消）或 `6`（失敗），或收到 JSON 異步通知。詳見 `guides/09-cross-border-physical-api.md`。

**Q：Webhook 收不到或格式解析失敗怎麼辦？**
A：確認 `NotifyURL` 為公開 HTTPS，並注意：新版 TWQR 與 MPG 的 Webhook 為 `application/x-www-form-urlencoded`，而**跨境實體商店 O2O 的 Webhook 為 `application/json`**。詳見 `guides/05-webhook-idempotency.md`。

---

## 安全政策

- 密鑰（`HashKey` / `HashIV`）**絕不**寫入 Skill 文件或應用程式 Git 版控
- Webhook 必須先驗章並具備資料庫鎖定冪等性（同一筆訂單可能重送多次）
- 正式環境 `NotifyURL` 必須是公開 HTTPS，不可為 `localhost` 或內網 IP
- 退款屬不可逆高風險操作，必須限制後台管理員權限並寫入稽核 Log

---

## 驗證與來源

本 Skill 基於 ezPay 簡單付官方 API 技術文件開發：

- `API_E_wallet_ezPay_1.0.0.pdf`（文件版本 `W1.0.2`，2026/04/20）— 新版電子錢包與 TWQR 整合支付
- `API_Cross_Trans_physical_ezPay_1.0.0.pdf`（文件版本 `ezPay_2.0.0`）— 跨境實體商店 O2O 串接手冊
- `API_Cross_Trans_ezPay_1.0.1.pdf` — 跨境網路交易（`ALIPAY` / `WECHAT`）
- `API_Cross_Trans_refund_ezPay_1.0.3.pdf` — 跨境網路交易退款 API
- `API_Cross_Trans_search_ezPay_1.0.1.pdf` — 跨境網路交易單筆查詢
- `API_E_wallet_ezPay_1.0.2.pdf` — 舊版 MPG 一般交易
- `API_Trans_ezPay_1.0.0.pdf` — 傳統交易狀態查詢
- `BDV_1_0_0.pdf` / `EZP_INVI v1.2.2` — 電子發票加值服務與條碼驗證
