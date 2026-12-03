import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK } from '../src/core/knowledge';
import { manifestPayload, sha256, verifySignedPack, type SignedPackManifest } from '../src/core/integrity';

async function signedFixture() {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  const bytes = new TextEncoder().encode(JSON.stringify({ ...PACK, version: '0.2.0' }));
  const manifest: SignedPackManifest = { schemaVersion: 1, packId: PACK.id, version: '0.2.0', bytes: bytes.length, sha256: await sha256(bytes), keyId: 'test-only', signature: '' };
  manifest.signature = Buffer.from(await crypto.subtle.sign('Ed25519', pair.privateKey, new TextEncoder().encode(manifestPayload(manifest)))).toString('base64');
  const trusted = { 'test-only': Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64') };
  return { bytes, manifest, trusted };
}
test('signed updates require a trusted key, valid bytes and a newer version', async () => {
  const { bytes, manifest, trusted } = await signedFixture();
  const pack = await verifySignedPack(bytes, manifest, trusted, '0.1.0', PACK.id);
  assert.equal(pack.version, '0.2.0');
  await assert.rejects(verifySignedPack(bytes, manifest, {}, '0.1.0', PACK.id), /Unknown signing key/);
  await assert.rejects(verifySignedPack(bytes, manifest, trusted, '0.2.0', PACK.id), /Replay or downgrade/);
  await assert.rejects(verifySignedPack(bytes, manifest, trusted, '1.0.0', PACK.id), /Replay or downgrade/);
});
test('bit corruption and manifest tampering fail closed', async () => {
  const { bytes, manifest, trusted } = await signedFixture();
  const bad = bytes.slice(); bad[20] ^= 1;
  await assert.rejects(verifySignedPack(bad, manifest, trusted, '0.1.0', PACK.id), /digest mismatch/);
  await assert.rejects(verifySignedPack(bytes, { ...manifest, version: '0.3.0' }, trusted, '0.1.0', PACK.id), /Signature/);
  await assert.rejects(verifySignedPack(bytes, { ...manifest, bytes: bytes.length + 1 }, trusted, '0.1.0', PACK.id), /size/);
  await assert.rejects(verifySignedPack(bytes, manifest, trusted, '0.1.0', 'different-pack'), /identity/);
});
test('oversized packs are rejected before parsing or signature work', async () => {
  const { manifest, trusted } = await signedFixture();
  await assert.rejects(verifySignedPack(new Uint8Array(10_000_001), manifest, trusted, '0.1.0', PACK.id), /size/);
});
