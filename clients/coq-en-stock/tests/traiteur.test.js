import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, sms } from './helper.js';
import { TRAITEUR, defaultTraiteur } from '../server/domain/defaults.js';

const D = '2026-12-15', ask = (t, body, who = t.browser()) => who.post('/public/inquiries', { name: 'Inès', phone: '06 11 22 33 44', ...body });
const TRAY = { e: 'Carottes râpées', p: 'Lasagnes', d: 'Brownie', b: 'Evian', q: 6 };

test('the event menu is the shop’s card: eight sections, every line with its unit and price', () => {
  const items = defaultTraiteur();
  assert.deepEqual(Object.keys(TRAITEUR), ['Salades', 'Cakes et quiches', 'Viandes et terrines froides', 'Fromages', 'Charcuterie', 'Petites pièces salées cocktail', 'Sucré', 'Vins et softs']);
  assert.deepEqual(Object.values(TRAITEUR).map((l) => l.length), [10, 8, 6, 10, 11, 5, 10, 9]);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length, 'no two lines share an id');
  const by = Object.fromEntries(items.map((i) => [i.name, [i.unit, i.price]]));
  assert.deepEqual([by['Rôti de bœuf'], by['¼ Brie de Meaux'], by['Assortiment focaccia'], by['Champagne H. Blin'], by['Quiche 3 fromages'], by['Pissaladière']], [['20 parts', 7690], ['725 g', 2490], ['32', 5200], ['1', 3500], ['12', 7290], ['1', 350]]);
});
test('the catering page gets the menu and the tray formula; the shop’s window and pickup orders do not', async () => {
  const t = await shop();
  const c = (await t.site.get('/public/traiteur')).j;
  assert.deepEqual([c.on, c.notice, c.delivery, c.phone, c.groups.length, c.groups[0].title, c.groups[0].items.length], [true, 24, true, '04 91 91 18 40', 8, 'Salades', 10]);
  assert.deepEqual([c.plateau.price, c.plateau.entrees.length, c.plateau.plats.length, c.plateau.desserts.length, c.plateau.boissons], [1990, 5, 8, 5, ['Evian', 'San Pellegrino']]);
  const v = (await t.site.get('/public/vitrine')).j; assert.equal(v.items.length, 5); assert.equal(JSON.stringify(v).includes('ev-'), false);
  const b = (await t.owner.get('/v1/board')).j; assert.equal(b.carte.items.some((i) => i.id.startsWith('ev-')), false, 'not in the day’s carte');
  assert.equal((await t.owner.post('/v1/carte/publish', { items: { 'ev-brownie': { price: 300 }, gratin: { price: 500 } } })).j.count, 1);
  assert.equal((await t.order({ lines: [{ k: 'ev-brownie', q: 1 }] })).error.code, 'items');
  assert.equal((await t.owner.post('/v1/orders', { lines: [{ k: 'ev-brownie', q: 1 }], day: D, slot: 735, name: 'X' })).error.code, 'items');
});
test('a request from the catering page is priced by the server and lands in Réceptions', async () => {
  const t = await shop();
  const r = await ask(t, { date: '2026-12-18', time: 1110, guests: 30, address: '12 quai du Lazaret', message: 'Sans porc', lines: [{ k: 'ev-mini-bagels', q: 2 }, { k: 'ev-comte-12-mois', q: 1 }, { k: 'ev-mini-bagels', q: 1 }], trays: [TRAY] });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.deepEqual([r.j.kind, r.j.estimate], ['buffet', 3 * 3790 + 1490 + 6 * 1990]); assert.match(r.j.code, /^R-/);
  const q = (await t.owner.get('/v1/inquiries')).j.inquiries[0];
  assert.deepEqual(q.lines, [{ k: 'ev-mini-bagels', q: 3, p: 3790, n: 'Mini bagels', u: '24', g: 'Petites pièces salées cocktail' }, { k: 'ev-comte-12-mois', q: 1, p: 1490, n: 'Comté 12 mois', u: '300 g', g: 'Fromages' }]);
  assert.deepEqual(q.trays, [{ ...TRAY, price: 1990 }]);
  assert.deepEqual([q.kind, q.estimate, q.time, q.address, q.guests, q.status, q.dateLabel], ['buffet', 24800, 1110, '12 quai du Lazaret', 30, 'new', 'Vendredi 18 décembre']);
  assert.match(sms(t)[0].text, /bien reçu Inès.*Référence R-/);
  assert.ok((await t.owner.get('/v1/board')).j.tasks.some((x) => x.key === 'inquiries'));
  assert.equal((await t.owner.post('/v1/inquiries/' + q.id + '/status', { status: 'quoted', amount: q.estimate, deposit: 8000 })).status, 200);
  assert.equal((await ask(t, { date: '2026-12-18', trays: [TRAY] })).j.kind, 'plateaux');
});
test('what a catering request is refused for', async () => {
  const t = await shop();
  const no = async (body, status, code) => { const r = await ask(t, body); assert.deepEqual([r.status, r.error && r.error.code], [status, code], JSON.stringify(body) + ' → ' + JSON.stringify(r.j)); return r.error; };
  await no({ lines: [{ k: 'ev-brownie', q: 10 }] }, 400, 'date');
  const e = await no({ date: D, lines: [{ k: 'ev-brownie', q: 10 }] }, 409, 'notice'); assert.match(e.message, /à partir de mercredi 16 décembre/);
  await no({ date: '2026-12-18', lines: [{ k: 'entier', q: 2 }] }, 409, 'items');           // the shop's chicken is a pickup order, not a line of the event menu
  await no({ date: '2026-12-18', lines: [{ k: 'ev-homard', q: 1 }] }, 409, 'items');
  await no({ date: '2026-12-18', trays: [{ ...TRAY, p: 'Homard thermidor' }] }, 409, 'items');
  await no({ date: '2026-12-18', trays: [{ ...TRAY, q: 0 }] }, 400, 'invalid');
  await no({ date: '2026-12-18', lines: [{ k: 'ev-brownie', q: 10, p: 1 }], phone: '', email: '' }, 400, 'contact');
  assert.equal(t.s().inquiries.size, 0);
  assert.equal((await t.owner.post('/v1/inquiries', { name: 'Tel', phone: '0611223344', date: D, lines: [{ k: 'ev-brownie', q: 10 }] })).status, 200, 'the team may take a rush on the phone');
});
test('the managers change the menu and the tray from the Comptoir; closing it stops the site, not the phone', async () => {
  const t = await shop();
  assert.equal((await t.owner.post('/v1/items', { id: 'ev-brownie', price: 350 })).status, 200);
  const add = await t.owner.post('/v1/items', { name: 'tarte tropézienne entière', price: 2890, menu: 'evenement', group: 'sucré', unit: '8 parts' }); assert.equal(add.status, 200);
  assert.equal((await t.owner.post('/v1/items', { name: 'Brownie', price: 100, menu: 'evenement', group: 'Sucré' })).error.code, 'duplicate');
  assert.equal((await t.owner.post('/v1/items', { name: 'Carottes râpées', price: 250, cat: 'traiteur' })).status, 200, 'the same name may exist in the shop’s window');
  assert.equal((await t.owner.post('/v1/items', { id: 'ev-macedoine', active: false })).status, 200);
  assert.equal((await t.owner.post('/v1/items', { id: 'ev-brownie', orderable: true })).error.code, 'menu');
  await t.owner.post('/v1/settings', { traiteur: { notice: 48, plateau: { price: 2090, plats: ['Lasagnes', 'Daube provençale'] } } });
  const c = (await t.site.get('/public/traiteur')).j, sucre = c.groups.find((g) => g.title === 'Sucré').items;
  assert.equal(sucre.find((i) => i.id === 'ev-brownie').price, 350); assert.deepEqual(sucre[sucre.length - 1], { id: add.j.id, name: 'Tarte tropézienne entière', unit: '8 parts', price: 2890, allergens: [] });
  assert.equal(c.groups[0].items.some((i) => i.id === 'ev-macedoine'), false);
  assert.deepEqual([c.notice, c.plateau.price, c.plateau.plats, c.plateau.entrees.length], [48, 2090, ['Lasagnes', 'Daube provençale'], 5]);
  assert.equal((await ask(t, { date: '2026-12-16', trays: [TRAY] })).error.code, 'notice');
  assert.equal((await ask(t, { date: '2026-12-17', trays: [{ ...TRAY, p: 'Daube provençale' }] })).j.estimate, 6 * 2090);
  assert.equal((await ask(t, { date: '2026-12-17', trays: [{ ...TRAY, p: 'Parmentier de canard' }] })).error.code, 'items');
  await t.owner.post('/v1/settings', { traiteur: { on: false } });
  assert.equal((await t.site.get('/public/traiteur')).j.on, false); assert.equal((await ask(t, { date: '2026-12-18', lines: [{ k: 'ev-brownie', q: 1 }] })).error.code, 'offline');
  assert.equal((await ask(t, { message: 'Vous faites les mariages ?' })).status, 200, 'a plain question still goes through');
  const lea = t.browser(); await t.owner.post('/v1/team', { name: 'Zoé', role: 'responsable', email: 'zoe@test.fr', password: 'un-mot-de-passe-long' }); await lea.post('/auth/login', { email: 'zoe@test.fr', password: 'un-mot-de-passe-long' });
  assert.equal((await lea.post('/v1/items', { id: 'ev-brownie', price: 300 })).status, 200); assert.equal((await lea.post('/v1/settings', { traiteur: { on: true } })).status, 403);
});
test('erasing the client takes the delivery address with the name', async () => {
  const t = await shop();
  const r = await ask(t, { date: '2026-12-18', address: '12 quai du Lazaret', lines: [{ k: 'ev-brownie', q: 10 }] });
  await t.owner.post('/v1/inquiries/' + r.j.id + '/status', { status: 'declined', why: 'Complet' });
  const cid = t.s().inquiries.get(r.j.id).cid; assert.equal((await t.owner.del('/v1/clients/' + cid)).status, 200);
  const q = t.s().inquiries.get(r.j.id); assert.deepEqual([q.name, q.address, q.estimate, q.lines.length], ['', '', 3000, 1]);
  assert.equal(JSON.stringify(t.rt.engine.journal()).includes('Lazaret'), false); assert.equal(t.rt.engine.verify().ok, true);
});
