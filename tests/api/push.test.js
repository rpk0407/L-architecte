// Notifications end to end: a phone follows a booking through its signed link (never someone else's), hears the salon's
// move and cancellation and the reminders, and the barber hears of an online booking. The push services are a fake fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { testRuntime, browser } from './client.js';
import { at } from '../helpers.js';
import { addDays } from '../../shared/dates.js';
import { DEMO } from '../../server/domain/seed.js';
import { dispatchPush } from '../../server/http/push-dispatch.js';
import { eraseClient } from '../../server/commands/clients.js';
import { CAPS } from '../../server/domain/permissions.js';

const DAY = '2026-11-03'; // a Tuesday
const phone = (n) => {
  const e = createECDH('prime256v1'); e.generateKeys();
  return { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: Buffer.alloc(16, n.length).toString('base64url') } };
};
const settle = () => new Promise((r) => setTimeout(r, 60));

async function setup() {
  const clock = { now: at(DAY, 9, 0) };
  const rt = await testRuntime({ clock: () => clock.now });
  const rung = [];
  let answer = () => 201;
  rt.pushFetch = async (url) => { rung.push(url.split('/').pop()); return new Response(null, { status: answer(url) }); };
  const s = () => rt.engine.state;
  const site = browser(rt);
  const info = (await site.get('/api/public/salon')).json;
  const sv = info.services.slice().sort((a, b) => a.price - b.price).find((x) => !x.deposit) || info.services[0];
  const day = addDays(DAY, 2);
  const book = async (first, num, on = day, i = 0) => {
    const av = (await site.get(`/api/public/availability?services=${sv.id}&from=${on}&days=1&fresh=1`)).json.days[0].slots;
    const r = await site.post('/api/public/bookings', { serviceIds: [sv.id], staffId: 'any', day: on, start: av[i].m, first, last: 'Essai', phone: num, sms: true });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return { ...r.json, appt: [...s().appts.values()].find((a) => a.code === r.json.code) };
  };
  const owner = browser(rt);
  assert.equal((await owner.post('/api/auth/login', { email: DEMO.email, password: DEMO.password })).status, 200);
  const due = async () => { const before = rung.length; await dispatchPush(rt, { linkFor: (a) => 'https://salon.test/r/' + a.code }); return rung.slice(before); };
  return { rt, s, site, sv, day, book, owner, rung, due, clock, fail: (f) => { answer = f; } };
}

test('a booking’s link follows that booking only: move, cancel and reminders ring, once', async () => {
  const t = await setup();
  const mine = await t.book('Karim', '0612000081');
  const other = await t.book('Karim', '0612000081', addDays(t.day, 1));
  const tel = phone('client');
  // nothing to follow, nothing kept
  assert.deepEqual((await t.site.post('/api/public/push/subscribe', { sub: tel, tokens: ['nope'] })).json, { ok: true, follows: false });
  assert.equal(t.s().pushSubs.size, 0);
  const r = await t.site.post('/api/public/push/subscribe', { sub: tel, tokens: [mine.token] });
  assert.deepEqual(r.json, { ok: true, follows: true });
  assert.deepEqual([...t.s().pushSubs.values()][0].apptIds, [mine.appt.id]);
  // asked twice, written once
  const v = t.s().version;
  await t.site.post('/api/public/push/subscribe', { sub: tel, tokens: [mine.token] });
  assert.equal(t.s().version, v);
  assert.deepEqual(await t.due(), [], 'his own booking is no news');
  // the other appointment under the same number is not his through this link
  await t.owner.post('/api/v1/appointments/' + other.appt.id + '/cancel', { notify: false });
  await settle();
  assert.deepEqual(t.rung, []);
  // the salon moves it: the phone rings by itself, after the request
  const moved = await t.owner.post('/api/v1/appointments/' + mine.appt.id + '/move', { day: mine.appt.day, start: mine.appt.start + 60, staffId: mine.appt.staffId, force: true });
  assert.equal(moved.status, 200, JSON.stringify(moved.json));
  await settle();
  assert.deepEqual(t.rung, ['client']);
  assert.deepEqual(await t.due(), [], 'once');
  // the evening before, at the reminder's hour; then two hours before
  t.clock.now = at(addDays(t.day, -1), 17, 59);
  assert.deepEqual(await t.due(), []);
  t.clock.now = at(addDays(t.day, -1), 18, 0);
  assert.deepEqual(await t.due(), ['client']);
  assert.deepEqual(await t.due(), []);
  t.clock.now = at(t.day, 0, 0) + (t.s().appts.get(mine.appt.id).start - 119) * 60000;
  assert.deepEqual(await t.due(), ['client']);
  assert.deepEqual(await t.due(), []);
});

test('cancelled by the salon: told; cancelled by himself: not told', async () => {
  const t = await setup();
  const a = await t.book('Sami', '0612000082'), b = await t.book('Sami', '0612000082', addDays(t.day, 1));
  await t.site.post('/api/public/push/subscribe', { sub: phone('sami'), tokens: [a.token, b.token] });
  await t.site.post('/api/public/bookings/' + a.token + '/cancel', {});
  await settle();
  assert.deepEqual(t.rung, []);
  await t.owner.post('/api/v1/appointments/' + b.appt.id + '/cancel', { notify: false });
  await settle();
  assert.deepEqual(t.rung, ['sami']);
});

test('the team: an online booking rings the barber concerned and the owner; « none » silences; a colleague is left alone', async () => {
  const t = await setup();
  const chairs = [...t.s().staff.values()].filter((x) => x.active && x.chair && x.bookable);
  const owner = [...t.s().staff.values()].find((x) => x.role === 'owner');
  assert.equal((await t.owner.post('/api/v1/push/subscribe', { sub: phone('patron') })).status, 200);
  assert.equal((await t.owner.post('/api/v1/push/state', { endpoint: phone('patron').endpoint })).json.on, true);
  // a barber's phone, subscribed as the server would after his PIN
  const barber = chairs.find((x) => x.id !== owner.id), colleague = chairs.find((x) => x.id !== owner.id && x.id !== barber.id);
  for (const [st, n] of [[barber, 'barbier'], [colleague, 'collegue']]) {
    const p = phone(n);
    t.rt.engine.state.pushSubs.set('x' + n, { id: 'x' + n, kind: 'staff', staffId: st.id, apptIds: [], waitIds: [], endpoint: p.endpoint, ...p.keys, at: t.clock.now - 1000 });
  }
  const r = await t.site.post('/api/public/bookings', { serviceIds: [t.sv.id], staffId: barber.id, day: t.day, start: (await t.site.get(`/api/public/availability?services=${t.sv.id}&staff=${barber.id}&from=${t.day}&days=1&fresh=1`)).json.days[0].slots[0].m, first: 'Julien', last: 'Martin', phone: '0612000083', sms: true });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  await settle();
  assert.deepEqual(t.rung.slice().sort(), ['barbier', 'patron']);
  // the owner turns his alerts off (Réglages › Mon compte): only the barber hears the cancellation
  assert.equal((await t.owner.patch('/api/v1/prefs', { notify: 'none' })).status, 200);
  t.rung.length = 0;
  await t.site.post('/api/public/bookings/' + r.json.token + '/cancel', {});
  await settle();
  assert.deepEqual(t.rung, ['barbier']);
});

test('a dead subscription is forgotten, an unavailable service is tried again, three times at most', async () => {
  const t = await setup();
  const a = await t.book('Nassim', '0612000084');
  await t.site.post('/api/public/push/subscribe', { sub: phone('mort'), tokens: [a.token] });
  t.fail(() => 503);
  t.clock.now = at(addDays(t.day, -1), 18, 5);
  for (let i = 0; i < 5; i++) await t.due();
  assert.equal(t.rung.length, 3);
  t.fail(() => 410);
  t.clock.now = at(t.day, 8, 10);
  assert.ok(a.appt.start - 490 > 0 && a.appt.start - 490 <= 120, 'within two hours: ' + a.appt.start);
  await t.due();
  assert.equal(t.s().pushSubs.size, 0);
});

test('turned off, erased, or a wrong address: nothing is left to ring', async () => {
  const t = await setup();
  const a = await t.book('Lina', '0612000085');
  const tel = phone('lina');
  assert.equal((await t.site.post('/api/public/push/subscribe', { sub: { ...tel, endpoint: 'https://evil.example/x' }, tokens: [a.token] })).status, 400);
  await t.site.post('/api/public/push/subscribe', { sub: tel, tokens: [a.token] });
  assert.equal((await t.site.post('/api/public/push/test', { sub: tel })).status, 200);
  assert.deepEqual(t.rung, ['lina']);
  // the test also works on a phone that follows nothing yet (nothing is kept of it), never towards another address
  assert.equal((await t.site.post('/api/public/push/test', { sub: phone('neuf') })).status, 200);
  assert.equal(t.s().pushSubs.size, 1);
  assert.equal((await t.site.post('/api/public/push/test', { sub: { ...tel, endpoint: 'https://evil.example/x' } })).status, 400);
  t.rung.length = 1;
  // the addresses written for a browser, as the store holds them
  const kept = async () => (await t.rt.store.read(0)).events.filter((e) => e.type === 'push.subscribed' && e.pii);
  assert.equal((await kept()).length, 1);
  await t.site.post('/api/public/push/unsubscribe', { endpoint: tel.endpoint });
  assert.equal(t.s().pushSubs.size, 0);
  assert.equal((await kept()).length, 0, 'turned off: the address leaves the store too');
  // the team's routes are closed to the public
  assert.equal((await t.site.post('/api/v1/push/subscribe', { sub: tel })).status, 401);
  // one that only follows the booking's link goes with the person's file, address included
  await t.site.post('/api/public/push/subscribe', { sub: tel, tokens: [a.token] });
  await t.owner.post('/api/v1/appointments/' + a.appt.id + '/cancel', { notify: false });
  await t.rt.engine.run(eraseClient, { id: a.appt.clientId }, { actor: { t: 'system', id: 'test' }, caps: new Set(Object.keys(CAPS)) });
  assert.equal(t.s().pushSubs.size, 0);
  assert.equal((await kept()).length, 0);
});

test('a team phone stops ringing once its access is withdrawn, and rings again once turned on anew', async () => {
  const t = await setup();
  const boss = [...t.s().staff.values()].find((x) => x.role === 'owner');
  const tel = phone('boss');
  assert.equal((await t.owner.post('/api/v1/push/subscribe', { sub: tel })).status, 200);
  assert.deepEqual((await t.owner.post('/api/v1/push/state', { endpoint: tel.endpoint })).json, { on: true });
  // signed out of everywhere, as by a password change
  t.clock.now += 60000;
  t.rt.engine.state.staff.get(boss.id).revokedAt = t.clock.now;
  await t.book('Yanis', '0612000091');
  assert.deepEqual(await t.due(), [], 'an access that was withdrawn hears nothing');
  t.clock.now += 60000;
  assert.equal((await t.owner.post('/api/auth/login', { email: DEMO.email, password: DEMO.password })).status, 200);
  assert.deepEqual((await t.owner.post('/api/v1/push/state', { endpoint: tel.endpoint })).json, { on: false });
  assert.equal((await t.owner.post('/api/v1/push/subscribe', { sub: tel })).status, 200);
  assert.deepEqual((await t.owner.post('/api/v1/push/state', { endpoint: tel.endpoint })).json, { on: true });
  assert.equal(t.s().pushSubs.size, 1);
});

test('the key is one and the same, and only its public half leaves', async () => {
  const t = await setup();
  const k = (await t.site.get('/api/public/push')).json;
  assert.deepEqual(Object.keys(k), ['key']);
  assert.equal(Buffer.from(k.key, 'base64url').length, 65);
  assert.equal((await t.site.get('/api/public/push')).json.key, k.key);
});
