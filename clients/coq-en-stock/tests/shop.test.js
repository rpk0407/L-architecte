import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, sms, digests, OWNER } from './helper.js';

const D = '2026-12-15';

/* ---------------- what the shop does by itself ---------------- */

test('nobody came: after an hour the order is marked absent and its chicken goes back on sale', async () => {
  const t = await shop({ settings: { broche: { plan: { 2: [[585, 1]] } } } });
  const id = (await t.order({ slot: 720 })).j.id;
  t.at(D, 745); await t.tick();
  let b = (await t.owner.get('/v1/board')).j;
  assert.equal(b.orders[0].late, true); assert.ok(b.tasks.some((x) => x.key === 'late'), 'after 20 minutes the Comptoir says so');
  assert.equal(t.s().orders.get(id).status, 'todo'); assert.equal((await t.order({ phone: '0711111111', slot: 825 })).error.code, 'stock');
  t.at(D, 781); await t.tick(); await t.tick();
  assert.deepEqual([t.s().orders.get(id).status, t.s().orders.get(id).cancel.by, [...t.s().clients.values()][0].noShows], ['noshow', 'system', 1]);
  assert.equal((await t.order({ phone: '0711111111', slot: 825 })).status, 200);
  b = (await t.owner.get('/v1/board')).j; assert.deepEqual([b.figures.noshow, b.figures.missed], [1, 1890]);
});
test('a big order nobody answered is not left hanging: cancelled with an apology', async () => {
  const t = await shop(), id = (await t.order({ lines: [{ k: 'entier', q: 5 }], slot: 720 })).j.id;
  t.at(D, 781); await t.tick();
  assert.deepEqual([t.s().orders.get(id).status, t.s().orders.get(id).cancel.by], ['cancelled', 'system']);
  assert.equal(sms(t).filter((m) => m.kind === 'refused').length, 1); assert.equal([...t.s().clients.values()][0].noShows, 0);
});
test('the reminder leaves once, the morning of the pickup, only for an order taken the day before', async () => {
  const t = await shop({ min: 1000 });
  const a = (await t.order({ day: '2026-12-16', slot: 735 })).j.id;
  await t.tick(); assert.equal(sms(t).filter((m) => m.kind === 'reminder').length, 0);
  t.at('2026-12-16', 530); await t.tick(); assert.equal(sms(t).filter((m) => m.kind === 'reminder').length, 0, 'not before 9h');
  const b = (await t.order({ day: '2026-12-16', slot: 750, phone: '0711111111' })).j.id;
  t.at('2026-12-16', 545); await t.tick(); await t.tick();
  const r = sms(t).filter((m) => m.kind === 'reminder');
  assert.deepEqual(r.map((m) => [m.ref, m.status]), [[a, 'sent']]); assert.match(r[0].text, /à tout à l’heure Camille.*12h15/); assert.ok(b);
});
test('a reminder whose order was cancelled in the meantime does not leave', async () => {
  const t = await shop({ min: 1000, settings: { messages: { quietTo: 600 } } });
  const id = (await t.order({ day: '2026-12-16', slot: 735 })).j.id;
  t.at('2026-12-16', 545); await t.tick();
  const m = sms(t).find((x) => x.kind === 'reminder'); assert.equal(m.status, 'queued', 'held until the end of the quiet hours');
  await t.owner.post('/v1/orders/' + id + '/cancel', { tell: false });
  t.at('2026-12-16', 601); await t.tick();
  assert.equal(t.s().outbox.get(m.id).status, 'dropped');
});
test('texts keep quiet at night, except the answer the client just asked for', async () => {
  const t = await shop({ min: 1300 });                                              // 21h40
  const id = (await t.order({ day: '2026-12-16' })).j.id;
  await t.owner.post('/v1/orders/' + id + '/edit', { slot: 750 });
  await t.tick();
  const by = Object.fromEntries(sms(t).map((m) => [m.kind, m.status])); assert.deepEqual(by, { confirm: 'sent', moved: 'queued' });
  t.at('2026-12-16', 481); await t.tick(); assert.equal(sms(t).find((m) => m.kind === 'moved').status, 'sent');
});
test('a text that fails is tried three times, then shown to the team', async () => {
  const t = await shop();
  let calls = 0; t.rt.sms = { name: 'panne', send: async () => { calls++; throw new Error('Opérateur indisponible'); } };
  await t.order(); await t.tick();
  const m = () => sms(t)[0]; assert.deepEqual([m().status, m().tries], ['queued', 1]);
  await t.tick(); assert.equal(calls, 1, 'not before two minutes');
  t.plus(3); await t.tick(); t.plus(11); await t.tick(); t.plus(11); await t.tick();
  assert.deepEqual([calls, m().status, m().error], [3, 'failed', 'Opérateur indisponible']);
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'msgs' && x.level === 'alert'));
});
test('messages off: nothing is queued; a landline with an e-mail gets an e-mail', async () => {
  const t = await shop();
  await t.order({ phone: '04 91 00 00 00', email: 'Camille@Exemple.fr' });
  assert.deepEqual(sms(t).map((m) => [m.channel, m.to]), [['email', 'camille@exemple.fr']]);
  await t.order({ phone: '04 91 00 00 01', slot: 750 }); assert.equal(sms(t).length, 1, 'a landline alone: nothing to send, the order is still taken');
  await t.owner.post('/v1/settings', { messages: { on: false } });
  await t.order({ phone: '0711111111', slot: 765 }); assert.equal(sms(t).length, 1);
});
test('the managers’ morning summary: once a day, on open days, to the managers only', async () => {
  const t = await shop({ min: 500 });
  await t.owner.post('/v1/team', { name: 'léa', role: 'equipe', pin: '2580' });
  await t.order({ lines: [{ k: 'entier', q: 4 }] });
  await t.tick(); assert.equal(digests(t).length, 0, 'not before 8h30');
  t.at(D, 511); await t.tick(); await t.tick(); t.at(D, 700); await t.tick();
  const d = digests(t); assert.equal(d.length, 1); assert.deepEqual([d[0].channel, d[0].to, d[0].status], ['email', 'alex@test.fr', 'sent']);
  assert.match(d[0].text, /Commandes déjà prises pour aujourd’hui : 1 \(75,60 €\)/); assert.match(d[0].text, /1 commande en attente de votre confirmation/);
  t.at('2026-12-20', 600); await t.tick(); assert.equal(digests(t).length, 1, 'closed on Sunday');
  t.at('2026-12-21', 600); await t.tick(); assert.equal(digests(t).length, 2);
});
test('a client who has not ordered for 24 months is erased by the shop itself; the figures stay', async () => {
  const t = await shop({ day: '2024-11-12', min: 600 });
  const id = (await t.order({ day: '2024-11-12' })).j.id; await t.owner.post('/v1/orders/' + id + '/done', { pay: 'cb' });
  t.at('2026-11-10', 600); await t.tick(); assert.equal(t.s().clients.size, 1);
  t.at('2026-12-15', 600); await t.tick();
  assert.equal(t.s().clients.size, 0); assert.deepEqual([t.s().orders.get(id).name, t.s().orders.get(id).phone, t.s().orders.get(id).total], ['', '', 1890]);
  assert.equal(JSON.stringify(t.rt.engine.journal()).includes('Camille'), false); assert.equal(t.rt.engine.verify().ok, true);
  assert.equal((await t.owner.get('/v1/board')).status, 401, 'a session does not live two years'); await t.owner.post('/auth/login', OWNER);
  const r = await t.owner.get('/v1/report?from=2024-11-01&to=2024-11-30'); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.total.revenue, 1890);
});

/* ---------------- hours, holidays, closures ---------------- */

test('a public holiday nobody decided about takes no order, and the Comptoir asks', async () => {
  const t = await shop({ day: '2026-12-21', min: 600 }), X = '2026-12-25';
  const r = await t.order({ day: X }); assert.equal(r.error.code, 'day'); assert.match(r.error.message, /férié \(Noël\)/);
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'holiday:' + X));
  const up = (await t.site.get('/public/vitrine')).j.upcoming.find((x) => x.day === X); assert.deepEqual([up.closed, up.undecided, up.name], [true, true, 'Noël']);
  assert.equal((await t.owner.post('/v1/exceptions', { day: X, hours: [[540, 780]], label: 'Noël, matin seulement' })).status, 200);
  assert.equal((await t.order({ day: X, slot: 990 })).error.code, 'slot'); assert.equal((await t.order({ day: X, slot: 660 })).status, 200);
  assert.ok(!(await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'holiday:' + X));
  const c = await t.owner.post('/v1/exceptions', { day: X, closed: true, label: 'Noël' });
  assert.equal(c.j.orders.length, 1); assert.match(c.j.message, /1 commande\(s\) déjà prise\(s\)/);
  const task = (await t.owner.get('/v1/board')).j.tasks.find((x) => x.key === 'closed:' + X); assert.equal(task.level, 'alert');
  assert.equal((await t.owner.del('/v1/exceptions/' + X)).status, 200); assert.equal((await t.order({ day: X, phone: '0711111111' })).error.code, 'day');
});
test('open or closed, in the site’s words, through a day', async () => {
  const t = await shop({ min: 500 }), at = async (d, m) => { t.at(d, m); return (await t.site.get('/public/vitrine')).j.shop; };
  assert.equal((await at(D, 500)).short, 'Ouvre à 9h30'); assert.equal((await at(D, 600)).long, 'Ouvert jusqu’à 14h');
  assert.equal((await at(D, 900)).long, 'Fermé pour l’instant, on rouvre à 16h'); assert.equal((await at(D, 1200)).short, 'Ouvre demain');
  assert.equal((await at('2026-12-19', 1200)).long, 'Fermé, on rouvre lundi à 9h30');
});
test('after closing, the site already takes tomorrow’s orders', async () => {
  const t = await shop({ min: 1300 });
  const days = (await t.site.post('/public/slots', { lines: [{ k: 'entier', q: 1 }] })).j.days;
  assert.equal(days[0].day, D); assert.equal(days[0].slots.length, 0); assert.equal(days[1].label, 'Demain'); assert.ok(days[1].slots.find((x) => x.m === 735).ok);
  assert.deepEqual(days.map((x) => x.day).includes('2026-12-20'), false, 'no Sunday');
});

/* ---------------- the spit ---------------- */

test('without the automatic spit, a batch nobody launched slides and the Comptoir insists', async () => {
  const t = await shop({ min: 590, settings: { broche: { auto: false, plan: { 2: [[585, 2]] } } } });
  let b = (await t.owner.get('/v1/board')).j; const batch = b.broche.batches[0];
  assert.deepEqual([batch.st, batch.late, batch.out], ['planned', true, 590 + 75]);
  assert.equal(b.tasks.find((x) => x.key === 'launch:' + batch.id).act.do, 'batch.start');
  assert.equal((await t.order({ slot: 660 })).error.code, 'stock', 'the chickens are now promised for 11h05 at the earliest');
  t.at(D, 600); assert.equal((await t.owner.post('/v1/broche/batches/' + batch.id + '/start')).j.out, 675);
  assert.equal((await t.order({ slot: 675 })).status, 200);
  t.at(D, 668); assert.equal((await t.owner.post('/v1/broche/batches/' + batch.id + '/out', { temp: 78 })).status, 200);
  b = (await t.owner.get('/v1/board')).j; assert.deepEqual([b.broche.batches[0].st, b.broche.batches[0].temp, b.broche.cooked, b.broche.free, b.broche.reserved], ['out', 78, 8, 4, 4]);
  assert.equal((await t.owner.post('/v1/broche/batches/' + batch.id + '/cancel', {})).error.code, 'state');
});
test('a loss is counted, a kept-warm limit takes old chickens out of the orders’ reach', async () => {
  const t = await shop({ min: 700, settings: { broche: { keep: 120, plan: { 2: [[585, 4]] } } } });   // out at 11h, on sale until 13h
  await t.owner.post('/v1/broche/loss', { q: 4, why: 'Tombé' });
  assert.equal((await t.order({ lines: [{ k: 'entier', q: 4 }], slot: 735 })).error.code, 'stock');
  assert.equal((await t.order({ lines: [{ k: 'entier', q: 3 }], slot: 735 })).status, 200);
  await t.owner.post('/v1/orders/' + [...t.s().orders.keys()][0] + '/cancel', {});
  assert.equal((await t.order({ phone: '0711111111', slot: 780 })).error.code, 'stock', '13h: past the two hours');
  t.at(D, 790); const b = (await t.owner.get('/v1/board')).j;
  assert.deepEqual([b.broche.free, b.broche.stale, b.broche.lost], [0, 12, 4]); assert.ok(b.tasks.some((x) => x.key === 'stale'));
});
test('a batch planned for another day; a closed day takes none', async () => {
  const t = await shop({ settings: { broche: { plan: { 3: [] } } } });
  assert.equal((await t.order({ day: '2026-12-16' })).error.code, 'stock');
  assert.equal((await t.owner.post('/v1/broche/batches', { day: '2026-12-16' })).error.code, 'start');
  assert.equal((await t.owner.post('/v1/broche/batches', { day: '2026-12-16', start: 600, n: 6 })).status, 200);
  assert.equal((await t.order({ day: '2026-12-16' })).status, 200);
  assert.equal((await t.owner.post('/v1/broche/batches', { day: '2026-12-20', start: 600 })).error.code, 'closed');
  assert.equal((await t.owner.get('/v1/board?day=2026-12-16')).j.broche.planned, 24);
});

/* ---------------- the carte ---------------- */

test('the day’s carte: published from the phone, portions count down, sold out shows at once', async () => {
  const t = await shop();
  let v = (await t.site.get('/public/vitrine')).j; assert.deepEqual([v.carte.published, v.carte.plats.length], [false, 0]);
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'carte'));
  const p = await t.owner.post('/v1/carte/publish', { items: { ratatouille: { price: 650, left: 3 }, gratin: { price: 590 }, entier: { price: 1 }, inconnu: {} } });
  assert.equal(p.j.count, 2);
  v = (await t.site.get('/public/vitrine')).j; assert.deepEqual(v.carte.plats.map((x) => [x.id, x.price, x.left, x.on]), [['gratin', 590, null, true], ['ratatouille', 650, 3, true]]);
  assert.equal(v.items.find((x) => x.id === 'entier').price, 1890, 'the carte cannot reprice the chicken');
  await t.owner.post('/v1/items', { id: 'ratatouille', orderable: true, price: 600 });
  assert.equal((await t.order({ lines: [{ k: 'ratatouille', q: 4 }] })).error.message, 'Il ne reste que 3 × Ratatouille.');
  const o = await t.order({ lines: [{ k: 'ratatouille', q: 2 }] }); assert.equal(o.j.total, 1300);
  await t.owner.post('/v1/carte/left', { id: 'ratatouille', left: 0 });
  v = (await t.site.get('/public/vitrine')).j; assert.equal(v.carte.plats.find((x) => x.id === 'ratatouille').on, false);
  assert.equal((await t.owner.post('/v1/carte/left', { id: 'puree', left: 2 })).error.code, 'unpublished');
  assert.equal((await t.order({ lines: [{ k: 'ratatouille', q: 1 }], day: '2026-12-16' })).error.code, 'items', 'tomorrow’s carte is not published yet');
});
test('a seasonal article with its dates and its notice (the Christmas capon)', async () => {
  const t = await shop();
  const r = await t.owner.post('/v1/items', { name: 'chapon de Noël', price: 8900, cat: 'rotisserie', fixed: true, orderable: true, quarters: 0, from: '2026-12-19', until: '2026-12-24', notice: 48 });
  assert.equal(r.status, 200); const k = r.j.id;
  assert.equal((await t.owner.post('/v1/items', { name: 'Chapon de noel', price: 1 })).error.code, 'duplicate');
  assert.equal((await t.order({ lines: [{ k, q: 1 }], day: '2026-12-16' })).error.code, 'items');
  assert.equal((await t.order({ lines: [{ k, q: 1 }], day: '2026-12-19' })).status, 200);
  t.at('2026-12-18', 1000); assert.equal((await t.order({ lines: [{ k, q: 1 }], day: '2026-12-19', phone: '0711111111' })).error.code, 'notice');
});

/* ---------------- receptions ---------------- */

test('a request for a reception: received, quoted, accepted, deposit, done; reminded when nobody answers', async () => {
  const t = await shop();
  assert.equal((await t.site.post('/public/inquiries', { name: 'Sarah' })).error.code, 'contact');
  assert.equal((await t.site.post('/public/inquiries', { name: 'Sarah', phone: '0611223344', date: '2026-12-01' })).error.code, 'date');
  const q = await t.site.post('/public/inquiries', { name: 'sarah', phone: '0611223344', kind: 'entreprise', date: '2026-12-18', guests: 40, message: 'Buffet de fin d’année' }, { 'x-request-id': 'dem-1' });
  assert.match(q.j.code, /^R-/); assert.equal((await t.site.post('/public/inquiries', { name: 'sarah', phone: '0611223344' }, { 'x-request-id': 'dem-1' })).j.id, q.j.id);
  assert.equal(sms(t)[0].kind, 'inquiry');
  let task = (await t.owner.get('/v1/board')).j.tasks.find((x) => x.key === 'inquiries'); assert.equal(task.level, 'todo');
  t.plus(25 * 60); await t.tick(); task = (await t.owner.get('/v1/board')).j.tasks.find((x) => x.key === 'inquiries'); assert.equal(task.level, 'alert');
  const step = (b) => t.owner.post('/v1/inquiries/' + q.j.id + '/status', b);
  assert.equal((await step({ status: 'deposit' })).error.code, 'state'); assert.equal((await step({ status: 'quoted' })).error.code, 'amount');
  assert.equal((await step({ status: 'quoted', amount: 64000, deposit: 20000, text: 'Buffet froid pour 40.' })).status, 200);
  assert.match(sms(t).find((m) => m.kind === 'quote').text, /devis R-.* est prêt : 640,00 €, acompte 200,00 €\. Buffet froid pour 40\./);
  assert.equal((await step({ status: 'accepted' })).status, 200);
  t.at('2026-12-17', 600); const ev = (await t.owner.get('/v1/board')).j.tasks.find((x) => x.key === 'event:' + q.j.id); assert.match(ev.title, /Réception demain : Sarah/); assert.match(ev.detail, /Acompte pas encore reçu/);
  assert.equal((await step({ status: 'deposit' })).status, 200); assert.equal((await step({ status: 'done' })).status, 200); assert.equal((await step({ status: 'cancelled' })).error.code, 'state');
  await t.owner.post('/v1/inquiries/' + q.j.id + '/note', { note: 'Très contents' });
  const list = (await t.owner.get('/v1/inquiries')).j.inquiries; assert.deepEqual([list[0].status, list[0].guests, list[0].quote.amount, list[0].notes.length], ['done', 40, 64000, 1]);
});

/* ---------------- figures ---------------- */

test('the figures of a day and of a period add up, and the CSV opens in a spreadsheet', async () => {
  const t = await shop({ min: 700 });
  const ids = [];
  for (const [phone, lines, slot] of [['0711111111', [{ k: 'entier', q: 1 }], 735], ['0711111112', [{ k: 'demi', q: 2 }, { k: 'grenailles', q: 1 }], 735], ['0711111113', [{ k: 'entier', q: 1 }], 750], ['0711111114', [{ k: 'decoupe', q: 3 }], 750]]) ids.push((await t.order({ phone, lines, slot })).j.id);
  await t.owner.post('/v1/orders/' + ids[0] + '/done', { pay: 'cb' }); await t.owner.post('/v1/orders/' + ids[1] + '/done', { pay: 'especes' });
  await t.owner.post('/v1/orders/' + ids[2] + '/cancel', {}); await t.owner.post('/v1/broche/counter', { q: 4 }); await t.owner.post('/v1/broche/counter', { q: 2 });
  const f = (await t.owner.get('/v1/board')).j.figures;
  assert.deepEqual([f.orders, f.done, f.open, f.cancelled, f.revenue, f.expected, f.basket, f.site], [3, 2, 1, 1, 1890 + 2290, 1485, 2090, 3]);
  assert.deepEqual(f.pay, { cb: 1890, especes: 2290 }); assert.deepEqual([f.cooked, f.counter, f.handed, f.sold, f.reservedAll], [48, 6, 8, 14, 3]);
  assert.equal(f.counterEst, Math.round(1.5 * 1890));
  t.at('2026-12-16', 600); await t.tick();
  const r = (await t.owner.get('/v1/report?from=2026-12-15&to=2026-12-16')).j;
  assert.deepEqual([r.days.length, r.total.revenue, r.total.noshow, r.total.sold, r.total.waste, r.total.noShowRate], [1, 4180, 1, 14, 44 * 4 - 14, 33.3]);
  assert.deepEqual(r.items.map((x) => [x.k, x.q, x.total]), [['demi', 2, 1990], ['entier', 1, 1890], ['grenailles', 1, 300]], 'a cancelled or missed order sold nothing');
  const csv = await t.owner.call('GET', '/v1/report.csv?from=2026-12-15&to=2026-12-16');
  assert.ok(csv.j.replace(/^\ufeff/, '').startsWith('"Jour";"Commandes"')); assert.match(csv.j, /"2026-12-15";"2";"2";"41,80"/);
  assert.equal((await t.owner.get('/v1/report?from=2026-12-16&to=2026-12-15')).error.code, 'range');
});

test('a note on a client and an article’s dates can be emptied again', async () => {
  const t = await shop();
  await t.order();
  const c = (await t.owner.get('/v1/clients')).j.clients[0];
  await t.owner.post('/v1/clients/' + c.id + '/note', { note: 'Aime bien doré' });
  assert.equal((await t.owner.get('/v1/clients/' + c.id)).j.client.note, 'Aime bien doré');
  await t.owner.post('/v1/clients/' + c.id + '/note', { note: '' });
  assert.equal((await t.owner.get('/v1/clients/' + c.id)).j.client.note || '', '');
  const made = await t.owner.post('/v1/items', { name: 'Chapon de Noël', cat: 'rotisserie', price: 8900, orderable: true, from: '2026-12-20', until: '2026-12-24' });
  assert.equal(made.status, 200, JSON.stringify(made.j));
  const again = await t.owner.post('/v1/items', { id: made.j.id, name: 'Chapon de Noël', cat: 'rotisserie', price: 8900, orderable: true, from: '', until: '' });
  assert.equal(again.status, 200, JSON.stringify(again.j));
  const it = (await t.owner.get('/v1/items')).j.items.find((x) => x.id === made.j.id);
  assert.deepEqual([it.from || '', it.until || ''], ['', '']);
});
