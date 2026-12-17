// The waiting list from the client's side: joining from the site, the links of its mails, and the place offered as soon
// as someone frees it (http/app.js wakes the list after the request that freed it, without waiting for the tick).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { testRuntime, browser } from './client.js';
import { at, DAY } from '../helpers.js';
import { addDays } from '../../shared/dates.js';
import { signLink } from '../../server/auth/session.js';
import { CAPS } from '../../server/domain/permissions.js';
import { updateSettings } from '../../server/commands/shop.js';
import * as A from '../../server/commands/agenda.js';

const clock = { now: at(DAY, 10) };
const SYS = { actor: { t: 'system', id: 'test' }, caps: new Set(Object.keys(CAPS)) };
let rt, owner, day, blocks, cut;
const settle = async (ok) => { for (let i = 0; i < 50 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); };

before(async () => {
  rt = await testRuntime({ clock: () => clock.now });
  const s = rt.engine.state;
  const o = [...s.staff.values()].find((x) => x.role === 'owner');
  owner = { actor: { t: 'staff', id: o.id }, caps: new Set(Object.keys(CAPS)) };
  await rt.engine.run(updateSettings, { booking: { contact: 'email', waitlist: true } }, SYS);
  cut = [...s.services.values()].find((x) => x.active && x.online !== false && !x.pack && x.dur === 30) || [...s.services.values()].find((x) => x.active && !x.pack);
  // a Thursday with every chair taken
  day = addDays(DAY, 2);
  blocks = [];
  for (const st of s.staff.values()) {
    if (!st.active || !st.chair) continue;
    const r = await rt.engine.run(A.addBlock, { staffId: st.id, day, start: 420, end: 1320, label: 'Formation' }, SYS).catch(() => null);
    if (r) blocks.push(...r.ids);
  }
});

test('from the site to the place: join, see it, get it offered at once, give it back, leave', async () => {
  const site = browser(rt);
  const bad = await site.post('/api/public/waitlist', { day, staffId: 'any', serviceId: cut.id, first: 'Rayan', phone: '0639981201' });
  assert.equal(bad.status, 400, 'this salon writes by e-mail: the address is asked');
  const j = await site.post('/api/public/waitlist', { day, staffId: 'any', serviceId: cut.id, first: 'Rayan', email: 'rayan.wl@exemple.fr', window: 'day' });
  assert.ok(j.status === 200 || j.status === 201, JSON.stringify(j.json));
  assert.ok(j.json.token && j.json.id, 'his own link to the entry');
  assert.equal(j.json.mail, undefined, 'the message id stays on the server');
  assert.equal(j.json.to, 'r•••@exemple.fr');
  // the same address again: no link to someone else's entry
  const again = await browser(rt).post('/api/public/waitlist', { day, staffId: 'any', serviceId: cut.id, first: 'Rayan', email: 'rayan.wl@exemple.fr' });
  assert.deepEqual([again.json.already, again.json.token], [true, undefined]);

  const view = await site.get('/api/public/waitlist/' + encodeURIComponent(j.json.token));
  assert.equal(view.status, 200);
  assert.equal(view.json.status, 'waiting');
  assert.match(view.json.when, /^jeudi 5 novembre$/);
  assert.equal((await site.get('/api/public/waitlist/' + j.json.id + '.forged')).status, 404);

  // the salon takes a block off: the list hears of it with that request, not at the next tick
  const free = blocks.find((b) => { const x = rt.engine.state.blocks.get(b); return x && x.start <= 600 && x.start + x.dur >= 660; }) || blocks[0];
  await rt.engine.run(A.removeBlock, { id: free }, owner);
  assert.equal(rt.wake.due, true);
  await site.get('/api/public/waitlist/' + encodeURIComponent(j.json.token));
  const w = () => rt.engine.state.waitlist.get(j.json.id);
  await settle(() => w().status === 'offered');
  assert.equal(w().status, 'offered');
  const mail = [...rt.engine.state.messages.values()].find((m) => m.template === 'waitlist' && m.channel === 'email');
  assert.ok(mail, 'the offer leaves by e-mail');
  await settle(() => rt.engine.state.messages.get(mail.id).status !== 'queued');
  assert.notEqual(rt.engine.state.messages.get(mail.id).status, 'queued', 'sent at once, not at the next tick');

  const offer = signLink(rt.secret, 'offer', j.json.id);
  const o = await site.get('/api/public/offers/' + encodeURIComponent(offer));
  assert.equal(o.status, 200, JSON.stringify(o.json));
  assert.equal(o.json.mode, 'hold');
  assert.equal(o.json.email, 'rayan.wl@exemple.fr');
  assert.ok(o.json.holdId && rt.engine.state.holds.has(o.json.holdId));

  // « Je ne peux pas »: he stays on the list, the place is free again (and never offered to him twice)
  const d = await site.post('/api/public/offers/' + encodeURIComponent(offer) + '/decline');
  assert.equal(d.status, 200);
  assert.equal(w().status, 'waiting');
  assert.equal(rt.engine.state.holds.has(o.json.holdId), false);
  const gone = await site.get('/api/public/offers/' + encodeURIComponent(offer));
  assert.equal(gone.status, 410);
  assert.match(gone.json.error.message || gone.json.message || JSON.stringify(gone.json), /Tu restes sur la liste/);

  const l = await site.post('/api/public/waitlist/' + encodeURIComponent(j.json.token) + '/leave');
  assert.equal(l.status, 200);
  assert.equal(w().status, 'removed');
  const after = await site.get('/api/public/offers/' + encodeURIComponent(offer));
  assert.equal(after.status, 410);
});
