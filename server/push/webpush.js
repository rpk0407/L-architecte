// @ts-check
// Web Push without a library: the message is encrypted for one browser (RFC 8291, aes128gcm of RFC 8188) and the
// request signed with the salon's own key (VAPID, RFC 8292). Checked against the RFC 8291 example in
// tests/unit/webpush.test.js. The endpoint comes from a browser, so it is only ever one of the known push services:
// the server never calls an address a visitor chose.
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign as ecSign } from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url');
const unb64 = (s) => Buffer.from(String(s), 'base64url');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/** Chrome, Edge (Android and desktop), Firefox, Safari, Windows. Nothing else is called. */
const HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

/** @param {string} endpoint @returns {boolean} */
export function allowedEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && HOSTS.some((h) => h.test(u.hostname));
}

/** A browser's keys as it gives them: a P-256 point of 65 bytes and a 16-byte secret. */
export function validKeys(p256dh, auth) {
  if (typeof p256dh !== 'string' || typeof auth !== 'string') return false;
  const pub = unb64(p256dh);
  if (pub.length !== 65 || pub[0] !== 4 || unb64(auth).length !== 16) return false;
  // a point that is not on the curve is refused here, not at the first send
  try { const e = createECDH('prime256v1'); e.generateKeys(); e.computeSecret(pub); return true; } catch { return false; }
}

/** The salon's signing key, made once and kept with the data. */
export function newVapid() {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { publicKey: b64(e.getPublicKey()), privateKey: b64(e.getPrivateKey()) };
}

/**
 * RFC 8291: the body of one push. `test` fixes the salt and the sender key to the RFC's example.
 * @param {string|Buffer} text @param {{ p256dh: string, auth: string }} sub @param {{ salt?: Buffer, privateKey?: string }} [test]
 */
export function encrypt(text, sub, test = {}) {
  const uaPublic = unb64(sub.p256dh), authSecret = unb64(sub.auth);
  const as = createECDH('prime256v1');
  if (test.privateKey) as.setPrivateKey(unb64(test.privateKey)); else as.generateKeys();
  const asPublic = as.getPublicKey();
  const salt = test.salt || randomBytes(16);
  const prkKey = hmac(authSecret, as.computeSecret(uaPublic));
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16);
  const nonce = hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12);
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  // one record: the text, then 0x02 « last record »
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, body]);
}

/** RFC 8292: « vapid t=<jwt>, k=<key> » for one push service, good for 12 h. */
export function vapidHeader(endpoint, vapid, subject, now = Date.now()) {
  const pub = unb64(vapid.publicKey);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33, 65)) } });
  const part = (o) => b64(JSON.stringify(o));
  const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const sig = ecSign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + unsigned + '.' + b64(sig) + ', k=' + vapid.publicKey;
}

/**
 * Send one notification. 'gone': the browser dropped this subscription, forget it. 'retry': the push service is
 * unavailable, try again later. 'failed': it refused this message.
 * @param {{ endpoint: string, p256dh: string, auth: string }} sub @param {object} payload
 * @param {{ vapid: { publicKey: string, privateKey: string }, subject: string, ttl?: number, urgency?: 'normal'|'high', now?: number, fetch?: typeof fetch }} o
 * @returns {Promise<'sent'|'gone'|'retry'|'failed'>}
 */
export async function sendPush(sub, payload, o) {
  if (!allowedEndpoint(sub.endpoint)) return 'gone';
  let res;
  try {
    res = await (o.fetch || fetch)(sub.endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: {
        TTL: String(Math.max(0, Math.round(o.ttl ?? 6 * 3600))), Urgency: o.urgency || 'normal',
        'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        Authorization: vapidHeader(sub.endpoint, o.vapid, o.subject, o.now)
      },
      body: new Uint8Array(encrypt(JSON.stringify(payload), sub))
    });
  } catch (e) {
    console.warn('[lx] push', e && /** @type {any} */ (e).message);
    return 'retry';
  }
  if (res.ok) return 'sent';
  if (res.status === 404 || res.status === 410) return 'gone';
  console.warn('[lx] push refused', res.status, new URL(sub.endpoint).hostname);
  return res.status === 429 || res.status >= 500 ? 'retry' : 'failed';
}
