// The ROM is user-supplied: validate it by SHA-256 and keep it in IndexedDB (never uploaded anywhere).

export const DARKTOWER_SHA256 = '56ac0ec14aebd8ff4fe2895bf846be3a9a21c155d3367970fd141aa4ad7c2955';
export const ROM_SIZE = 4096;

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type RomCheck = { ok: true } | { ok: false; reason: string };

export async function checkRom(data: Uint8Array): Promise<RomCheck> {
  if (data.length !== ROM_SIZE) return { ok: false, reason: `Expected a ${ROM_SIZE}-byte ROM, got ${data.length} bytes.` };
  if ((await sha256Hex(data)) !== DARKTOWER_SHA256) return { ok: false, reason: 'This file is not the known Dark Tower ROM (checksum mismatch).' };
  return { ok: true };
}

/** Tiny key-value store on IndexedDB; every call tolerates storage being unavailable. */
// (name predates the rename to "Tower Companion"; kept so existing browsers keep their data)
const DB_NAME = 'dark-tower-companion';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function kvSet(key: string, value: unknown): Promise<boolean> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function kvDelete(key: string): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* storage unavailable: nothing to delete */
  }
}
