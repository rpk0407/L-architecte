// The waiting list (commands/waitlist.js): who gets a freed place, kept or open, by e-mail, and how an entry ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { salon, at, DAY, rejects } from '../helpers.js';
import * as A from '../../server/commands/agenda.js';
import { tick } from '../../server/commands/system.js';
import { updateSettings } from '../../server/commands/shop.js';
import { MAX_OFFERS, OFFER_MIN, runOffers } from '../../server/commands/waitlist.js';
import { addDays } from '../../shared/dates.js';

const LINKS = { offerLink: (id) => 'https://salon.test/?offre=' + id, waitLink: (id) => 'https://salon.test/?attente=' + id, linkFor: (a) => 'https://salon.test/r/' + a.code };
const LATER = addDays(DAY, 2); // a Thursday, far enough for a kept place
const S = (t) => t.engine.state;
const entries = (t) => [...S(t).waitlist.values()];
const held = (t) => [...S(t).holds.values()].filter((h) => h.by === 'waitlist' && h.exp > t.clock.now);
const mails = (t, tpl) => [...S(t).messages.values()].filter((m) => m.channel === 'email' && (!tpl || m.template === tpl));
const site = (t) => ({ ...t.asClient, meta: { ...t.asClient.meta, ...LINKS } });
const sys = (t) => ({ ...t.sys, meta: LINKS });
const run = (t) => t.engine.run(tick, {}, sys(t));

/** A salon that books by e-mail, with both barbers busy all day on `day` (a block each), so the site lets people wait. */
async function full(day = LATER, o = {}) {
  const t = await salon(o);
  await t.engine.run(updateSettings, { booking: { contact: 'email', waitlist: true } }, t.asOwner());
  const blocks = {};
  for (const name of ['Ali', 'Ben']) blocks[name] = (await t.engine.run(A.addBlock, { staffId: t.ids[name], day, start: 540, dur: 570, label: 'Formation' }, t.asOwner())).id;
  return { t, blocks };
}
const join = (t, first, email, x = {}) => t.engine.run(A.addWait, { day: LATER, staffId: 'any', serviceId: t.ids.cut, first, email, ...x }, site(t));
/** Frees Ali's day except [from, to) left open (the block comes off, two shorter ones go back on). */
async function freeAli(t, blocks, day, from, to) {
  await t.engine.run(A.removeBlock, { id: blocks.Ali }, t.asOwner());
  if (from > 540) await t.engine.run(A.addBlock, { staffId: t.ids.Ali, day, start: 540, dur: from - 540 }, t.asOwner());
  if (to < 1110) await t.engine.run(A.addBlock, { staffId: t.ids.Ali, day, start: to, dur: 1110 - to }, t.asOwner());
}

test('joining by e-mail in a salon that books by e-mail: the address is asked, « c’est noté » leaves with the way off', async () => {
  const { t } = await full();
  await rejects(t.engine.run(A.addWait, { day: LATER, staffId: 'any', serviceId: t.ids.cut, first: 'Rayan', phone: '0639981201' }, site(t)), 'invalid');
  const r = await join(t, 'rayan', 'Rayan@Exemple.fr', { window: 'apres-midi' });
  const w = S(t).waitlist.get(r.id);
  assert.deepEqual([w.first, w.email, w.from, w.to, w.status, w.src], ['Rayan', 'rayan@exemple.fr', 720, 960, 'waiting', 'site']);
  assert.equal(r.window, 'apres-midi');
  const m = mails(t, 'waitlistJoined')[0];
  assert.ok(m && m.to === 'rayan@exemple.fr' && m.id === r.mail);
  assert.match(m.body, /liste d’attente pour jeudi 5 novembre, l’après-midi, avec n’importe quel barbier \(Coupe\)/);
  assert.match(m.body, /\?attente=/);
  // the same address for the same day: nothing new, not even a second mail
  const again = await join(t, 'Rayan', 'rayan@exemple.fr');
  assert.equal(again.already, true);
  assert.equal(entries(t).length, 1);
  assert.equal(mails(t, 'waitlistJoined').length, 1);
  // the address stays out of the chained event (pii)
  const ev = (await t.store.read(0)).events.find((e) => e.type === 'waitlist.added');
  const { pii, ...chained } = ev;
  assert.ok(!JSON.stringify(chained).includes('exemple.fr'));
  assert.equal(pii.email, 'rayan@exemple.fr');
});

test('a place still free that suits: the site says take it, it does not put him on a list', async () => {
  const { t, blocks } = await full();
  await freeAli(t, blocks, LATER, 600, 630);
  const e = await rejects(join(t, 'Rayan', 'rayan@exemple.fr'), 'free_now');
  assert.equal(e.extra.start, 600);
  // outside his moment of the day, the free 10 h does not count
  await join(t, 'Rayan', 'rayan@exemple.fr', { window: 'apres-midi' });
  // the counter may add anyone
  await t.engine.run(A.addWait, { day: LATER, staffId: 'any', serviceId: t.ids.cut, first: 'Nadia', phone: '0639981202' }, t.asOwner());
  assert.equal(entries(t).length, 2);
});

test('one freed place, two people waiting: kept for the first only, never offered twice in the same pass', async () => {
  const { t, blocks } = await full();
  const w1 = await join(t, 'Rayan', 'rayan@exemple.fr');
  t.clock.now += 60000;
  const w2 = await join(t, 'Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 630);
  await run(t);
  const [a, b] = [S(t).waitlist.get(w1.id), S(t).waitlist.get(w2.id)];
  assert.equal(a.status, 'offered');
  assert.equal(b.status, 'waiting', 'the second one waits: the place is kept for the first');
  assert.equal(a.offer.open, undefined);
  assert.deepEqual([a.offer.staffId, a.offer.start, a.offer.exp], [t.ids.Ali, 600, t.clock.now + OFFER_MIN * 60000]);
  assert.equal(held(t).length, 1);
  const m = mails(t, 'waitlist');
  assert.equal(m.length, 1);
  assert.equal(m[0].to, 'rayan@exemple.fr');
  assert.match(m[0].mail.subject, /^Une place pour toi jeu\. 5 nov\. à 10/);
  assert.match(m[0].body, /gardée pour toi jusqu’à/);
  assert.equal(m[0].mail.cta.url, 'https://salon.test/?offre=' + w1.id);
  // nobody gets a text here: the salon books by e-mail
  assert.equal([...S(t).messages.values()].filter((x) => x.channel === 'sms').length, 0);
});

test('two places freed at once go to two people, never the same place to both', async () => {
  const { t, blocks } = await full();
  await join(t, 'Rayan', 'rayan@exemple.fr');
  await join(t, 'Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 660);
  await run(t);
  const offers = entries(t).map((w) => w.offer && w.offer.start);
  assert.deepEqual(offers.sort(), [600, 630]);
  assert.equal(held(t).length, 2);
});

test('an offer nobody answers passes to the next person, and the place is never kept again for the same one', async () => {
  const { t, blocks } = await full();
  const w1 = await join(t, 'Rayan', 'rayan@exemple.fr');
  t.clock.now += 60000;
  const w2 = await join(t, 'Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 630);
  await run(t);
  t.clock.now += (OFFER_MIN + 1) * 60000;
  await run(t);
  assert.equal(S(t).waitlist.get(w1.id).status, 'waiting');
  assert.equal(S(t).waitlist.get(w2.id).status, 'offered', 'the next one has it now');
  assert.equal(held(t).length, 1);
  t.clock.now += (OFFER_MIN + 1) * 60000;
  await run(t);
  t.clock.now += (OFFER_MIN + 1) * 60000;
  await run(t);
  // both were told: the place stays open to everyone on the site, kept for nobody
  assert.deepEqual(entries(t).map((w) => w.status), ['waiting', 'waiting']);
  assert.equal(held(t).length, 0);
  assert.equal(mails(t, 'waitlist').length, 2);
});

test('after ' + MAX_OFFERS + ' offers left unanswered the entry ends: no mail every hour', async () => {
  const { t, blocks } = await full();
  const w = await join(t, 'Rayan', 'rayan@exemple.fr');
  await freeAli(t, blocks, LATER, 540, 1110);
  for (let i = 0; i < MAX_OFFERS + 2; i++) { await run(t); t.clock.now += (OFFER_MIN + 1) * 60000; }
  await run(t);
  const e = S(t).waitlist.get(w.id);
  assert.equal(e.status, 'expired');
  assert.equal(e.offers, MAX_OFFERS);
  assert.equal(new Set(e.tried).size, MAX_OFFERS, 'a different place each time');
  assert.equal(mails(t, 'waitlist').length, MAX_OFFERS);
  assert.equal(held(t).length, 0);
});

test('« Je ne peux pas »: the place goes to the next person at once, he stays on the list', async () => {
  const { t, blocks } = await full();
  const w1 = await join(t, 'Rayan', 'rayan@exemple.fr');
  t.clock.now += 60000;
  const w2 = await join(t, 'Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 630);
  await run(t);
  await t.engine.run(A.declineOffer, { id: w1.id }, site(t));
  assert.equal(S(t).waitlist.get(w1.id).status, 'waiting');
  assert.equal(held(t).length, 0);
  const r = await t.engine.run(A.offerWaitlist, {}, sys(t));
  assert.equal(r.offered, 1);
  assert.equal(S(t).waitlist.get(w2.id).status, 'offered');
  assert.equal(S(t).waitlist.get(w2.id).offer.start, 600);
  assert.equal(r.ids.length, 1, 'the mail id, for the caller to send now');
});

test('taking the kept place books it and ends the entry; leaving the list gives the place back', async () => {
  const { t, blocks } = await full();
  const w1 = await join(t, 'Rayan', 'rayan@exemple.fr');
  t.clock.now += 60000;
  const w2 = await join(t, 'Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 660);
  await run(t);
  const o1 = S(t).waitlist.get(w1.id).offer;
  const b = await t.engine.run(A.bookOnline, { serviceIds: [t.ids.cut], staffId: o1.staffId, day: LATER, start: o1.start, holdId: o1.holdId, first: 'Rayan', email: 'rayan@exemple.fr', sms: false }, site(t));
  const e1 = S(t).waitlist.get(w1.id);
  assert.deepEqual([e1.status, e1.apptId, e1.via], ['booked', b.id, 'offer']);
  // the second leaves from her mail: the place kept for her is free again
  assert.equal(S(t).waitlist.get(w2.id).status, 'offered');
  await t.engine.run(A.leaveWait, { id: w2.id }, site(t));
  assert.equal(S(t).waitlist.get(w2.id).status, 'removed');
  assert.equal(held(t).length, 0);
});

test('a booking of his own that day, without the offer, ends his entry too', async () => {
  const { t, blocks } = await full();
  const w = await join(t, 'Rayan', 'rayan@exemple.fr', { window: 'matin' });
  await freeAli(t, blocks, LATER, 900, 960);
  await t.engine.run(A.bookOnline, { serviceIds: [t.ids.cut], staffId: t.ids.Ali, day: LATER, start: 900, first: 'Rayan', email: 'RAYAN@exemple.fr', sms: false }, site(t));
  const e = S(t).waitlist.get(w.id);
  assert.deepEqual([e.status, e.via], ['booked', 'self']);
});

test('a place soon (under 3 h): open to everyone waiting for it, the first to book has it, nothing kept', async () => {
  const { t, blocks } = await full(DAY, { hour: 9 });
  const j = (first, email) => t.engine.run(A.addWait, { day: DAY, staffId: 'any', serviceId: t.ids.cut, first, email }, site(t));
  const w1 = await j('Rayan', 'rayan@exemple.fr');
  const w2 = await j('Nadia', 'nadia@exemple.fr');
  await freeAli(t, blocks, DAY, 660, 690);
  await run(t);
  assert.deepEqual(entries(t).map((w) => [w.status, w.offer.open, w.offer.start]), [['offered', true, 660], ['offered', true, 660]]);
  assert.equal(held(t).length, 0, 'an open place is kept for nobody');
  const m = mails(t, 'waitlist');
  assert.equal(m.length, 2);
  assert.match(m[0].mail.subject, /^Place libre/);
  assert.match(m[0].body, /la première qui la prend l’a/);
  // Nadia books it first: Rayan's offer is over at the next pass, he stays on the list
  await t.engine.run(A.bookOnline, { serviceIds: [t.ids.cut], staffId: t.ids.Ali, day: DAY, start: 660, first: 'Nadia', email: 'nadia@exemple.fr', sms: false }, site(t));
  assert.deepEqual([S(t).waitlist.get(w2.id).status, S(t).waitlist.get(w2.id).via], ['booked', 'offer']);
  await run(t);
  assert.equal(S(t).waitlist.get(w1.id).status, 'waiting');
});

test('never a place that starts in less than 30 minutes, never at night, and a day gone ends the entry', async () => {
  const { t, blocks } = await full(DAY, { hour: 9 });
  const w = await t.engine.run(A.addWait, { day: DAY, staffId: 'any', serviceId: t.ids.cut, first: 'Rayan', email: 'rayan@exemple.fr' }, site(t));
  t.clock.now = at(DAY, 11, 5);
  await freeAli(t, blocks, DAY, 690, 720);
  await run(t);
  assert.equal(S(t).waitlist.get(w.id).status, 'waiting', 'at 11 h 05, 11 h 30 is too close to come');
  // a later day, at night: nothing leaves until the morning
  const { t: n, blocks: nb } = await full(LATER, { hour: 10 });
  const wn = await join(n, 'Rayan', 'rayan@exemple.fr');
  n.clock.now = at(DAY, 21);
  await freeAli(n, nb, LATER, 600, 630);
  await run(n);
  assert.equal(S(n).waitlist.get(wn.id).status, 'waiting');
  n.clock.now = at(addDays(DAY, 1), 8, 5);
  await run(n);
  assert.equal(S(n).waitlist.get(wn.id).status, 'offered');
  // his day goes by
  n.clock.now = at(addDays(LATER, 1), 9);
  await run(n);
  assert.equal(S(n).waitlist.get(wn.id).status, 'expired');
  assert.equal(held(n).length, 0);
});

test('runOffers alone does nothing when the list is off', async () => {
  const { t, blocks } = await full();
  await join(t, 'Rayan', 'rayan@exemple.fr');
  await freeAli(t, blocks, LATER, 600, 630);
  await t.engine.run(updateSettings, { booking: { waitlist: false } }, t.asOwner());
  const r = await t.engine.run({ run: (s, _i, ctx) => runOffers(s, ctx) }, {}, sys(t));
  assert.deepEqual(r, { ids: [], offered: 0, changed: 0 });
});
