// 极简 IndexedDB 封装：4 个对象仓库 + kv
const DB_NAME = 'lianji';
const DB_VER = 1;
const STORES = ['exercises', 'templates', 'workouts', 'kv'];
let dbp = null;

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const os = t.objectStore(store);
    let out;
    try { out = fn(os); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const dbGetAll = (store) => tx(store, 'readonly', (os) => os.getAll());
export const dbPut = (store, val) => tx(store, 'readwrite', (os) => os.put(val));
export const dbPutMany = (store, arr) => tx(store, 'readwrite', (os) => { for (const v of arr) os.put(v); });
export const dbDel = (store, key) => tx(store, 'readwrite', (os) => os.delete(key));
export const dbClear = (store) => tx(store, 'readwrite', (os) => os.clear());

export async function dbGetKV(key, dflt = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('kv', 'readonly');
    const r = t.objectStore('kv').get(key);
    r.onsuccess = () => resolve(r.result ? r.result.value : dflt);
    r.onerror = () => reject(r.error);
  });
}
export async function dbSetKV(key, value) {
  await dbPut('kv', { key, value });
}

export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
    if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted();
  } catch (e) { /* ignore */ }
  return false;
}
