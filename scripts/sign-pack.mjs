import fs from 'node:fs';
import crypto from 'node:crypto';

const [file, keyPath, keyId, output] = process.argv.slice(2);
if (!file || !keyPath || !keyId || !output) {
  console.error('Usage: node scripts/sign-pack.mjs PACK.json PRIVATE_KEY.pem KEY_ID MANIFEST.json');
  process.exit(1);
}
const bytes = fs.readFileSync(file);
if (bytes.length >= 10_000_000) throw new Error('Pack exceeds 10 MB');
const pack = JSON.parse(bytes);
const payload = { schemaVersion: 1, packId: pack.id, version: pack.version, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), keyId };
const signature = crypto.sign(null, Buffer.from(JSON.stringify(payload)), fs.readFileSync(keyPath)).toString('base64');
fs.writeFileSync(output, JSON.stringify({ ...payload, signature }, null, 2) + '\n');
console.log('Manifest signed. A signature proves key possession, not clinical correctness. Keep the private key outside this repository.');
