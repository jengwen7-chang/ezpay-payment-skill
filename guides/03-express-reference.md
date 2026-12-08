# Express.js 完整參考實作（TWQR 電子錢包 / O2O 實體跨境 / 傳統 MPG）

## 模組相依

```bash
npm install express axios dotenv
```

## ezpay.js（通用加解密與三套金流封裝模組）

> ⚠️ Node.js 實作 ezPay 32-byte PKCS#7 padding 時，**必須**呼叫 `cipher.setAutoPadding(false)` 與 `decipher.setAutoPadding(false)`，否則密文長度會多出 16 bytes 導致驗章或解密失敗。

```javascript
const crypto = require('crypto');

const UID = process.env.EZPAY_MERCHANT_ID; // 例如 PG300000725648
const HASH_KEY = process.env.EZPAY_HASH_KEY; // 32 字元
const HASH_IV = process.env.EZPAY_HASH_IV;   // 16 字元
const IS_PROD = process.env.EZPAY_PRODUCTION === 'true';

const PAYMENT_URL = IS_PROD ? 'https://payment.ezpay.com.tw' : 'https://cpayment.ezpay.com.tw';
const O2O_URL = IS_PROD ? 'https://o2o.ezpay.com.tw' : 'https://co2o.ezpay.com.tw';

function aesEncrypt(plaintext, key = HASH_KEY, iv = HASH_IV) {
    const blockSize = 32;
    const buf = Buffer.from(plaintext, 'utf8');
    const padLen = blockSize - (buf.length % blockSize);
    const padded = Buffer.concat([buf, Buffer.alloc(padLen, padLen)]);

    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(key, 'utf8'), Buffer.from(iv, 'utf8'));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');
}

function aesDecrypt(encryptedHex, key = HASH_KEY, iv = HASH_IV) {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'utf8'), Buffer.from(iv, 'utf8'));
    decipher.setAutoPadding(false);
    const dec = Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]);
    const padLen = dec[dec.length - 1];
    if (padLen < 1 || padLen > 32) throw new Error(`Invalid padding: ${padLen}`);
    return dec.subarray(0, dec.length - padLen).toString('utf8');
}

function sha256Sign(aesHexStr, key = HASH_KEY, iv = HASH_IV) {
    return crypto
        .createHash('sha256')
        .update(`HashKey=${key}&${aesHexStr}&HashIV=${iv}`, 'utf8')
        .digest('hex')
        .toUpperCase();
}

function verifySha256(aesHexStr, receivedHash, key = HASH_KEY, iv = HASH_IV) {
    const expected = Buffer.from(sha256Sign(aesHexStr, key, iv), 'utf8');
    const actual = Buffer.from(String(receivedHash || '').toUpperCase(), 'utf8');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/**
 * 新版電子錢包 / TWQR (W1.0.2) 與跨境實體商店 O2O (ezPay_2.0.0) 共用封包格式：
 * 外層 POST: APIID, Version, UID, EncryptData, HashData
 * 回傳 EncryptData 解密後為 URL-encoded query string
 */
function buildApiEnvelope(apiId, version, innerParams, uid = UID) {
    const ordered = {
        TimeStamp: Math.floor(Date.now() / 1000).toString(),
        APIID: apiId,
        Version: version,
        UID: uid,
        ...innerParams,
    };
    const encoded = new URLSearchParams(ordered).toString();
    const EncryptData = aesEncrypt(encoded);
    const HashData = sha256Sign(EncryptData);
    return { APIID: apiId, Version: version, UID: uid, EncryptData, HashData };
}

function decryptUrlEncodedEnvelope(encryptDataHex, hashData) {
    if (!verifySha256(encryptDataHex, hashData)) {
        throw new Error('HashData SHA256 驗證失敗');
    }
    const queryStr = aesDecrypt(encryptDataHex);
    return Object.fromEntries(new URLSearchParams(queryStr));
}

/**
 * 傳統 MPG (ezPay_1.0.2 / 跨境網路 1.0.1) 封包格式：
 * 外層 POST: MerchantID, Version, TradeInfo, TradeSha
 * 回傳 TradeInfo 解密後為 JSON
 */
function createMpgOrder(params) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const trade = {
        MerchantID: UID,
        TimeStamp: timestamp,
        Version: '1.0',
        MerchantOrderNo: params.MerchantOrderNo,
        Amt: String(params.Amt),
        ItemDesc: params.ItemDesc,
        ReturnURL: params.ReturnURL || '',
        ClientBackURL: params.ClientBackURL || '',
        NotifyURL: params.NotifyURL || '',
        ...params.extra,
    };
    const paramStr = new URLSearchParams(trade).toString();
    const TradeInfo = aesEncrypt(paramStr);
    const TradeSha = sha256Sign(TradeInfo);
    return { trade, TradeInfo, TradeSha };
}

module.exports = {
    UID,
    PAYMENT_URL,
    O2O_URL,
    aesEncrypt,
    aesDecrypt,
    sha256Sign,
    verifySha256,
    buildApiEnvelope,
    decryptUrlEncodedEnvelope,
    createMpgOrder,
};
```

---

## app.js（路由範例）

```javascript
const express = require('express');
const axios = require('axios');
const ezpay = require('./ezpay');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const BASE_URL = process.env.BASE_URL || 'https://your-domain.com';

// =========================================================
// 1. 新版電子錢包 / TWQR 訂單建立 (SCreateTWQR, Version=1.0)
// =========================================================
app.post('/twqr/orders', async (req, res, next) => {
    try {
        const { order_no, amt, item_desc } = req.body;
        const formPayload = ezpay.buildApiEnvelope('SCreateTWQR', '1.0', {
            Mode: '1',
            Template: 'STANDARD01',
            LangType: '1',
            MerchantOrderNo: order_no,
            NotifyURL: `${BASE_URL}/webhooks/twqr`,
            ReturnURL: `${BASE_URL}/return/twqr`,
            ClientBackURL: `${BASE_URL}/`,
            Currency: 'TWD',
            OrderAmt: String(amt),
            ItemDesc: item_desc,
        });

        const resp = await axios.post(
            `${ezpay.PAYMENT_URL}/API/Twqr/SCreateTWQR`,
            new URLSearchParams(formPayload),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );
        const outer = typeof resp.data === 'string' ? JSON.parse(resp.data) : resp.data;
        if (outer.Status !== 'SUCCESS') {
            return res.status(400).json(outer);
        }
        const inner = ezpay.decryptUrlEncodedEnvelope(outer.EncryptData, outer.HashData);
        // inner['Result[PaymentPageURL]'] -> 導向付款頁
        // inner['Result[TWQRCode]'] -> 產生 TWQR QRCode
        // inner['Result[Ptoken]'] -> 務必寫入 DB 供修改/取消訂單使用
        res.json({ status: 'SUCCESS', data: inner });
    } catch (err) {
        next(err);
    }
});

// 新版電子錢包 / TWQR 背景異步通知 (SPayTWQRNotify, form-urlencoded)
app.post('/webhooks/twqr', (req, res) => {
    const { EncryptData, HashData } = req.body;
    try {
        const parsed = ezpay.decryptUrlEncodedEnvelope(EncryptData, HashData);
        res.status(200).send('SUCCESS');
        process.nextTick(async () => {
            // 實務請搭配 DB SELECT ... FOR UPDATE 冪等更新 (見 guides/05-webhook-idempotency.md)
            if (parsed.Status === 'SUCCESS' && parsed['Result[OrderStatus]'] === '2') {
                console.log('[TWQR PAID]', parsed['Result[MerchantOrderNo]'], parsed['Result[TradeNo]']);
            }
        });
    } catch (err) {
        res.status(400).send('FAIL');
    }
});

// =========================================================
// 2. 跨境實體商店 O2O 條碼收款 (SCBOOTradeInfo, Version=2.0)
// =========================================================
app.post('/o2o/pay', async (req, res, next) => {
    try {
        const { order_no, barcode, order_amt, amt_payable, item_desc } = req.body;
        const formPayload = ezpay.buildApiEnvelope('SCBOOTradeInfo', '2.0', {
            MerchantOrderNo: order_no,
            PaymentType: 'REROUTE', // ALIPAY / WECHATPAY / REROUTE
            BarCode: barcode,
            Currency: 'TWD',
            OrderAmt: String(order_amt),
            AmtPayable: String(amt_payable ?? order_amt),
            ItemDesc: item_desc,
        });

        const resp = await axios.post(
            `${ezpay.O2O_URL}/APIS/Trade`,
            new URLSearchParams(formPayload),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );
        // 注意：若 resp.data.Status === 'UNKNOW'，須以 >=2 秒間隔輪詢 SCBGetTradeInfo (/APIS/Query)
        const inner = resp.data.EncryptData
            ? ezpay.decryptUrlEncodedEnvelope(resp.data.EncryptData, resp.data.HashData)
            : null;
        res.json({ status: resp.data.Status, data: inner });
    } catch (err) {
        next(err);
    }
});

// 跨境實體商店 O2O 異步通知 (SCBOOTradeInfoNotify, application/json!)
app.post('/webhooks/o2o', (req, res) => {
    const { EncryptData, HashData } = req.body;
    try {
        const parsed = ezpay.decryptUrlEncodedEnvelope(EncryptData, HashData);
        res.status(200).send('SUCCESS'); // HTTP 200 即可停止重送（非 200 最多重送 3 次）
        process.nextTick(async () => {
            if (parsed.Status === 'SUCCESS' && parsed['Result[OrderStatus]'] === '2') {
                console.log('[O2O PAID]', parsed['Result[MerchantOrderNo]'], parsed['Result[TradeNo]']);
            }
        });
    } catch (err) {
        res.status(400).send('FAIL');
    }
});

// =========================================================
// 3. 傳統 MPG 幕前表單收款 (/MPG/mpg_gateway, Version=1.0)
// =========================================================
app.post('/mpg/checkout', (req, res) => {
    const { order_no, amt, item_desc } = req.body;
    const { TradeInfo, TradeSha } = ezpay.createMpgOrder({
        MerchantOrderNo: order_no,
        Amt: amt,
        ItemDesc: item_desc,
        NotifyURL: `${BASE_URL}/webhooks/mpg`,
        ReturnURL: `${BASE_URL}/return/mpg`,
    });

    res.send(`<!DOCTYPE html>
<html><body onload="document.f.submit()">
<form name="f" action="${ezpay.PAYMENT_URL}/MPG/mpg_gateway" method="POST">
<input type="hidden" name="MerchantID" value="${ezpay.UID}">
<input type="hidden" name="Version" value="1.0">
<input type="hidden" name="TradeInfo" value="${TradeInfo}">
<input type="hidden" name="TradeSha" value="${TradeSha}">
<button type="submit">前往付款</button>
</form></body></html>`);
});

app.listen(3000, () => console.log('Server running on :3000'));
```
