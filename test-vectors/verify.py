import json
import hashlib
from pathlib import Path
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

base = Path(__file__).resolve().parent
vectors = json.loads((base / 'aes-encryption.json').read_text(encoding='utf-8'))

passed = 0
for v in vectors:
    bs = 32
    key_bytes = v['hashKey'].encode('utf-8')
    iv_bytes = v['hashIV'].encode('utf-8')
    padded = pad(v['plaintext'].encode('utf-8'), bs, style='pkcs7')
    cipher = AES.new(key_bytes, AES.MODE_CBC, iv_bytes)
    encrypted = cipher.encrypt(padded).hex()
    sha = hashlib.sha256(
        f"HashKey={v['hashKey']}&{encrypted}&HashIV={v['hashIV']}".encode('utf-8')
    ).hexdigest().upper()

    # Round-trip decryption check
    decipher = AES.new(key_bytes, AES.MODE_CBC, iv_bytes)
    decrypted = unpad(decipher.decrypt(bytes.fromhex(encrypted)), bs, style='pkcs7').decode('utf-8')
    assert decrypted == v['plaintext'], f"[{v['name']}] Round-trip decryption mismatch"

    if 'expectedAesHex' in v:
        assert encrypted == v['expectedAesHex'], f"[{v['name']}] AES hex mismatch"
    if 'expectedSha256' in v:
        assert sha == v['expectedSha256'], f"[{v['name']}] SHA256 mismatch"

    print(f"[PASS] {v['name']}")
    print(f"  AES hex: {encrypted[:48]}... ({len(encrypted)} chars)")
    print(f"  SHA256 : {sha}")
    passed += 1

print(f"\nAll {passed} test vectors verified successfully.")
