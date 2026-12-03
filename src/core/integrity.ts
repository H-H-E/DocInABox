import { validatePack } from './schema';
import type { KnowledgePack } from './types';

export const MAX_PACK_BYTES = 10_000_000;
export interface SignedPackManifest { schemaVersion: 1; packId: string; version: string; bytes: number; sha256: string; keyId: string; signature: string; }
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;
export async function sha256(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer(bytes)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
function decode64(value: string): Uint8Array { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
export function manifestPayload(manifest: Omit<SignedPackManifest, 'signature'>): string {
  return JSON.stringify({ schemaVersion: manifest.schemaVersion, packId: manifest.packId, version: manifest.version, bytes: manifest.bytes, sha256: manifest.sha256, keyId: manifest.keyId });
}
function compareVersions(left: string, right: string): number {
  if (![left, right].every(v => /^\d+\.\d+\.\d+$/.test(v))) throw new Error('Invalid version');
  const a = left.split('.').map(Number), b = right.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
/** Trust keys must come from a separately authenticated provisioner, NEVER from the imported file. */
export async function verifySignedPack(bytes: Uint8Array, manifest: SignedPackManifest, trustedKeys: Readonly<Record<string, string>>, currentVersion: string, expectedPackId: string): Promise<KnowledgePack> {
  if (manifest.schemaVersion !== 1 || manifest.packId !== expectedPackId) throw new Error('Wrong pack identity');
  if (bytes.byteLength > MAX_PACK_BYTES || bytes.byteLength !== manifest.bytes) throw new Error('Invalid pack size');
  if (compareVersions(manifest.version, currentVersion) <= 0) throw new Error('Replay or downgrade rejected');
  if (!Object.prototype.hasOwnProperty.call(trustedKeys, manifest.keyId)) throw new Error('Unknown signing key');
  if (!/^[a-f0-9]{64}$/.test(manifest.sha256) || await sha256(bytes) !== manifest.sha256) throw new Error('Pack digest mismatch');
  const key = await crypto.subtle.importKey('raw', buffer(decode64(trustedKeys[manifest.keyId])), 'Ed25519', false, ['verify']);
  const valid = await crypto.subtle.verify('Ed25519', key, buffer(decode64(manifest.signature)), buffer(new TextEncoder().encode(manifestPayload(manifest))));
  if (!valid) throw new Error('Signature verification failed');
  const pack = validatePack(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  if (pack.id !== manifest.packId || pack.version !== manifest.version) throw new Error('Manifest identity does not match content');
  return pack;
}
