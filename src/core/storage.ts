import { sessionSchema } from './schema';
import { QUESTION_MAP } from './knowledge';
import type { Session } from './types';

const DB_NAME = 'docinabox-research';
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('Local storage is unavailable in this browser. You can continue without saving.'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('sessions');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not open local storage.'));
    request.onblocked = () => reject(new Error('Close other DocInABox tabs and try again.'));
  });
}
async function operation<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessions', mode);
    const request = action(tx.objectStore('sessions'));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(new Error('Local storage operation failed. The case is still available in this tab.')); };
  });
}
export async function saveSession(session: Session): Promise<void> {
  const validated = sessionSchema.parse(session);
  if (Object.keys(validated.findings).some(id => !QUESTION_MAP.has(id))) throw new Error('Unrecognized finding in stored case');
  await operation('readwrite', store => store.put(validated, 'current'));
}
export async function restoreSession(): Promise<Session | null> {
  const value = await operation('readonly', store => store.get('current'));
  if (value === undefined) return null;
  const session = sessionSchema.parse(value);
  if (Object.keys(session.findings).some(id => !QUESTION_MAP.has(id))) throw new Error('Stored case uses unsupported findings');
  return session;
}
export async function deleteSession(): Promise<void> {
  await operation('readwrite', store => store.clear());
}
export async function getOfflineStatus(): Promise<{ ready: boolean; persisted: boolean; usage: number; quota: number }> {
  const estimate = await navigator.storage?.estimate?.().catch(() => ({})) ?? {};
  const persisted = await navigator.storage?.persisted?.().catch(() => false) ?? false;
  let ready = false;
  if ('serviceWorker' in navigator && 'caches' in globalThis) {
    const names = await caches.keys();
    for (const name of names.filter(n => n.startsWith('docinabox-core-'))) {
      const cache = await caches.open(name);
      if (await cache.match(new URL('./offline-ready', new URL(import.meta.env.BASE_URL, location.href)).href)) ready = true;
    }
    ready &&= Boolean(navigator.serviceWorker.controller);
  }
  return { ready, persisted, usage: 'usage' in estimate ? Number(estimate.usage) : 0, quota: 'quota' in estimate ? Number(estimate.quota) : 0 };
}
