const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, 'aes-encryption.json'), 'utf8'));

let passed = 0;
for (const v of vectors) {
  const blockSize = 32;
  const rawBuf = Buffer.from(v.plaintext, 'utf8');
  const padLen = blockSize - (rawBuf.length % blockSize);
  const padded = Buffer.concat([rawBuf, Buffer.alloc(padLen, padLen)]);

  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(v.hashKey, 'utf8'), Buffer.from(v.hashIV, 'utf8'));
  cipher.setAutoPadding(false);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final()]).toString('hex');

  const sha = crypto
    .createHash('sha256')
    .update(`HashKey=${v.hashKey}&${encrypted}&HashIV=${v.hashIV}`, 'utf8')
    .digest('hex')
    .toUpperCase();

  // Round-trip decryption check
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(v.hashKey, 'utf8'), Buffer.from(v.hashIV, 'utf8'));
  decipher.setAutoPadding(false);
  const decBuf = Buffer.concat([decipher.update(Buffer.from(encrypted, 'hex')), decipher.final()]);
  const decPad = decBuf[decBuf.length - 1];
  const decrypted = decBuf.subarray(0, decBuf.length - decPad).toString('utf8');

  if (decrypted !== v.plaintext) {
    throw new Error(`[${v.name}] Round-trip decryption mismatch`);
  }
  if (v.expectedAesHex && encrypted !== v.expectedAesHex) {
    throw new Error(`[${v.name}] AES hex mismatch!\nExpected: ${v.expectedAesHex}\nActual:   ${encrypted}`);
  }
  if (v.expectedSha256 && sha !== v.expectedSha256) {
    throw new Error(`[${v.name}] SHA256 mismatch!\nExpected: ${v.expectedSha256}\nActual:   ${sha}`);
  }

  console.log(`[PASS] ${v.name}`);
  console.log(`  AES hex: ${encrypted.slice(0, 48)}... (${encrypted.length} chars)`);
  console.log(`  SHA256 : ${sha}`);
  passed++;
}

console.log(`\nAll ${passed} test vectors verified successfully.`);
