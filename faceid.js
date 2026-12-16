// Face ID / amprentă printr-un passkey al telefonului. Telefonul dă un secret (extensia PRF) doar după
// recunoaștere, iar secretul deschide cheia datelor. Aplicația nu vede fața sau amprenta.
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function available() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
// Pasul 1: telefonul creează passkey-ul. Aruncă „no-prf” dacă versiunea sistemului e prea veche.
export async function create(name) {
  const salt = rnd(32);
  const c = await navigator.credentials.create({ publicKey: {
    rp: { id: location.hostname, name }, user: { id: rnd(16), name, displayName: name }, challenge: rnd(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
    extensions: { prf: { eval: { first: salt } } },
  } });
  if (!c.getClientExtensionResults().prf?.enabled) throw new Error('no-prf');
  return { id: b64(c.rawId), salt: b64(salt) };
}
// Pasul 2 și fiecare deschidere: secretul de 32 de octeți, după recunoaștere
export async function secret(bio) {
  const c = await navigator.credentials.get({ publicKey: {
    rpId: location.hostname, challenge: rnd(32), timeout: 60000, userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: un64(bio.id), transports: ['internal'] }], extensions: { prf: { eval: { first: un64(bio.salt) } } },
  } });
  const out = c.getClientExtensionResults().prf?.results?.first; if (!out) throw new Error('no-prf');
  return new Uint8Array(out);
}
