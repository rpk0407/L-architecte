// Web Push: the encryption against the RFC 8291 example, the VAPID signature, and which addresses may be called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, createDecipheriv, createHmac, createPublicKey, verify } from 'node:crypto';
import { encrypt, vapidHeader, newVapid, allowedEndpoint, validKeys, sendPush } from '../../server/push/webpush.js';

const RFC = {
  text: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
};
const SUB = { p256dh: RFC.uaPublic, auth: RFC.auth };

test('the RFC 8291 example, byte for byte', () => {
  const out = encrypt(RFC.text, SUB, { salt: Buffer.from(RFC.salt, 'base64url'), privateKey: RFC.asPrivate });
  assert.equal(out.toString('base64url'), RFC.body);
});

/** What a browser does with the body. */
function decrypt(body, ua, auth) {
  const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
  const salt = body.subarray(0, 16), idlen = body[20], asPublic = body.subarray(21, 21 + idlen), data = body.subarray(21 + idlen);
  const ikm = hmac(hmac(auth, ua.computeSecret(asPublic)), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const d = createDecipheriv('aes-128-gcm', hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12));
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  return plain.subarray(0, plain.length - 1).toString();
}

test('a fresh message opens with the browser’s keys, and no two are alike', () => {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const auth = Buffer.alloc(16, 7);
  const sub = { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') };
  const a = encrypt('Demain à 15 h 30', sub), b = encrypt('Demain à 15 h 30', sub);
  assert.notDeepEqual(a, b);
  assert.equal(decrypt(a, ua, auth), 'Demain à 15 h 30');
});

test('the VAPID header is signed by the salon’s key, for that push service only', () => {
  const vapid = newVapid();
  const h = vapidHeader('https://web.push.apple.com/abc/def', vapid, 'https://salon.test', 1_800_000_000_000);
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.equal(k, vapid.publicKey);
  const [head, claims, sig] = jwt.split('.');
  const pub = Buffer.from(vapid.publicKey, 'base64url');
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(head + '.' + claims), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { aud: 'https://web.push.apple.com', exp: 1_800_000_000 + 12 * 3600, sub: 'https://salon.test' });
});

test('only the known push services are ever called', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.ok(allowedEndpoint(ok), ok);
  for (const no of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com', 'https://localhost/x', 'https://169.254.169.254/latest', 'https://push.apple.com.evil.example/x', 'file:///etc/passwd', '', null, 'https://fcm.googleapis.com/' + 'a'.repeat(1200)]) assert.ok(!allowedEndpoint(no), String(no));
});

test('a browser’s keys are checked before they are kept', () => {
  assert.ok(validKeys(RFC.uaPublic, RFC.auth));
  assert.ok(!validKeys('abc', RFC.auth));
  assert.ok(!validKeys(RFC.uaPublic, 'abc'));
  assert.ok(!validKeys(Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url'), RFC.auth));
});

test('what the push service answers: sent, gone, later, refused; a timeout is later', async () => {
  const vapid = newVapid();
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', ...SUB };
  const go = (status) => sendPush(sub, { title: 'x' }, { vapid, subject: 'https://salon.test', fetch: async (u, o) => { assert.equal(o.redirect, 'error'); assert.equal(o.headers['Content-Encoding'], 'aes128gcm'); return new Response(null, { status }); } });
  assert.equal(await go(201), 'sent');
  assert.equal(await go(410), 'gone');
  assert.equal(await go(404), 'gone');
  assert.equal(await go(503), 'retry');
  assert.equal(await go(429), 'retry');
  assert.equal(await go(403), 'failed');
  assert.equal(await sendPush(sub, {}, { vapid, subject: 'x:y', fetch: async () => { throw new Error('timeout'); } }), 'retry');
  assert.equal(await sendPush({ ...sub, endpoint: 'https://evil.example/x' }, {}, { vapid, subject: 'x:y', fetch: async () => { throw new Error('called'); } }), 'gone');
});
