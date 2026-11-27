// 极简 IndexedDB 封装：3 个对象仓库 + kv
import { IDB_VER, IDB_MIGRATIONS } from './schema.js';

const DB_NAME = 'lianji';
const STORES = ['exercises', 'templates', 'workouts', 'kv'];
let dbp = null;

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, IDB_VER);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const oldVersion = ev.oldVersion || 0;
      // 首次创建：所有表都建出来
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
        }
      }
      // 后续版本迁移：oldVersion+1 → IDB_VER 依次执行
      for (let v = oldVersion + 1; v <= IDB_VER; v++) {
        const fn = IDB_MIGRATIONS[v];
        if (typeof fn === 'function') {
          try { fn(db, req.transaction); } catch (e) { console.error('IndexedDB 迁移失败 v' + v, e); }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('数据库被其他标签页占用，请关闭后重试'));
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
