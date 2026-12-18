import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, sms } from './helper.js';

const D = '2026-12-15'; // a Tuesday: open 9h30–14h and 16h–19h30, batches of 12 at 9h45 and 11h, of 10 at 16h15 and 17h30
const ONE = { broche: { plan: { 2: [[585, 1]] } } }; // one chicken that day, out at 11h

test('an order from the site: priced by the server, confirmed by text, with a link only the server can make', async () => {
  const t = await shop();
  const r = await t.order({ lines: [{ k: 'entier', q: 1 }, { k: 'grenailles', q: 2 }, { k: 'entier', q: 1 }], note: 'Bien doré' });
  assert.equal(r.status, 200);
  assert.match(r.j.code, /^CQ-[A-Z0-9]{4}$/); assert.equal(r.j.total, 2 * 1890 + 2 * 300); assert.equal(r.j.status, 'todo');
  assert.equal(r.j.link, 'https://coq.test/commande.html?c=' + r.j.token);
  const o = t.s().orders.get(r.j.id);
  assert.deepEqual([o.name, o.phone, o.quarters, o.source, o.note], ['Camille', '+33612345678', 8, 'site', 'Bien doré']);
  const [m] = sms(t); assert.equal(m.kind, 'confirm'); assert.equal(m.to, '+33612345678'); assert.match(m.text, /Retrait aujourd’hui à 12h15/); assert.ok(m.text.includes(r.j.link));
  await t.tick(); assert.equal(sms(t)[0].status, 'sent');
});
test('a double tap or a lost answer never makes two orders', async () => {
  const t = await shop(), b = t.browser(), body = { lines: [{ k: 'demi', q: 1 }], day: D, slot: 735, name: 'Léo', phone: '0612345678' };
  const a = await b.post('/public/orders', body, { 'x-request-id': 'essai-1' }), c = await b.post('/public/orders', body, { 'x-request-id': 'essai-1' });
  assert.equal(a.j.id, c.j.id); assert.equal(t.s().orders.size, 1); assert.equal(sms(t).length, 1);
  const d = await b.post('/public/orders', body, { 'x-request-id': 'essai-2' }); assert.notEqual(d.j.id, a.j.id);
});
test('what the site refuses, and in which words', async () => {
  const t = await shop();
  const no = async (o, status, code) => { const r = await t.order(o); assert.deepEqual([r.status, r.error && r.error.code], [status, code], JSON.stringify(o) + ' → ' + JSON.stringify(r.j)); return r.error; };
  await no({ phone: '' }, 400, 'phone'); await no({ phone: '0612' }, 400, 'phone'); await no({ name: '  ' }, 400, 'name');
  await no({ lines: [] }, 400, 'invalid'); await no({ lines: [{ k: 'entier', q: 0 }] }, 400, 'invalid');
  await no({ lines: [{ k: 'homard', q: 1 }] }, 409, 'items');
  await no({ lines: [{ k: 'ratatouille', q: 1 }] }, 409, 'items');           // a dish of the window is not ordered online
  await no({ slot: 615 }, 409, 'past');                                        // 10h15: less than 20 minutes from now
  await no({ slot: 737 }, 409, 'slot'); await no({ slot: 900 }, 409, 'slot'); // not a slot; the afternoon break
  await no({ slot: 630 }, 409, 'stock');                                       // 10h30: the first chickens come out at 11h
  await no({ day: '2026-12-14' }, 409, 'day'); await no({ day: '2026-12-20' }, 409, 'day'); await no({ day: '2026-12-22' }, 409, 'day'); // past, a Sunday, too far
  await no({ lines: [{ k: 'grenailles', q: 11 }] }, 409, 'big');               // 10 of one article at most
  await no({ lines: [{ k: 'entier', q: 7 }] }, 409, 'big');                    // more than 6 chickens: call us
  const e = await no({ slot: 630 }, 409, 'stock'); assert.ok(e.extra.slots.some((x) => x.m === 735 && x.ok), 'a refusal carries the slots that still work');
  assert.equal(t.s().orders.size, 0);
  assert.equal((await t.order({ lines: [{ k: 'grenailles', q: 3 }], slot: 630 })).status, 200, 'no chicken, no wait for the spit');
});
test('the last chicken is promised once; a cancellation gives it back', async () => {
  const t = await shop({ settings: ONE });
  const a = await t.order(); assert.equal(a.status, 200);
  assert.equal((await t.order({ phone: '0711111111' })).error.code, 'stock');
  assert.equal((await t.order({ phone: '0711111111', lines: [{ k: 'decoupe', q: 1 }] })).error.code, 'stock');
  const days = (await t.site.post('/public/slots', { lines: [{ k: 'demi', q: 1 }] })).j.days;
  assert.equal(days[0].day, D); assert.ok(days[0].slots.every((x) => !x.ok)); assert.ok(days[1].slots.some((x) => x.ok));
  assert.equal((await t.owner.post('/v1/orders/' + a.j.id + '/cancel', { why: 'Rupture' })).status, 200);
  assert.equal((await t.order({ phone: '0711111111' })).status, 200);
  assert.match(sms(t).find((m) => m.kind === 'cancelled').text, /est annulée \(Rupture\)/);
});
test('a chicken sold over the counter is not promised any more, and a correction gives it back', async () => {
  const t = await shop({ settings: ONE, min: 665 });
  assert.equal((await t.owner.post('/v1/broche/counter', { q: 4 })).j.free, 0);
  assert.equal((await t.order()).error.code, 'stock');
  assert.equal((await t.owner.post('/v1/broche/counter', { q: -4 })).status, 200);
  assert.equal((await t.owner.post('/v1/broche/counter', { q: -4 })).error.code, 'zero');
  assert.equal((await t.order()).status, 200);
  const w = await t.owner.post('/v1/broche/counter', { q: 4 }); assert.equal(w.status, 200); assert.match(w.j.warn, /plus de poulet libre/);
  const b = (await t.owner.get('/v1/board')).j; assert.equal(b.broche.unmet, 4); assert.ok(b.tasks.some((x) => x.key === 'short:' + D && x.level === 'alert'));
});
test('the counter’s share of a batch stays out of the orders’ reach', async () => {
  const t = await shop({ settings: { broche: { plan: { 2: [[585, 3]] }, walkin: 2 } } });
  assert.equal((await t.order()).status, 200);
  assert.equal((await t.order({ phone: '0711111111' })).error.code, 'stock');
});
test('a cancelled batch: the orders it carried are flagged, and a new batch clears the alert', async () => {
  const t = await shop({ settings: { broche: { plan: { 2: [[585, 2], [660, 2]] } } } });
  for (const [phone, slot] of [['0711111111', 720], ['0711111112', 780], ['0711111113', 780]]) assert.equal((await t.order({ phone, slot })).status, 200);
  let b = (await t.owner.get('/v1/board')).j; const second = b.broche.batches[1];
  assert.equal((await t.owner.post('/v1/broche/batches/' + second.id + '/cancel', {})).status, 200);
  b = (await t.owner.get('/v1/board')).j; assert.equal(b.broche.unmet, 4); assert.equal(b.orders.filter((o) => o.short).length, 1);
  assert.equal((await t.owner.post('/v1/broche/batches', { n: 4 })).status, 200);       // launched now, 10h: out at 11h15
  b = (await t.owner.get('/v1/board')).j; assert.equal(b.broche.unmet, 0); assert.equal(b.orders.filter((o) => o.short).length, 0);
});
test('a slot is full at its count for the site; the counter may still add to it', async () => {
  const t = await shop({ settings: { orders: { perSlot: 2 } } });
  assert.equal((await t.order({ phone: '0711111111' })).status, 200); assert.equal((await t.order({ phone: '0711111112' })).status, 200);
  assert.equal((await t.order({ phone: '0711111113' })).error.code, 'full');
  const r = await t.owner.post('/v1/orders', { lines: [{ k: 'demi', q: 1 }], day: D, slot: 735, name: 'martin', source: 'comptoir' });
  assert.equal(r.status, 200); assert.equal(t.s().orders.get(r.j.id).name, 'Martin'); assert.equal(sms(t).filter((m) => m.ref === r.j.id).length, 0);
});
test('a big order waits for the team’s yes, and is refused politely', async () => {
  const t = await shop();
  const a = await t.order({ lines: [{ k: 'entier', q: 4 }] }); assert.equal(a.j.status, 'pending');
  assert.equal(sms(t)[0].kind, 'pending');
  assert.equal((await t.order({ phone: '0711111111', lines: [{ k: 'entier', q: 6 }], slot: 750 })).j.status, 'pending');
  let b = (await t.owner.get('/v1/board')).j; assert.equal(b.tasks[0].key, 'pending'); assert.equal(b.tasks[0].ids.length, 2);
  assert.equal((await t.owner.post('/v1/orders/' + a.j.id + '/accept')).status, 200);
  assert.equal(t.s().orders.get(a.j.id).status, 'todo'); assert.ok(sms(t).some((m) => m.kind === 'accepted'));
  assert.equal((await t.owner.post('/v1/orders/' + a.j.id + '/accept')).error.code, 'state');
  const other = [...t.s().orders.values()].find((o) => o.status === 'pending');
  await t.owner.post('/v1/orders/' + other.id + '/cancel', { why: 'Broche complète' });
  assert.match(sms(t).find((m) => m.kind === 'refused').text, /on ne peut pas honorer votre commande aujourd’hui à 12h30 \(Broche complète\)/);
});
test('a number that did not come three times, or that a manager blocked, must call', async () => {
  const t = await shop();
  for (const slot of [630, 645, 660]) { const r = await t.order({ lines: [{ k: 'grenailles', q: 1 }], slot }); assert.equal(r.status, 200, JSON.stringify(r.j)); }
  t.at(D, 800); await t.tick();
  const c = [...t.s().clients.values()][0]; assert.equal(c.noShows, 3);
  assert.deepEqual([(await t.order({ slot: 825 })).status, (await t.order({ slot: 825 })).error.code], [403, 'call']);
  assert.equal((await t.owner.post('/v1/clients/' + c.id + '/flag', { forgive: true })).status, 200);
  assert.equal((await t.order({ slot: 825 })).status, 200);
  await t.owner.post('/v1/clients/' + c.id + '/flag', { blocked: true });
  assert.equal((await t.order({ slot: 825 })).error.code, 'call');
  assert.equal((await t.owner.post('/v1/orders', { lines: [{ k: 'demi', q: 1 }], day: D, slot: 825, name: 'Camille', phone: '0612345678' })).status, 200, 'the team can still take it');
});
test('the client’s own link: see, move, cancel, until 30 minutes before', async () => {
  const t = await shop(), r = (await t.order()).j, c = t.browser();
  assert.equal((await c.get('/public/orders/' + r.code + '.0000000000000000dead')).status, 404);
  assert.equal((await c.get('/public/orders/' + r.code)).status, 404);
  const v = (await c.get('/public/orders/' + r.token)).j;
  assert.deepEqual([v.order.code, v.order.status, v.order.mayChange, v.order.slot], [r.code, 'todo', true, 735]); assert.equal(v.order.phone, undefined);
  assert.ok(v.days[0].slots.find((x) => x.m === 735).ok, 'its own slot stays free for itself');
  const m = await c.post('/public/orders/' + r.token + '/move', { day: '2026-12-16', slot: 990 });
  assert.equal(m.status, 200); assert.deepEqual([t.s().orders.get(r.id).day, t.s().orders.get(r.id).slot], ['2026-12-16', 990]);
  assert.match(sms(t).find((x) => x.kind === 'moved').text, /déplacé demain à 16h30/);
  assert.equal((await c.post('/public/orders/' + r.token + '/move', { day: '2026-12-16', slot: 900 })).error.code, 'slot');
  t.at('2026-12-16', 965);                                                        // 25 minutes before
  assert.equal((await c.post('/public/orders/' + r.token + '/cancel')).error.code, 'late');
  assert.equal((await c.get('/public/orders/' + r.token)).j.order.mayChange, false);
  t.at('2026-12-16', 900);
  assert.equal((await c.post('/public/orders/' + r.token + '/cancel')).status, 200); assert.equal((await c.post('/public/orders/' + r.token + '/cancel')).status, 200);
  const o = t.s().orders.get(r.id); assert.deepEqual([o.status, o.cancel.by], ['cancelled', 'client']);
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'gone'), 'the team sees it');
  assert.equal((await c.post('/public/orders/' + r.token + '/move', { day: '2026-12-16', slot: 1005 })).error.code, 'state');
});
test('at the counter: ready, handed over with the means of payment, a wrong tap undone', async () => {
  const t = await shop({ min: 700 }), id = (await t.order()).j.id, go = (verb, body) => t.owner.post('/v1/orders/' + id + '/' + verb, body);
  assert.equal((await go('noshow')).error.code, 'early');
  assert.equal((await go('ready')).status, 200); assert.equal(sms(t).filter((m) => m.kind === 'ready').length, 0, '“prête” texts are off by default');
  assert.equal((await go('done', { pay: 'bitcoin' })).status, 400);
  assert.deepEqual((await go('done', { pay: 'cb' })).j, { ok: true, total: 1890 });
  let f = (await t.owner.get('/v1/board')).j.figures; assert.deepEqual([f.done, f.revenue, f.pay.cb, f.handed], [1, 1890, 1890, 4]);
  assert.equal((await go('revert')).j.status, 'ready'); assert.equal((await go('revert')).j.status, 'todo'); assert.equal((await go('revert')).error.code, 'state');
  f = (await t.owner.get('/v1/board')).j.figures; assert.deepEqual([f.done, f.revenue, f.expected], [0, 0, 1890]);
  const c = [...t.s().clients.values()][0]; assert.deepEqual([c.orders, c.spent], [1, 0], 'the client’s card follows the undo');
  t.at(D, 760); assert.equal((await go('noshow')).status, 200); assert.equal([...t.s().clients.values()][0].noShows, 1);
  assert.equal((await go('done', { pay: 'especes' })).status, 200, 'they came after all');
  const c2 = [...t.s().clients.values()][0]; assert.deepEqual([c2.noShows, c2.orders, c2.spent], [0, 1, 1890]);
});
test('an order for tomorrow cannot be handed over today', async () => {
  const t = await shop(), id = (await t.order({ day: '2026-12-16' })).j.id;
  assert.equal((await t.owner.post('/v1/orders/' + id + '/done', {})).error.code, 'early');
});
test('changing an order on the phone: the chickens are checked again, and the manager may force', async () => {
  const t = await shop({ settings: { broche: { plan: { 2: [[585, 2]] } } } });
  const id = (await t.order()).j.id, edit = (b) => t.owner.post('/v1/orders/' + id + '/edit', b);
  assert.equal((await edit({ lines: [{ k: 'entier', q: 2 }, { k: 'legumes', q: 1 }] })).status, 200);
  assert.deepEqual([t.s().orders.get(id).total, t.s().orders.get(id).quarters], [2 * 1890 + 300, 8]);
  assert.equal((await edit({ lines: [{ k: 'entier', q: 3 }] })).error.code, 'stock');
  assert.equal((await edit({ lines: [{ k: 'entier', q: 3 }], force: true })).status, 200);
  assert.equal((await t.owner.get('/v1/board')).j.broche.unmet, 4);
  assert.equal((await edit({ slot: 630 })).error.code, 'stock');
  assert.equal((await edit({ slot: 780, staffNote: 'Vient en vélo', force: true })).status, 200);
  assert.ok(sms(t).some((m) => m.kind === 'moved' && /à 13h/.test(m.text)));
  assert.equal(t.s().orders.get(id).staffNote, 'Vient en vélo');
});
test('“10 minutes de retard”: only the pickups of the next hour are told', async () => {
  const t = await shop({ min: 690 });
  const soon = (await t.order({ slot: 720 })).j.id, later = (await t.order({ slot: 825, phone: '0711111111' })).j.id;
  const r = await t.owner.post('/v1/orders/delay', { minutes: 10, within: 60 }); assert.equal(r.j.told, 1);
  assert.equal(t.s().orders.get(soon).delay, 10); assert.ok(!t.s().orders.get(later).delay);
  assert.match(sms(t).find((m) => m.kind === 'delay').text, /10 minutes de retard.*vers 12h10/);
});
test('a pause stops the site for today only, and ends by itself', async () => {
  const t = await shop({ min: 720 });
  const p = await t.owner.post('/v1/pause', { minutes: 30, why: 'Coup de feu' }); assert.match(p.j.text, /jusqu’à 12h30/);
  let v = (await t.site.get('/public/vitrine')).j.online; assert.deepEqual([v.on, v.paused, v.until], [false, true, '12h30']);
  assert.equal((await t.order({ slot: 780 })).error.code, 'paused');
  assert.equal((await t.order({ day: '2026-12-16' })).status, 200, 'tomorrow is still open');
  assert.equal((await t.owner.post('/v1/orders', { lines: [{ k: 'demi', q: 1 }], day: D, slot: 780, name: 'Tel' })).status, 200, 'the team still takes orders');
  t.plus(31); v = (await t.site.get('/public/vitrine')).j.online; assert.equal(v.on, true);
  assert.equal((await t.order({ slot: 825 })).status, 200);
});
test('orders closed in Réglages; an item marked sold out for the day comes back the next day', async () => {
  const t = await shop();
  await t.owner.post('/v1/items/entier/availability', { on: false });
  const r = await t.order(); assert.equal(r.error.code, 'items'); assert.match(r.error.message, /Poulet rôti entier : épuisé aujourd’hui/);
  assert.equal((await t.site.get('/public/vitrine')).j.items.find((i) => i.id === 'entier').on, false);
  assert.equal((await t.order({ day: '2026-12-16' })).status, 200);
  await t.owner.post('/v1/settings', { orders: { online: false } });
  assert.equal((await t.order({ lines: [{ k: 'demi', q: 1 }] })).error.code, 'offline');
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'offline'));
});
test('nine orders from one connection in ten minutes: the ninth waits', async () => {
  const t = await shop(), b = t.browser();
  for (let i = 0; i < 8; i++) assert.equal((await t.order({ lines: [{ k: 'grenailles', q: 1 }], phone: '07111111' + (10 + i), slot: 660 + 15 * i }, b)).status, 200);
  assert.equal((await t.order({ lines: [{ k: 'grenailles', q: 1 }], phone: '0711111199' }, b)).status, 429);
});
