// Speicher im Browser (IndexedDB): Projekte und Mediendateien bleiben erhalten.
let dbp;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('cutlab-web', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('projects'); d.createObjectStore('media'); d.createObjectStore('meta'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r && r.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
export const dbGet = (s, k) => tx(s, 'readonly', o => o.get(k));
export const dbPut = (s, k, v) => tx(s, 'readwrite', o => o.put(v, k));
export const dbDel = (s, k) => tx(s, 'readwrite', o => o.delete(k));
export const dbAll = s => tx(s, 'readonly', o => o.getAll());
