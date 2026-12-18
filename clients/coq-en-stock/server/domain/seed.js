// @ts-check
// The demonstration shop: the real settings and carte, two managers, one team member, four weeks of invented history and
// a day in progress. Every name and number here is made up; nothing is sent. Written straight into the journal (the
// rules are for what happens next), with a fixed random seed per day so the same day always looks the same.
import { defaultSettings, defaultCatalog } from './defaults.js';
import { dayHours } from './hours.js';
import { slotTimes } from './slots.js';
import { planOf } from './broche.js';
import { addDays, localParts, tsOf } from '../lib/time.js';
import { rng, humanCode } from '../lib/util.js';

export const DEMO_HINTS = { email: 'alex@coqenstock.demo', password: 'Rotisserie13', pin: '2580', pinName: 'Léa' };
const SYSTEM = { t: /** @type {'system'} */ ('system'), id: 'demo' };
const NAMES = ['Sophie', 'Marc', 'Inès', 'Thomas', 'Léa', 'Karim', 'Julie', 'Nadia', 'Paul', 'Chloé', 'Mehdi', 'Anne', 'Hugo', 'Camille', 'Bruno', 'Sarah', 'Yanis', 'Élodie', 'Rémi', 'Manon', 'Lucas', 'Fatima', 'Vincent', 'Clara'];
const BASKETS = [[['entier', 1], ['grenailles', 1]], [['demi', 1], ['legumes', 1]], [['entier', 1]], [['entier', 2], ['grenailles', 2], ['legumes', 1]], [['decoupe', 3], ['grenailles', 1]], [['entier', 1], ['legumes', 1]], [['demi', 2], ['grenailles', 2]], [['entier', 1], ['grenailles', 2], ['legumes', 1]]];
const PAY = ['cb', 'cb', 'cb', 'especes', 'ticket'];
const hash = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** One day of orders, as events. `live`: the day in progress (statuses follow the clock). */
function dayEvents(s, day, clock, live, emit, ids) {
  const r = rng(hash(day) + 7), times = slotTimes(s, day);
  if (!times.length) return;
  const wd = new Date(day + 'T12:00:00Z').getUTCDay(), count = Math.round((wd === 6 ? 16 : wd === 5 ? 14 : 10) + r() * 5);
  const dishes = [...s.items.values()].filter((it) => !it.fixed && !it.menu), items = {};
  dishes.forEach((it, i) => { if (r() > 0.25 || i < 2) items[it.id] = { on: true, price: 350 + Math.round(r() * 9) * 50 }; });
  if (!live) emit('carte.published', { day, items });
  for (let n = 0; n < count; n++) {
    const slot = times[Math.floor(r() * times.length)], basket = BASKETS[Math.floor(r() * BASKETS.length)], name = NAMES[Math.floor(r() * NAMES.length)];
    const lines = basket.map(([k, q]) => { const it = s.items.get(k); return { k, q, p: it.price, n: it.name }; });
    const total = lines.reduce((t, l) => t + l.q * l.p, 0), quarters = lines.reduce((t, l) => t + l.q * (s.items.get(l.k).quarters || 0), 0);
    const phone = '+336000' + String(10000 + Math.floor(r() * 400)).slice(1) + '0', id = 'o_' + day.replace(/-/g, '') + '_' + n, source = r() < 0.62 ? 'site' : r() < 0.8 ? 'tel' : 'comptoir';
    let cid = ids.get(phone); if (!cid) { cid = 'c_' + phone.slice(-6); ids.set(phone, cid); }
    emit('order.placed', { id, code: humanCode(), day, slot, lines, total, quarters, cut: r() < 0.2 ? 'decoupe' : 'entier', source, status: 'todo', cid }, { name, phone, email: '', note: r() < 0.12 ? 'Bien cuit, s’il vous plaît.' : '' });
    emit('order.seen', { ids: [id] });
    const fate = r();
    if (!live) {
      if (fate < 0.04) emit('order.noshow', { id, auto: true });
      else if (fate < 0.09) emit('order.cancelled', { id, by: 'client', why: '' }), emit('order.seen', { ids: [id] });
      else { emit('order.ready', { id }); emit('order.done', { id, at: slot + Math.round(r() * 8), pay: PAY[Math.floor(r() * PAY.length)] }); }
    } else if (slot <= clock.min - 12) { emit('order.ready', { id }); emit('order.done', { id, at: slot + 2, pay: PAY[Math.floor(r() * PAY.length)] }); }
    else if (slot <= clock.min + 20) emit('order.ready', { id });
  }
  // the counter: a share of each batch that is out
  for (const b of planOf(s, day)) {
    const out = b.start + s.settings.broche.cook;
    if (live && out > clock.min) continue;
    const sold = Math.round(b.n * (live ? 0.3 + r() * 0.2 : 0.7 + r() * 0.22)), until = live ? Math.min(clock.min, out + 150) : out + 150;
    for (let i = 0; i < sold; i++) emit('broche.counter', { day, at: Math.min(until, out + Math.round((i / sold) * 150)), q: r() < 0.25 ? 2 : 4 });
  }
}

/** Fill an empty runtime with the demonstration shop. */
export async function seedDemo(rt) {
  const now = rt.engine.now(), today = localParts(now), meta = { actor: SYSTEM, caps: new Set(['*']), origin: rt.origin, secret: rt.linkSecret };
  const [pwd, pin] = await Promise.all([rt.secrets.hash(DEMO_HINTS.password), rt.secrets.hash(DEMO_HINTS.pin)]);
  const first = addDays(today.day, -28);
  await rt.engine.run({ run(_s, _i, ctx) {
    ctx.emit('shop.opened', { settings: { ...defaultSettings(), shop: { ...defaultSettings().shop, phone: '04 00 00 00 00', email: 'bonjour@coqenstock.demo' } }, catalog: defaultCatalog() });
    ctx.emit('staff.added', { id: 's_alex', role: 'gerant' }, { name: 'Alex', email: DEMO_HINTS.email, phone: '' });
    ctx.emit('staff.secret', { id: 's_alex', kind: 'pwd', hash: pwd });
    ctx.emit('staff.added', { id: 's_quentin', role: 'gerant' }, { name: 'Quentin', email: 'quentin@coqenstock.demo', phone: '' });
    ctx.emit('staff.secret', { id: 's_quentin', kind: 'pwd', hash: pwd });
    ctx.emit('staff.added', { id: 's_lea', role: 'equipe' }, { name: 'Léa', email: '', phone: '' });
    ctx.emit('staff.secret', { id: 's_lea', kind: 'pin', hash: pin });
  } }, {}, { ...meta, at: tsOf(first, 480) });
  const ids = new Map();
  for (let i = 28; i >= 1; i--) {
    const day = addDays(today.day, -i);
    if (!dayHours(rt.engine.state, day).ranges.length) continue;
    await rt.engine.run({ run(s, _i, ctx) { dayEvents(s, day, { day, min: 1439 }, false, ctx.emit, ids); } }, {}, { ...meta, at: tsOf(day, 1200) });
  }
  await rt.engine.run({ run(s, _i, ctx) {
    if (dayHours(s, today.day).ranges.length) dayEvents(s, today.day, { day: today.day, min: today.min }, true, ctx.emit, ids);
    const soon = addDays(today.day, 9), later = addDays(today.day, 16);
    ctx.emit('inquiry.received', { id: 'q_demo1', code: 'R-7K2P', kind: 'reception', date: soon, guests: 40, budget: 0, cid: 'c_demo1', source: 'site' }, { name: 'Camille', phone: '+33600000110', email: '', message: 'Anniversaire en extérieur, 40 personnes. Poulets rôtis, grenailles, deux salades. Vous livrez sur Marseille ?' });
    ctx.emit('inquiry.received', { id: 'q_demo2', code: 'R-M4XT', kind: 'entreprise', date: later, guests: 25, budget: 0, cid: 'c_demo2', source: 'site' }, { name: 'Bruno', phone: '+33600000220', email: '', message: 'Déjeuner d’équipe, 25 couverts, à retirer à 12h.' });
    ctx.emit('inquiry.status', { id: 'q_demo2', cid: 'c_demo2', status: 'quoted', amount: 42500, deposit: 12000 }, { text: '7 poulets entiers découpés, grenailles et légumes pour 25, pain. Retrait à 12h.' });
    // a request made on the catering page: lines of the event menu and meal trays, priced as the server would
    const pick = (list) => list.map(([k, q]) => { const it = s.items.get(k); return it ? { k, q, p: it.price, n: it.name, u: it.unit, g: it.group } : null; }).filter(Boolean);
    const lines = pick([['ev-assortiment-verrines-salees', 2], ['ev-mini-bagels', 1], ['ev-quiche-legumes-facon-tian', 1], ['ev-comte-12-mois', 2], ['ev-mini-tropezienne', 1], ['ev-vin-rose', 3], ['ev-evian-san-pellegrino', 6]]);
    const pl = s.settings.traiteur.plateau, trays = [{ e: pl.entrees[0], p: pl.plats[0], d: pl.desserts[0], b: pl.boissons[0], q: 4, price: pl.price }, { e: pl.entrees[3], p: pl.plats[3], d: pl.desserts[4], b: pl.boissons[1], q: 2, price: pl.price }];
    ctx.emit('inquiry.received', { id: 'q_demo3', code: 'R-9FHD', kind: 'buffet', date: addDays(today.day, 6), guests: 30, budget: 0, cid: 'c_demo3', source: 'site', lines, trays, time: 1110,
      estimate: lines.reduce((t, l) => t + l.p * l.q, 0) + trays.reduce((t, x) => t + x.price * x.q, 0) }, { name: 'Inès', phone: '+33600000330', email: '', message: 'Pot de départ au bureau, 30 personnes. Est-ce possible sans porc ?', address: '12 quai du Lazaret, 13002 Marseille' });
  } }, {}, { ...meta, at: now - 3 * 3600000 });
}
