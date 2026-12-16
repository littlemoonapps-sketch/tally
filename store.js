// Datele stau doar pe telefon: IndexedDB, plus o oglindă în localStorage ca plasă de siguranță.
// Numele de mai jos NU se schimbă între versiuni. Alte aplicații de pe același domeniu github.io
// folosesc același spațiu de stocare, de aceea au prefix propriu.
import { validate, emptyState } from './calc.js';

const NAME = 'incasari-medic';
const KEY = 'state';

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
  });
}
let conn = null;
const open = () => (conn ||= db().catch((e) => { conn = null; throw e; }));

async function idb(mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    let t;
    try { t = d.transaction('kv', mode); } catch (e) { conn = null; rej(e); return; }
    const q = fn(t.objectStore('kv'));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

const lsGet = (k) => { try { return localStorage.getItem(`${NAME}:${k}`); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(`${NAME}:${k}`, v); return true; } catch { return false; } };

// Întoarce { state } sau { state: null } la prima pornire sau { broken } dacă există date pe care nu le poate citi.
// În ultimul caz nu se suprascrie nimic.
export async function load() {
  const raws = [];
  try { const v = await withTimeout(idb('readonly', (s) => s.get(KEY)), 4000); if (v) raws.push(v); } catch { /* rămâne oglinda */ }
  const m = lsGet(KEY); if (m) raws.push(m);
  if (!raws.length) return { state: null };
  let best = null; let error = null;
  for (const raw of raws) {
    try { const s = validate(JSON.parse(raw)); if (!best || s.rev > best.rev) best = s; } catch (e) { error = e; }
  }
  return best ? { state: best } : { state: null, broken: raws[0], error };
}

export async function save(state) {
  const raw = JSON.stringify(state);
  const mirror = lsSet(KEY, raw);
  try { await idb('readwrite', (s) => s.put(raw, KEY)); } catch (e) { if (!mirror) throw e; }
}

// Copia dinaintea unei înlocuiri mari (import), ca să poată fi recuperată
export async function keepSafetyCopy(state) {
  try { await idb('readwrite', (s) => s.put(JSON.stringify(state), 'before-import')); } catch { /* opțional */ }
}

export function onOutsideChange(fn) {
  window.addEventListener('storage', (e) => { if (e.key === `${NAME}:${KEY}` && e.newValue) { try { fn(validate(JSON.parse(e.newValue))); } catch { /* ignorat */ } } });
}

export const backupText = (state) => JSON.stringify({ app: NAME, format: 1, exportedAt: new Date().toISOString(), data: state }, null, 1);
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('fișierul nu este o copie de siguranță a aplicației'); }
  return { state: validate(j && j.data ? j.data : j), exportedAt: typeof j?.exportedAt === 'string' ? j.exportedAt.slice(0, 10) : null };
}
export { emptyState };
