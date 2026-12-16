// Datele stau doar pe telefon: IndexedDB, plus o oglindă în localStorage ca plasă de siguranță.
// Numele de mai jos NU se schimbă între versiuni. Alte aplicații de pe același domeniu github.io
// folosesc același spațiu de stocare, de aceea au prefix propriu.
import { validate, emptyState } from './calc.js';
import * as V from './vault.js';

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

// Întoarce { state }, { locked } dacă datele sunt criptate, { state: null } la prima pornire
// sau { broken } dacă există date pe care nu le poate citi. În ultimul caz nu se suprascrie nimic.
let vault = null; let chain = Promise.resolve(); let waiting = 0;
export const hasVault = () => !!vault;

export async function load() {
  await chain.catch(() => {});
  const raws = [];
  try { const v = await withTimeout(idb('readonly', (s) => s.get(KEY)), 4000); if (v) raws.push(v); } catch { /* rămâne oglinda */ }
  const m = lsGet(KEY); if (m) raws.push(m);
  if (!raws.length) return { state: null };
  let best = null; let error = null;
  for (const raw of raws) {
    try { const j = JSON.parse(raw); const s = V.isSealed(j) ? j : validate(j); if (!best || s.rev > best.rev) best = s; } catch (e) { error = e; }
  }
  if (!best) return { state: null, broken: raws[0], error };
  return V.isSealed(best) ? { locked: best } : { state: best };
}

async function write(raw) {
  const mirror = lsSet(KEY, raw);
  if (!mirror) { try { localStorage.removeItem(`${NAME}:${KEY}`); } catch { /* fără acces */ } }
  try { await idb('readwrite', (s) => s.put(raw, KEY)); } catch (e) { if (!mirror) throw e; }
}
export function save(state) {
  const raw = JSON.stringify(state); const v = vault;
  if (!v && !waiting) return write(raw);
  waiting += 1;
  const p = chain.catch(() => {}).then(async () => write(v ? JSON.stringify(await V.seal(v, raw, state.rev)) : raw)).finally(() => { waiting -= 1; });
  chain = p; return p;
}

/* ───────── codul de acces ───────── */

const dropSafetyCopy = () => idb('readwrite', (s) => s.delete('before-import'));
export async function enableVault(state, pin, code) {
  const v = await V.createVault(pin, code); const sealed = await V.seal(v, JSON.stringify(state), state.rev);
  // Se verifică întâi că ambele coduri chiar deschid datele, abia apoi se înlocuiesc datele necriptate
  for (const how of [{ pin }, { code }]) if (await V.unseal(await V.openVault(sealed, how), sealed) !== JSON.stringify(state)) throw new Error('check');
  await dropSafetyCopy();
  await idb('readwrite', (s) => s.put(JSON.stringify(sealed), KEY));
  vault = v; await save(state);
}
export async function disableVault(state) { vault = null; await save(state); try { await dropSafetyCopy(); } catch { /* opțional */ } }
export async function unlock(env, how) { const v = await V.openVault(env, how); const s = validate(JSON.parse(await V.unseal(v, env))); vault = v; return s; }
export async function checkPin(pin) { await V.openVault({ pin: vault.pin }, { pin }); }
export async function changePin(state, pin) { vault = await V.withPin(vault, pin); await save(state); }
export async function changeCode(state, code) { vault = await V.withCode(vault, code); await save(state); }
export async function setBio(state, bio, secret) { vault = await V.withBio(vault, bio, secret); await save(state); }
export const hasBio = () => !!vault?.bio;
export function forgetKey() { vault = null; }
export const pinLength = (env) => env.pin.len;

const WAITS = [0, 0, 0, 0, 0, 30, 60, 300, 900];
const readTries = () => { try { const t = JSON.parse(lsGet('tries')); return { n: t.n | 0, until: Number(t.until) || 0 }; } catch { return { n: 0, until: 0 }; } };
export const waitLeft = () => Math.min(900, Math.max(0, Math.ceil((readTries().until - Date.now()) / 1000)));
export function failedTry() { const n = readTries().n + 1; lsSet('tries', JSON.stringify({ n, until: Date.now() + WAITS[Math.min(n, 8)] * 1000 })); }
export const clearTries = () => lsSet('tries', JSON.stringify({ n: 0, until: 0 }));

// Copia dinaintea unei înlocuiri mari (import), ca să poată fi recuperată
export async function keepSafetyCopy(state) {
  try { const raw = JSON.stringify(state); const x = vault ? JSON.stringify(await V.seal(vault, raw, state.rev)) : raw; await idb('readwrite', (s) => s.put(x, 'before-import')); } catch { /* opțional */ }
}

// Altă fereastră a aplicației a schimbat datele
export function onOutsideChange(fn) {
  window.addEventListener('storage', async (e) => {
    if (e.key !== `${NAME}:${KEY}` || !e.newValue) return;
    try {
      const j = JSON.parse(e.newValue);
      if (V.isSealed(j) !== !!vault) { fn(null); return; }
      fn(validate(vault ? JSON.parse(await V.unseal(vault, j)) : j));
    } catch { fn(null); }
  });
}

export async function backupText(state) {
  const head = { app: NAME, format: vault ? 2 : 1, exportedAt: new Date().toISOString() };
  return JSON.stringify(vault ? { ...head, sealed: await V.seal(vault, JSON.stringify(state), state.rev, { forBackup: true }) } : { ...head, data: state }, null, 1);
}
// Aruncă „need-code” dacă fișierul e criptat și trebuie codul de recuperare, „wrong” dacă nu e cel bun
export async function readBackup(text, code) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('fișierul nu este o copie de siguranță a aplicației'); }
  let data = j && j.data ? j.data : j;
  if (V.isSealed(j?.sealed)) {
    let plain = null;
    if (vault) { try { plain = await V.unseal(vault, j.sealed); } catch { /* criptată cu altă cheie */ } }
    if (plain === null) { if (!code) throw new Error('need-code'); plain = await V.unseal(await V.openVault(j.sealed, { code }), j.sealed); }
    data = JSON.parse(plain);
  }
  return { state: validate(data), exportedAt: typeof j?.exportedAt === 'string' ? j.exportedAt.slice(0, 10) : null };
}
export { emptyState };
