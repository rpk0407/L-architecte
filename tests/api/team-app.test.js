// The team's own app, end to end: what rings whose phone beside the bookings (client arrived, walk-in, absences, hours,
// the morning), never one's own act, each person's switches, his manifest and icon, and who is ready.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { existsSync } from 'node:fs';
import { testRuntime, browser } from './client.js';
import { at } from '../helpers.js';
import { addDays } from '../../shared/dates.js';
import { DEMO } from '../../server/domain/seed.js';
import { dispatchPush } from '../../server/http/push-dispatch.js';
import { COLORS } from '../../server/commands/common.js';

const DAY = '2026-11-03'; // a Tuesday
const phone = (n) => {
  const e = createECDH('prime256v1'); e.generateKeys();
  return { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: Buffer.alloc(16, n.length).toString('base64url') } };
};
const settle = () => new Promise((r) => setTimeout(r, 60));

/** The salon at 8 o'clock, the owner signed in, and JKut's own linked phone with its alerts on. */
async function setup() {
  const clock = { now: at(DAY, 7, 0) };
  const rt = await testRuntime({ clock: () => clock.now });
  rt.pushFetch = async () => new Response(null, { status: 201 });
  const s = () => rt.engine.state;
  const staff = (name) => [...s().staff.values()].find((x) => x.name === name);
  const boss = [...s().staff.values()].find((x) => x.role === 'owner');
  const jkut = staff('JKut');
  const owner = browser(rt);
  assert.equal((await owner.post('/api/auth/login', { email: DEMO.email, password: DEMO.password })).status, 200);
  const link = await owner.post('/api/v1/staff/' + jkut.id + '/phone-link');
  assert.equal(link.status, 200, JSON.stringify(link.json));
  const barber = browser(rt);
  assert.equal((await barber.post('/api/auth/link', { token: link.json.url.split('/').pop(), name: 'iPhone de JKut' })).status, 200);
  assert.equal((await barber.post('/api/auth/pin', { staffId: jkut.id, pin: DEMO.pins.JKut })).status, 200);
  // the phones were turned on a while ago: what happens from 8 o'clock is news
  assert.equal((await barber.post('/api/v1/push/subscribe', { sub: phone('jkut') })).status, 200);
  assert.equal((await owner.post('/api/v1/push/subscribe', { sub: phone('patron') })).status, 200);
  clock.now = at(DAY, 8, 0);
  const seen = new Set();
  /** what left since last asked, as « who kind », the salon's demo bookings aside */
  const rang = async () => {
    await settle();
    await dispatchPush(rt, {});
    const out = [];
    for (const k of s().pushSent.keys()) {
      if (seen.has(k)) continue;
      seen.add(k);
      const [subId, kind] = k.split(':');
      const sub = s().pushSubs.get(subId);
      if (sub) out.push(s().staff.get(sub.staffId).name + ' ' + kind);
    }
    return out.sort();
  };
  // today's bookings of the demo ring nobody: JKut's are taken for real ones, one of them from the old site's import
  const today = [...s().appts.values()].filter((a) => a.day === DAY && a.staffId === jkut.id).sort((a, b) => a.start - b.start);
  today.forEach((a, i) => { a.demo = false; a.legacy = i === 0; });
  await rang();
  const sv = [...s().services.values()].find((x) => x.slug === 'cl') || [...s().services.values()][0];
  return { rt, s, clock, owner, barber, jkut, boss, staff, rang, sv };
}

/** Today's next appointment of this chair that has not started. */
const nextOf = (t, st) => [...t.s().appts.values()].filter((a) => a.staffId === st.id && a.day === DAY && a.status === 'booked').sort((a, b) => a.start - b.start);
const arrive = (who, a) => who.post('/api/v1/appointments/' + a.id + '/status', { status: 'arrived' });

test('« ton client est là » rings his barber, never for what he did himself, and can be switched off', async () => {
  const t = await setup();
  const [first, second, third] = nextOf(t, t.jkut);
  assert.ok(third, 'the demo day has three bookings for JKut');
  t.clock.now = at(DAY, 0, 0) + first.start * 60000;
  await t.rang();
  assert.equal((await arrive(t.owner, first)).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-in']);
  assert.equal((await arrive(t.barber, second)).status, 200);
  assert.deepEqual(await t.rang(), [], 'he said it himself');
  assert.equal((await t.barber.patch('/api/v1/prefs', { pings: { arrival: false, planning: true, brief: true } })).status, 200);
  assert.equal((await arrive(t.owner, third)).status, 200);
  assert.deepEqual(await t.rang(), []);
});

test('a walk-in waiting for him rings him, once', async () => {
  const t = await setup();
  const r = await t.owner.post('/api/v1/queue', { name: 'Malik Essai', serviceId: t.sv.id, staffId: t.jkut.id });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(await t.rang(), ['JKut st-wq']);
  assert.deepEqual(await t.rang(), []);
});

test('absences: asked, those who run the team hear it; answered, he hears the answer', async () => {
  const t = await setup();
  const ask = (from) => t.barber.post('/api/v1/timeoff', { staffId: t.jkut.id, from, to: from, reason: 'Congé' });
  const a = await ask(addDays(DAY, 20));
  assert.equal(a.status, 200, JSON.stringify(a.json));
  assert.deepEqual(await t.rang(), ['Le gérant st-abq']);
  assert.equal((await t.owner.post('/api/v1/timeoff/' + a.json.id + '/approve', {})).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-abok']);
  const b = await ask(addDays(DAY, 30));
  await t.rang();
  assert.equal((await t.owner.post('/api/v1/timeoff/' + b.json.id + '/refuse', {})).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-abx']);
  // one the owner posts for him, and one the owner posts for himself
  assert.equal((await t.owner.post('/api/v1/timeoff', { staffId: t.jkut.id, from: addDays(DAY, 40), to: addDays(DAY, 41), reason: 'Congé' })).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-abok']);
});

test('special hours set by someone else ring the barber', async () => {
  const t = await setup();
  const r = await t.owner.post('/api/v1/staff/' + t.jkut.id + '/special', { from: addDays(DAY, 7), to: addDays(DAY, 8), startMin: 600, endMin: 1050 });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(await t.rang(), ['JKut st-sh']);
  assert.deepEqual(await t.rang(), []);
});

test('the morning: once, an hour before his first client, on his own day', async () => {
  const t = await setup();
  const first = nextOf(t, t.jkut)[0];
  const at1 = Math.max(first.start - 60, 450);
  t.clock.now = at(DAY, 0, 0) + (at1 - 1) * 60000;
  assert.ok(!(await t.rang()).includes('JKut st-day'), 'not before its hour');
  t.clock.now += 60000;
  assert.ok((await t.rang()).includes('JKut st-day'));
  t.clock.now += 5 * 60000;
  assert.ok(!(await t.rang()).includes('JKut st-day'), 'once');
});

test('the morning can be switched off', async () => {
  const t = await setup();
  await t.barber.patch('/api/v1/prefs', { pings: { arrival: true, planning: true, brief: false } });
  t.clock.now = at(DAY, 0, 0) + (nextOf(t, t.jkut)[0].start - 30) * 60000;
  assert.ok(!(await t.rang()).includes('JKut st-day'));
});

test('his own app: name and colour in the manifest, nothing else let through, an icon for every colour', async () => {
  const t = await setup();
  const m = (await browser(t.rt).get('/api/public/team.webmanifest?n=Le%20Soldat&c=4ade80')).json;
  assert.deepEqual([m.id, m.start_url, m.short_name], ['/comptoir', '/comptoir', 'Le Soldat']);
  assert.ok(m.icons.every((i) => i.src.startsWith('/team/4ade80-')));
  const bad = (await browser(t.rt).get('/api/public/team.webmanifest?n=%3Cscript%3E%22&c=..%2F..%2Fx')).json;
  assert.equal(bad.short_name, 'script');
  assert.ok(bad.icons.every((i) => /^\/team-icon-/.test(i.src)));
  for (const c of COLORS) for (const size of [180, 192, 512]) assert.ok(existsSync(new URL('../../public/team/' + c.slice(1).toLowerCase() + '-' + size + '.png', import.meta.url)), c + ' ' + size);
});

test('who is ready: the gérant sees linked phones and alerts, never an address; a barber does not', async () => {
  const t = await setup();
  assert.equal((await t.barber.get('/api/v1/push/team')).status, 403);
  const r = await t.owner.get('/api/v1/push/team');
  assert.equal(r.status, 200);
  const jk = r.json.items.find((x) => x.name === 'JKut'), frank = r.json.items.find((x) => x.name === 'Frank');
  assert.deepEqual([jk.phones, jk.alerts, frank.phones, frank.alerts], [1, 1, 0, 0]);
  assert.doesNotMatch(r.text, /fcm\.googleapis|p256dh|endpoint/);
});

test('taken back by someone else: an absence removed, special hours lifted', async () => {
  const t = await setup();
  const off = await t.owner.post('/api/v1/timeoff', { staffId: t.jkut.id, from: addDays(DAY, 50), to: addDays(DAY, 50), reason: 'Congé' });
  const hours = await t.owner.post('/api/v1/staff/' + t.jkut.id + '/special', { from: addDays(DAY, 7), to: addDays(DAY, 8), startMin: 600, endMin: 1050 });
  assert.equal(hours.status, 200, JSON.stringify(hours.json));
  await t.rang();
  assert.equal((await t.owner.del('/api/v1/timeoff/' + off.json.id)).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-off']);
  const sid = t.s().staff.get(t.jkut.id).special[0].id;
  assert.equal((await t.owner.del('/api/v1/staff/' + t.jkut.id + '/special/' + sid)).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-usual']);
  assert.deepEqual(await t.rang(), []);
});

test('a walk-in for whoever is free rings the chairs at work, not the one on leave', async () => {
  const t = await setup();
  t.clock.now = at(DAY, 14, 0);
  await t.rang();
  assert.equal((await t.owner.post('/api/v1/queue', { name: 'Nora Essai', serviceId: t.sv.id, staffId: 'any' })).status, 200);
  assert.deepEqual(await t.rang(), ['JKut st-wq']);
  assert.equal((await t.owner.post('/api/v1/timeoff', { staffId: t.jkut.id, from: DAY, to: DAY, reason: 'Malade' })).status, 200);
  await t.rang();
  assert.equal((await t.owner.post('/api/v1/queue', { name: 'Sami Essai', serviceId: t.sv.id, staffId: 'any' })).status, 200);
  assert.deepEqual(await t.rang(), []);
});

test('a change of prefs keeps what it does not name; anything else is refused', async () => {
  const t = await setup();
  assert.equal((await t.barber.patch('/api/v1/prefs', { pings: { arrival: false, planning: true, brief: false } })).status, 200);
  assert.equal((await t.barber.patch('/api/v1/prefs', { notify: 'all' })).status, 200);
  assert.deepEqual((await t.barber.get('/api/v1/bootstrap')).json.me.prefs.pings, { arrival: false, planning: true, brief: false });
  assert.equal((await t.barber.patch('/api/v1/prefs', { pings: { arrival: 'yes', planning: true, brief: true } })).status, 400);
});

test('a link sent by message lasts 24 hours and still works once; the QR keeps its 10 minutes', async () => {
  const { rt, owner, jkut, clock } = await setup();
  const make = async (body) => (await owner.post('/api/v1/staff/' + jkut.id + '/phone-link', body)).json;
  const qr = await make({}), sent = await make({ send: true });
  assert.equal(qr.exp - clock.now, 10 * 60000);
  assert.equal(sent.exp - clock.now, 24 * 3600000);
  clock.now += 3 * 3600000;
  const use = (l) => browser(rt).post('/api/auth/link', { token: l.url.split('/').pop(), name: 'iPhone' });
  assert.equal((await use(qr)).status, 410);
  assert.equal((await use(sent)).status, 200);
  assert.equal((await use(sent)).status, 409);
});
