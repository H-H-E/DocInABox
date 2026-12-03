import { createSHA256 } from 'hash-wasm';

export function normalizeChecksum(value: string): string {
  const digest = value.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(digest)) {
    throw new Error('Enter the 64-character SHA-256 digest from your trusted model manifest.');
  }
  return digest;
}

/** Fixed-size slices avoid reading a multi-gigabyte model into one ArrayBuffer. */
export async function hashBlob(blob: Blob, onProgress?: (fraction: number) => void): Promise<string> {
  const hash = await createSHA256();
  hash.init();
  const chunkSize = 4 * 1024 * 1024;
  onProgress?.(0);
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const chunk = await blob.slice(offset, offset + chunkSize).arrayBuffer();
    hash.update(new Uint8Array(chunk));
    onProgress?.(Math.min(1, (offset + chunk.byteLength) / blob.size));
  }
  onProgress?.(1);
  return hash.digest('hex');
}

export async function verifyModelChecksum(
  blob: Blob,
  expectedSha256: string,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const expected = normalizeChecksum(expectedSha256);
  if (!blob.size) throw new Error('The selected model file is empty.');
  const actual = await hashBlob(blob, onProgress);
  if (actual !== expected) throw new Error('Model SHA-256 does not match. Nothing was loaded.');
  return actual;
}
