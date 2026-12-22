// @ts-check
// The projection: what the journal means right now. `evolve` folds one event into the state.
// It is the only code that mutates state, and it runs only for events already stored.
import { GENESIS, piiOf } from './journal.js';
import { TEMPLATES } from './templates.js';
import { defaultSettings } from '../settings/index.js';
import { EXTENSIONS } from './extensions.js';

/** @typedef {import('./journal.js').JEvent} JEvent */

// Kept here so existing imports keep working; each is defined once, in its registry.
export { TEMPLATES, defaultSettings };

export function emptyState() {
  const s = {
    version: 0, head: GENESIS, mode: /** @type {null|'demo'|'production'} */ (null), createdAt: 0,
    /** how many of the folded events were of a NO_FIGURES type (evolve): they moved `version`, and no figure */
    quiet: 0,
    /** The version of the figures: what the memoised reads compare (domain/insights.js, domain/loyalty.js). It moves with
     *  every event but the NO_FIGURES ones, and with `version` itself when a test moves it by hand. Never stored. */
    get dataVersion() { return this.version - this.quiet; },
    settings: defaultSettings(),
    staff: new Map(), creds: new Map(), devices: new Map(), deviceByHash: new Map(),
    /** a prestataire's temporary access, given by the owner (commands/support.js): id → { hash, exp, staffId, revoked } */
    support: new Map(), supportByHash: new Map(),
    services: new Map(), products: new Map(),
    clients: new Map(), clientByPhone: new Map(),
    /** keyed hashes of erased files' numbers and e-mails → why and when (an import skips their older rows) */
    erasedTombs: new Map(),
    appts: new Map(), apptsByDay: new Map(), apptByToken: new Map(), apptByCode: new Map(),
    /** imported from WordPress: post id → appointment id (old e-mail links, re-runs of the import) */
    apptByWp: new Map(),
    holds: new Map(), blocks: new Map(), blocksByDay: new Map(), timeoff: new Map(),
    /** absences a barber asked for, waiting for the owner (or refused): they close no slot (DO-05) */
    timeoffRequests: new Map(),
    /** absences and special hours taken back, so their barber can be told (domain/push-team.js) */
    takenBack: new Map(),
    queue: new Map(), waitlist: new Map(),
    sales: new Map(), salesByDay: new Map(), saleSeq: 0, refunds: new Map(), refundSeq: 0,
    payments: new Map(), paymentByRef: new Map(),
    drawer: /** @type {any} */ (null), drawers: new Map(),
    closures: new Map(), closureSeq: 0, grandTotal: 0,
    giftcards: new Map(), giftByHash: new Map(), packs: new Map(),
    messages: new Map(), eventIds: new Set(), demoDays: new Set(), cfgVersion: 0,
    /** small, recent activity feed for the Comptoir (id, type, at, actor) */
    feed: /** @type {any[]} */ ([])
  };
  for (const x of EXTENSIONS) x.init?.(s);
  return s;
}
/** @typedef {ReturnType<typeof emptyState>} State */

function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
export function mergeDeep(a, b) {
  if (!isObj(a) || !isObj(b)) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = isObj(a[k]) && isObj(b[k]) ? mergeDeep(a[k], b[k]) : b[k];
  return o;
}
function index(map, key, id) { let s = map.get(key); if (!s) { s = new Set(); map.set(key, s); } s.add(id); }
function unindex(map, key, id) { const s = map.get(key); if (s) s.delete(id); }

/** A message's final states: nothing will send it again. */
const DONE = new Set(['sent', 'simulated', 'expired', 'skipped']);

/**
 * The event types that change no figure: folding one leaves `dataVersion` where it was, so the reads memoised on it
 * (report, clientStats, the goals' shares, the loyalty cards and their totals) keep what they computed. THE list, in one
 * place; any other type, known or yet to come, moves `dataVersion`: a type missing here costs a recomputation, a type
 * wrongly here shows a stale figure. Before adding one, read every memoised function of domain/insights.js and
 * domain/loyalty.js and what they call: none may read what the event writes. What each of these writes, and who reads it:
 * - appt.held, hold.released: s.holds. Read by availability.js busyIntervals (free slots, never memoised), and through it
 *   by Pilotage (cockpit.js) and a barber's space (espace.js): those two memos follow `version`, not `dataVersion`.
 * - message.queued, message.updated: s.messages. Read by the relances (attribution.js, never memoised), the outbox, and
 *   reviewStats in espace.js (memo on `version`).
 * - review.clicked: s.reviewClicks (projections/reviews.js). reviewStats again.
 * - prefs.set, phone.linkIssued, phone.pinMissed, phone.pinCleared, phone.locked: s.prefs, s.calTop, s.phoneLinks,
 *   s.phoneMisses (projections/staffprefs.js); phone.locked also adds a line to the live feed. No memoised read.
 * - push.*: s.pushSubs and s.pushSent (projections/push.js), read by the notifications alone. No memoised read.
 * tests/unit/memo-invalidation.test.js replays the demo and compares every memoised read with a recomputation after each.
 */
export const NO_FIGURES = new Set(['appt.held', 'hold.released', 'message.queued', 'message.updated', 'prefs.set', 'review.clicked',
  'phone.linkIssued', 'phone.pinMissed', 'phone.pinCleared', 'phone.locked', 'push.subscribed', 'push.removed', 'push.sent', 'push.unsent']);

/** Events that change what the Comptoir loads once at start (settings, team, catalogue). */
const CFG = /^(shop|settings|staff|timeoff|device|service|product|stock)\./;

/** Events worth showing in the live feed (plus each extension's `feed`, when it has an `item` to show them).
 *  inquiry.received is WP-05's (an extension): routes-staff.js renders it, so it is kept whatever its extension says. */
const FEED = new Set(['appt.booked', 'appt.cancelled', 'appt.moved', 'appt.status', 'sale.completed', 'sale.refunded', 'payment.succeeded', 'waitlist.added', 'queue.added', 'day.closed', 'drawer.closed', 'stock.adjusted',
  'timeoff.added', 'timeoff.requested', 'timeoff.refused', 'timeoff.withdrawn', 'inquiry.received']);

/**
 * @param {State} s
 * @param {JEvent} e
 */
export function evolve(s, e) {
  const d = e.data || {};
  const p = piiOf(e.pii);
  switch (e.type) {
    case 'shop.initialized':
      s.mode = d.mode; s.createdAt = e.at;
      if (d.settings) s.settings = mergeDeep(defaultSettings(), d.settings);
      break;
    case 'settings.updated':
      s.settings = mergeDeep(s.settings, d.patch);
      // the owner's alert address and mobile, out of the chain (commands/shop.js)
      if (p.notify) s.settings = mergeDeep(s.settings, { notify: p.notify });
      // and the accountant's contact (CPT-03, commands/shop.js)
      if (p.compta) s.settings = mergeDeep(s.settings, { compta: p.compta });
      break;

    case 'staff.added':
      s.staff.set(d.id, { ...d.staff, id: d.id, email: p.email || '', active: true, revokedAt: 0, createdAt: e.at });
      break;
    case 'staff.updated': {
      const x = s.staff.get(d.id);
      // special hours taken off (not replaced by others): the usual ones are back
      const next = d.patch && d.patch.special;
      if (x && next && !next.some((o) => !(x.special || []).some((y) => y.id === o.id))) {
        for (const o of x.special || []) if (!next.some((y) => y.id === o.id)) s.takenBack.set(o.id, { id: o.id, what: 'hours', staffId: d.id, from: o.from, to: o.to, at: e.at, by: e.actor.id });
      }
      if (x) s.staff.set(d.id, { ...x, ...d.patch, ...(p.email !== undefined ? { email: p.email } : {}) });
      break;
    }
    case 'staff.archived': { const x = s.staff.get(d.id); if (x) { x.active = false; x.revokedAt = e.at; } break; }
    case 'staff.restored': { const x = s.staff.get(d.id); if (x) x.active = true; break; }
    case 'staff.credentials': {
      const c = { ...(s.creds.get(d.id) || {}) };
      if (p.pwd !== undefined) c.pwd = p.pwd;
      if (p.pin !== undefined) c.pin = p.pin;
      s.creds.set(d.id, c);
      const x = s.staff.get(d.id);
      if (x) { x.hasPwd = !!c.pwd; x.hasPin = !!c.pin; if (d.revoke) x.revokedAt = e.at; }
      break;
    }
    case 'staff.revoked': { const x = s.staff.get(d.id); if (x) x.revokedAt = e.at; break; }
    case 'timeoff.added': s.timeoff.set(d.id, { ...d, at: e.at, by: e.actor.id }); s.timeoffRequests.delete(d.id); break;
    case 'timeoff.removed': {
      const t = s.timeoff.get(d.id);
      if (t) s.takenBack.set(d.id, { id: d.id, what: 'absence', staffId: t.staffId, from: t.from, to: t.to, ...(t.startMin != null ? { startMin: t.startMin, endMin: t.endMin } : {}), at: e.at, by: e.actor.id });
      s.timeoff.delete(d.id);
      break;
    }
    // a barber's own absence while the salon asks for approval: kept apart, so availability never sees it
    case 'timeoff.requested': s.timeoffRequests.set(d.id, { ...d, at: e.at, by: e.actor.id, status: 'pending' }); break;
    case 'timeoff.refused': { const q = s.timeoffRequests.get(d.id); if (q) Object.assign(q, { status: 'refused', decidedAt: e.at, decidedBy: e.actor.id }); break; }
    case 'timeoff.withdrawn': s.timeoffRequests.delete(d.id); break;

    case 'device.enrolled':
      // a barber's own linked phone (TEAM-02): whose it is, and the single-use link that enrolled it
      s.devices.set(d.id, { id: d.id, name: d.name, tokenHash: d.tokenHash, by: e.actor.id, at: e.at, revoked: false, ...(d.personal ? { staffId: d.staffId, personal: true, link: d.link || null } : {}) });
      s.deviceByHash.set(d.tokenHash, d.id);
      break;
    case 'device.revoked': { const x = s.devices.get(d.id); if (x) { x.revoked = true; s.deviceByHash.delete(x.tokenHash); } break; }
    case 'support.granted':
      s.support.set(d.id, { id: d.id, hash: d.hash, exp: d.exp, staffId: d.staffId, label: d.label || 'Prestataire', at: e.at, revoked: false });
      s.supportByHash.set(d.hash, d.id);
      break;
    case 'support.revoked': { const x = s.support.get(d.id); if (x) x.revoked = true; break; }

    case 'service.added': s.services.set(d.id, { ...d.service, id: d.id, active: true }); break;
    case 'service.updated': { const x = s.services.get(d.id); if (x) s.services.set(d.id, { ...x, ...d.patch }); break; }
    case 'service.archived': { const x = s.services.get(d.id); if (x) x.active = false; break; }
    case 'product.added': s.products.set(d.id, { ...d.product, id: d.id, active: true }); break;
    case 'product.updated': { const x = s.products.get(d.id); if (x) s.products.set(d.id, { ...x, ...d.patch }); break; }
    case 'product.archived': { const x = s.products.get(d.id); if (x) x.active = false; break; }
    case 'stock.adjusted': { const x = s.products.get(d.productId); if (x) x.stock = (x.stock || 0) + d.delta; break; }

    case 'client.added': {
      const c = { id: d.id, first: p.first || '', last: p.last || '', phone: p.phone || '', email: p.email || '', notes: p.notes || '', tech: p.tech || '', birthday: p.birthday || '', tags: d.tags || [], sms: d.sms !== false, marketing: !!d.marketing, source: d.source || 'salon', createdAt: d.createdAt || e.at, erased: false, mergedInto: null, demo: !!d.demo, ...(d.ext ? { ext: d.ext } : {}), ...(d.marketingSrc ? { marketingSrc: d.marketingSrc, marketingAt: d.marketingAt } : {}),
        // what an import of the old site gave this file (WordPress import): personal data, so in pii; no view shows it, it only tells a later pass an old-site correction from an owner's edit
        ...(p.wpPhone ? { wpPhone: p.wpPhone } : {}), ...(p.wpEmail ? { wpEmail: p.wpEmail } : {}) };
      s.clients.set(d.id, c);
      if (c.phone) s.clientByPhone.set(c.phone, d.id);
      break;
    }
    case 'client.updated': {
      const c = s.clients.get(d.id);
      if (!c) break;
      if (p.phone !== undefined && c.phone !== p.phone) { if (s.clientByPhone.get(c.phone) === c.id) s.clientByPhone.delete(c.phone); if (p.phone) s.clientByPhone.set(p.phone, c.id); }
      Object.assign(c, p, d.patch || {});
      break;
    }
    case 'client.merged': {
      const from = s.clients.get(d.from);
      if (!from) break;
      from.mergedInto = d.into;
      if (from.phone && s.clientByPhone.get(from.phone) === from.id) s.clientByPhone.set(from.phone, d.into);
      for (const a of s.appts.values()) if (a.clientId === d.from) a.clientId = d.into;
      for (const x of s.sales.values()) if (x.clientId === d.from) x.clientId = d.into;
      for (const x of s.packs.values()) if (x.clientId === d.from) x.clientId = d.into;
      break;
    }
    case 'client.erased': {
      const ids = new Set(d.ids || [d.id]);
      for (const cid of ids) {
        const c = s.clients.get(cid);
        if (!c) continue;
        if (c.phone && ids.has(s.clientByPhone.get(c.phone))) s.clientByPhone.delete(c.phone);
        Object.assign(c, { first: 'Client', last: 'effacé', phone: '', email: '', notes: '', tech: '', birthday: '', erased: true, sms: false, marketing: false });
        delete c.wpPhone; delete c.wpEmail;
      }
      // a.name: the first name typed at booking (a child's or a friend's on the booker's file), from the event's pii
      for (const a of s.appts.values()) if (ids.has(a.clientId)) { a.note = ''; a.name = ''; delete a.wpFirst; if (a.cancel && a.cancel.by === 'client') a.cancel.reason = ''; }
      for (const m of s.messages.values()) if (ids.has(m.cid)) { m.to = ''; m.body = ''; if (m.mail) m.mail = null; delete m.wa; }
      for (const x of s.sales.values()) if (ids.has(x.clientId)) x.discountNote = '';
      for (const w of s.waitlist.values()) if (ids.has(w.clientId)) { w.first = ''; w.phone = ''; w.email = ''; }
      for (const q of s.queue.values()) if (ids.has(q.clientId)) { q.name = 'Client effacé'; q.phone = ''; }
      for (const g of s.giftcards.values()) if (ids.has(g.cid)) { g.buyer = ''; g.recipient = ''; }
      // the latest erasure of a number counts: a row the old site recorded after it is someone who came back
      for (const t of d.tombs || []) s.erasedTombs.set(t, { why: d.retention ? 'retention' : 'request', at: e.at });
      // the retention purge also drops personal data that belongs to no file, by the ids its events carry
      for (const k of d.drop || []) {
        const a = s.appts.get(k); if (a) { a.name = ''; a.note = ''; if (a.cancel && a.cancel.by === 'client') a.cancel.reason = ''; }
        const x = s.sales.get(k); if (x) x.discountNote = '';
        const q = s.queue.get(k); if (q) { q.name = 'Passage'; q.phone = ''; }
        const w = s.waitlist.get(k); if (w) { w.first = ''; w.phone = ''; w.email = ''; }
        const g = s.giftcards.get(k); if (g) { g.buyer = ''; g.recipient = ''; }
        const m = s.messages.get(k); if (m) { m.to = ''; m.body = ''; delete m.wa; }
      }
      // the extensions' own copies of personal data (a request from the site linked to the file)
      for (const x of EXTENSIONS) if (Object.hasOwn(x.on, e.type)) x.on[e.type](s, e, d, p);
      break;
    }

    case 'appt.held':
      s.holds.set(d.id, { ...d, at: e.at });
      break;
    case 'hold.released': s.holds.delete(d.id); break;
    case 'appt.booked': {
      const a = {
        id: d.id, code: d.code, tokenHash: d.tokenHash || '', clientId: d.clientId || null, name: p.name || '', note: p.note || '',
        // the first name the old site typed on an imported booking (pii: it goes with the file's erasure), so a later pass tells its correction from a renamed file
        ...(p.wpFirst ? { wpFirst: p.wpFirst } : {}),
        staffId: d.staffId, anyStaff: !!d.anyStaff, day: d.day, start: d.start, dur: d.dur, services: d.services, price: d.price,
        source: d.source, status: d.status || 'booked', createdAt: d.createdAt || e.at, createdBy: e.actor.id, sms: d.sms !== false,
        deposit: d.deposit || null, saleId: null, cancel: d.cancel ? { ...d.cancel, actor: e.actor.id } : null, moves: 0, demo: !!d.demo, statusAt: {},
        // imported from the old site: its post id and link secret (ext), and whether it is only history (legacy)
        ext: d.ext || null, legacy: !!d.legacy
      };
      s.appts.set(a.id, a);
      index(s.apptsByDay, a.day, a.id);
      if (a.tokenHash) s.apptByToken.set(a.tokenHash, a.id);
      if (a.code) s.apptByCode.set(a.code, a.id);
      if (d.ext && d.ext.wp) s.apptByWp.set(String(d.ext.wp), a.id);
      if (d.holdId) s.holds.delete(d.holdId);
      break;
    }
    case 'appt.moved': {
      const a = s.appts.get(d.id);
      if (!a) break;
      if (d.day !== a.day) { unindex(s.apptsByDay, a.day, a.id); index(s.apptsByDay, d.day, a.id); }
      // who moved it and from when: what a notification says (domain/push-due.js)
      a.movedAt = e.at; a.movedBy = d.by || e.actor.t; a.movedById = e.actor.id; a.movedFrom = { day: a.day, start: a.start, staffId: a.staffId };
      Object.assign(a, { day: d.day, start: d.start, staffId: d.staffId ?? a.staffId, dur: d.dur ?? a.dur, moves: a.moves + 1 });
      if (d.anyStaff !== undefined) a.anyStaff = d.anyStaff;
      if (d.holdId) s.holds.delete(d.holdId);
      break;
    }
    case 'appt.updated': {
      const a = s.appts.get(d.id);
      if (!a) break;
      Object.assign(a, d.patch || {});
      if (p.note !== undefined) a.note = p.note;
      if (p.name !== undefined) a.name = p.name;
      if (p.wpFirst !== undefined) a.wpFirst = p.wpFirst;
      break;
    }
    case 'appt.status': {
      const a = s.appts.get(d.id);
      if (!a) break;
      a.status = d.status;
      a.statusAt = { ...a.statusAt, [d.status]: e.at };
      // who said « il est là »: his barber's phone rings only when it was not him (domain/push-team.js)
      if (d.status === 'arrived') a.arrivedBy = e.actor.id;
      break;
    }
    case 'appt.confirmed': { const a = s.appts.get(d.id); if (a && a.status === 'pending') a.status = 'booked'; break; }
    case 'appt.cancelled': {
      const a = s.appts.get(d.id);
      if (!a) break;
      a.status = 'cancelled';
      a.cancel = { by: d.by, reason: d.reason || p.reason || '', at: e.at, late: !!d.late, actor: e.actor.id };
      break;
    }

    case 'block.added': s.blocks.set(d.id, { ...d, at: e.at, by: e.actor.id }); index(s.blocksByDay, d.day, d.id); break;
    case 'block.removed': { const b = s.blocks.get(d.id); if (b) { unindex(s.blocksByDay, b.day, b.id); s.blocks.delete(d.id); } break; }

    case 'queue.added': s.queue.set(d.id, { ...d, by: e.actor.id, name: p.name || 'Passage', phone: p.phone || '', at: e.at, status: 'waiting' }); break;
    case 'queue.updated': { const q = s.queue.get(d.id); if (q) Object.assign(q, d.patch, { updatedAt: e.at }); break; }
    case 'waitlist.added': s.waitlist.set(d.id, { ...d, first: p.first || '', phone: p.phone || '', email: p.email || '', at: e.at, status: 'waiting', offer: null, offers: 0, tried: [] }); break;
    case 'waitlist.updated': { const w = s.waitlist.get(d.id); if (w) Object.assign(w, d.patch); break; }

    case 'sale.completed': {
      // a typed discount reason travels in pii (chained data says "Autre"), so erasure removes it
      // refunded: revenue given back; refundedLiability: gift cards cancelled and paid back; lineRefunds: line index → { qty, amount }
      const x = { ...d, at: d.at || e.at, by: e.actor.id, refunded: 0, refundedLiability: 0, refundIds: [], lineRefunds: {}, discountNote: p.discountReason || '' };
      s.sales.set(d.id, x);
      let list = s.salesByDay.get(d.day);
      if (!list) { list = []; s.salesByDay.set(d.day, list); }
      list.push(d.id);
      s.saleSeq = Math.max(s.saleSeq, d.number);
      if (d.apptId) { const a = s.appts.get(d.apptId); if (a) { a.status = 'done'; a.saleId = d.id; a.statusAt = { ...a.statusAt, done: e.at }; } }
      for (const pay of d.payments || []) {
        if (pay.paymentId) { const py = s.payments.get(pay.paymentId); if (py) py.usedBy = d.id; }
      }
      break;
    }
    case 'sale.refunded': {
      s.refunds.set(d.id, { ...d, at: d.at || e.at, by: e.actor.id });
      s.refundSeq = Math.max(s.refundSeq, d.number);
      const x = s.sales.get(d.saleId);
      if (x) {
        // a cancelled gift card is a debt paid back, not revenue: it stays out of what was refunded of the revenue
        x.refunded += d.amount - (d.liability || 0); x.refundedLiability += d.liability || 0; x.refundIds.push(d.id);
        for (const l of d.lines || []) { const r = x.lineRefunds[l.i] || { qty: 0, amount: 0 }; x.lineRefunds[l.i] = { qty: r.qty + l.qty, amount: r.amount + l.amount }; }
      }
      break;
    }

    case 'payment.created': {
      s.payments.set(d.id, { ...d, status: 'pending', createdAt: e.at });
      if (d.providerRef) s.paymentByRef.set(d.providerRef, d.id);
      // the client pays his cut himself (commands/selfpay.js): the appointment knows its latest payment page
      if (d.self && d.apptId) { const a = s.appts.get(d.apptId); if (a) a.payId = d.id; }
      break;
    }
    case 'payment.succeeded': {
      const py = s.payments.get(d.id);
      if (!py) break;
      // the provider's customer and card ids travel in pii (PAY-01); older events had them in data, and still replay
      Object.assign(py, { status: 'paid', paidAt: e.at, pm: p.pm || d.pm || null, customer: p.customer || d.customer || null, chargeRef: d.chargeRef || py.chargeRef || null });
      // the VAT rate it carries as an advance, frozen when the money arrives (CPT-03, domain/ledger.js advanceRate)
      if (Number.isInteger(d.vat)) py.vat = d.vat;
      if (py.apptId && py.kind === 'deposit') {
        const a = s.appts.get(py.apptId);
        if (a && a.deposit) a.deposit = { ...a.deposit, paid: py.amount, paymentId: py.id };
        // « payer maintenant »: the booking asked nothing; its price paid ahead is carried like a deposit of the whole
        // price from now on (the till deducts it, a cancellation gives it back), marked full for the words
        else if (a && py.full && !a.saleId && ['booked', 'arrived', 'in_chair'].includes(a.status)) a.deposit = { amount: py.amount, paid: py.amount, paymentId: py.id, full: true };
      }
      if (py.apptId && py.kind === 'guarantee') { const a = s.appts.get(py.apptId); if (a) a.guarantee = { paymentId: py.id }; }
      // the charge index for refunds, disputes and payouts (projections/payments.js)
      for (const x of EXTENSIONS) if (Object.hasOwn(x.on, e.type)) x.on[e.type](s, e, d, p);
      break;
    }
    case 'payment.failed': case 'payment.expired': case 'payment.refunded': {
      const py = s.payments.get(d.id);
      if (!py) break;
      // a part given back keeps the rest paid (refundOnline with an amount); an event without one gave back everything
      if (e.type === 'payment.refunded') {
        const before = py.refunded || 0;
        py.refunded = Math.min(py.amount, before + (d.amount ?? py.amount));
        // each refund with its time: the books date a part given back when it was (CPT-03, domain/ledger.js refundsOf)
        if (py.refunded > before) py.refunds = [...(py.refunds || []), { amount: py.refunded - before, at: e.at }];
        if (py.refunded < py.amount) break;
      }
      Object.assign(py, { status: e.type.split('.')[1], endedAt: e.at, reason: d.reason || '' });
      break;
    }

    case 'drawer.opened':
      s.drawer = { id: d.id, openedAt: d.at || e.at, openedBy: e.actor.id, float: d.float, moves: [], day: d.day };
      s.drawers.set(d.id, s.drawer);
      break;
    case 'drawer.moved': if (s.drawer && s.drawer.id === d.drawerId) s.drawer.moves.push({ id: d.id, amount: d.amount, reason: d.reason, at: e.at, by: e.actor.id, ...(d.staffId ? { staffId: d.staffId } : {}) }); break;
    case 'drawer.closed': {
      const x = s.drawers.get(d.drawerId);
      if (x) Object.assign(x, { closedAt: d.at || e.at, closedBy: e.actor.id, counted: d.counted, counts: d.counts, expected: d.expected, diff: d.diff, note: d.note || '' });
      if (s.drawer && s.drawer.id === d.drawerId) s.drawer = null;
      break;
    }
    case 'day.closed':
      s.closures.set(d.day, { ...d, at: d.at || e.at, by: e.actor.id, seal: e.p });
      s.closureSeq = Math.max(s.closureSeq, d.number);
      s.grandTotal = d.grandTotal;
      break;

    case 'giftcard.issued':
      s.giftcards.set(d.id, { ...d, balance: d.amount, issuedAt: e.at, buyer: p.buyer || '', recipient: p.recipient || '', uses: [], status: 'active' });
      s.giftByHash.set(d.codeHash, d.id);
      break;
    case 'giftcard.redeemed': { const g = s.giftcards.get(d.id); if (g) { g.balance -= d.amount; g.uses.push({ saleId: d.saleId, amount: d.amount, at: e.at }); } break; }
    // the hash stays indexed, so the till can say the card was cancelled (and replaced) rather than unknown
    case 'giftcard.voided': { const g = s.giftcards.get(d.id); if (g) Object.assign(g, { status: 'void', voidedAt: e.at, voidReason: d.reason || '', replacedBy: d.replacedBy || null }); break; }
    case 'pack.sold': s.packs.set(d.id, { ...d, used: 0, uses: [], soldAt: e.at }); break;
    case 'pack.used': { const k = s.packs.get(d.id); if (k) { k.used += 1; k.uses.push({ saleId: d.saleId, at: e.at }); } break; }
    case 'pack.returned': { const k = s.packs.get(d.id); if (k && !k.voided) k.used = Math.max(0, k.used - 1); break; }
    // cancelled with a refund: no cut left, so everything that counts what is left (the till, the client file) sees none
    case 'pack.voided': { const k = s.packs.get(d.id); if (k && !k.voided) { k.voided = { at: e.at, left: k.total - k.used, saleId: d.saleId || null, refundId: d.refundId || null }; k.total = k.used; } break; }

    case 'demo.seeded': for (const k of d.days || []) s.demoDays.add(k); break;
    case 'message.queued':
      // an e-mail's subject, button and calendar file (WP-02) travel in pii with its text; so do a WhatsApp template's variables (MSG-02)
      s.messages.set(d.id, { ...d, to: p.to || '', body: p.body || '', ...(p.mail ? { mail: p.mail } : {}), ...(p.wa ? { wa: p.wa } : {}), status: 'queued', at: e.at });
      break;
    case 'message.updated': {
      const m = s.messages.get(d.id);
      if (!m) break;
      Object.assign(m, d.patch, { updatedAt: e.at });
      // a mail's calendar file is needed until it leaves, not in memory for good (a copy: the event's pii stays as hashed)
      if (m.mail && m.mail.attachments && DONE.has(m.status)) { const { attachments, ...rest } = m.mail; m.mail = rest; }
      break;
    }
    default:
      // own keys only: an event type never reaches an inherited method (constructor, __proto__…)
      for (const x of EXTENSIONS) if (Object.hasOwn(x.on, e.type)) x.on[e.type](s, e, d, p);
      break;
  }
  s.eventIds.add(e.id);
  if (CFG.test(e.type)) s.cfgVersion = e.v;
  // dataVersion (version − quiet) stands still for these, and only for these
  if (NO_FIGURES.has(e.type)) s.quiet += e.v - s.version;
  s.version = e.v;
  s.head = e.h;
  // an import writes hundreds of bookings at once: they are not news, and would push the real ones out of the feed
  const imported = e.type === 'appt.booked' && d.source === 'import';
  if (!imported && (FEED.has(e.type) || EXTENSIONS.some((x) => x.item && x.feed?.includes(e.type))) && !(e.actor.t === 'system' && ((e.type !== 'appt.cancelled' && e.type !== 'phone.locked') || e.actor.id === 'seed' || e.actor.id === 'demo'))) {
    s.feed.push({ v: e.v, type: e.type, at: e.at, actor: e.actor, data: e.data });
    if (s.feed.length > 300) s.feed.splice(0, s.feed.length - 300);
  }
}
