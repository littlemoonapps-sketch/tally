// Criptarea datelor. O cheie aleatorie criptează datele (AES-GCM), iar ea este închisă de două ori:
// o dată cu codul de acces și o dată cu codul de recuperare. Codurile nu se păstrează nicăieri.
const ITER = 600000;
const ABC = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // fără semne care se confundă
const te = new TextEncoder(); const td = new TextDecoder();
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const b64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(secret, salt, iter) {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function enc(key, bytes) { const iv = rnd(12); return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))) }; }
const dec = async (key, box) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, key, un64(box.ct)));
const toKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);

async function wrap(key, secret) {
  const salt = rnd(16); const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  return { salt: b64(salt), iter: ITER, ...(await enc(await derive(secret, salt, ITER), raw)) };
}
// Aruncă „wrong” dacă secretul nu se potrivește
async function unwrap(box, secret) {
  const k = await derive(secret, un64(box.salt), box.iter);
  let raw; try { raw = await dec(k, box); } catch { throw new Error('wrong'); }
  return toKey(raw);
}

export const cleanCode = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '');
export function newRecoveryCode() {
  let s = ''; while (s.length < 16) for (const b of rnd(32)) if (b < 240 && s.length < 16) s += ABC[b % 30];
  return s.match(/.{4}/g).join('-');
}
export const isSealed = (j) => !!(j && j.vault === 1 && j.rec && j.ct);

export async function createVault(pin, code) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  return { key, pin: { len: pin.length, ...(await wrap(key, pin)) }, rec: await wrap(key, cleanCode(code)) };
}
export const withPin = async (v, pin) => ({ ...v, pin: { len: pin.length, ...(await wrap(v.key, pin)) } });
export const withCode = async (v, code) => ({ ...v, rec: await wrap(v.key, cleanCode(code)) });

export async function seal(v, text, rev, { forBackup = false } = {}) {
  // Copia de siguranță nu conține închiderea cu codul scurt: se deschide doar cu codul de recuperare
  return { vault: 1, rev, ...(forBackup ? {} : { pin: v.pin, ...(v.bio ? { bio: v.bio } : {}) }), rec: v.rec, ...(await enc(v.key, te.encode(text))) };
}
export const unseal = async (v, env) => td.decode(await dec(v.key, env));
async function bioKey(secret) {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('incasari-medic face') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function withBio(v, bio, secret) {
  if (!bio) { const { bio: _, ...rest } = v; return rest; }
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', v.key));
  return { ...v, bio: { id: bio.id, salt: bio.salt, ...(await enc(await bioKey(secret), raw)) } };
}
async function openBio(box, secret) { let raw; try { raw = await dec(await bioKey(secret), box); } catch { throw new Error('wrong'); } return toKey(raw); }

export async function openVault(env, { pin, code, face }) {
  const key = await (face !== undefined ? openBio(env.bio, face) : code !== undefined ? unwrap(env.rec, cleanCode(code)) : unwrap(env.pin, pin));
  return { key, pin: env.pin, rec: env.rec, ...(env.bio ? { bio: env.bio } : {}) };
}
