// @ts-check
// The projection: the shop as it is now, rebuilt by applying every event of the journal in order. Screens and rules read
// it; only `evolve` writes it. A reducer never refuses: the rules are checked before the event exists (commands/).
import { GENESIS, piiOf } from './journal.js';

export function emptyState() {
  return {
    version: 0, head: GENESIS, at: 0,
    /** @type {any} */ settings: null,
    /** day → { closed?: true, hours?: number[][], label: string } */
    exceptions: new Map(),
    /** @type {Map<string, any>} */ items: new Map(),
    /** day → Set of item ids marked sold out that day */
    off: new Map(),
    /** day → { at, by, items: { [id]: { on: boolean, price?: number, left?: number } } } */
    cartes: new Map(),
    /** day → { batches: Map<id, batch>, counter: [{ at, q }], loss: [{ at, q, why }] } */
    broche: new Map(),
    /** @type {Map<string, any>} */ orders: new Map(),
    /** day → order ids */ byDay: new Map(),
    byCode: new Map(), byRid: new Map(),
    /** @type {Map<string, any>} */ clients: new Map(),
    byPhone: new Map(),
    /** @type {Map<string, any>} */ inquiries: new Map(),
    /** @type {Map<string, any>} */ staff: new Map(),
    byEmail: new Map(),
    /** @type {Map<string, any>} */ devices: new Map(),
    byDeviceHash: new Map(),
    /** @type {Map<string, any>} */ outbox: new Map(),
    /** tasks a manager waved away: key → day */ dismissed: new Map(),
    /** what the nightly close wrote: day → summary */ closed: new Map(),
    pause: { until: 0, why: '' },
    /** last run of each background step: name → day or timestamp */ ran: new Map()
  };
}
/** @typedef {ReturnType<typeof emptyState>} State */

const dayBroche = (s, day) => { let d = s.broche.get(day); if (!d) { d = { batches: new Map(), counter: [], loss: [] }; s.broche.set(day, d); } return d; };
const merge = (a, b) => { for (const k of Object.keys(b)) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge({ ...a[k] }, b[k]) : b[k]; return a; };
function unlist(s, o) { const l = s.byDay.get(o.day); if (l) { const i = l.indexOf(o.id); if (i >= 0) l.splice(i, 1); } }
function list(s, o) { let l = s.byDay.get(o.day); if (!l) { l = []; s.byDay.set(o.day, l); } l.push(o.id); }

/** @type {Record<string, (s: State, d: any, e: any, pii: any) => void>} */
const R = {
  'shop.opened'(s, d) { s.settings = d.settings; for (const it of d.catalog) s.items.set(it.id, it); },
  'settings.changed'(s, d) { s.settings = merge({ ...s.settings }, d.patch); },
  'hours.exception'(s, d) { s.exceptions.set(d.day, { closed: !!d.closed, hours: d.hours || null, label: d.label || '' }); },
  'hours.exception.removed'(s, d) { s.exceptions.delete(d.day); },
  'orders.paused'(s, d) { s.pause = { until: d.until, why: d.why || '' }; },

  'item.saved'(s, d) { s.items.set(d.id, { ...(s.items.get(d.id) || {}), ...d }); },
  'item.availability'(s, d) { let set = s.off.get(d.day); if (!set) { set = new Set(); s.off.set(d.day, set); } if (d.on) set.delete(d.id); else set.add(d.id); },
  'carte.published'(s, d, e) { s.cartes.set(d.day, { at: e.at, by: e.actor.id, items: d.items }); },
  'carte.left'(s, d) { const c = s.cartes.get(d.day); if (c && c.items[d.id]) c.items[d.id].left = d.left; },

  'broche.day'(s, d) { const b = dayBroche(s, d.day); b.set = true; for (const x of d.batches) b.batches.set(x.id, { id: x.id, day: d.day, start: x.start, n: x.n, planned: true }); },
  'batch.added'(s, d) { dayBroche(s, d.day).batches.set(d.id, { id: d.id, day: d.day, start: d.start, n: d.n, startedAt: d.started ? d.start : undefined }); },
  'batch.changed'(s, d) { const b = dayBroche(s, d.day).batches.get(d.id); if (b) { if (d.n != null) b.n = d.n; if (d.start != null) b.start = d.start; } },
  'batch.started'(s, d) { const b = dayBroche(s, d.day).batches.get(d.id); if (b) b.startedAt = d.at; },
  'batch.out'(s, d) { const b = dayBroche(s, d.day).batches.get(d.id); if (b) { b.outAt = d.at; if (b.startedAt == null) b.startedAt = Math.min(b.start, d.at); if (d.temp != null) b.temp = d.temp; } },
  'batch.cancelled'(s, d) { const b = dayBroche(s, d.day).batches.get(d.id); if (b) b.cancelled = true; },
  'broche.counter'(s, d) { dayBroche(s, d.day).counter.push({ at: d.at, q: d.q }); },
  'broche.loss'(s, d) { dayBroche(s, d.day).loss.push({ at: d.at, q: d.q, why: d.why || '' }); },
  'day.closed'(s, d) { s.closed.set(d.day, d); },

  'order.placed'(s, d, e, pii) {
    const o = { id: d.id, code: d.code, day: d.day, slot: d.slot, lines: d.lines, total: d.total, quarters: d.quarters, cut: d.cut || 'entier', source: d.source, status: d.status,
      cid: d.cid || null, name: pii.name || '', phone: pii.phone || '', email: pii.email || '', note: pii.note || '', at: e.at, v: e.v, by: e.actor.t === 'staff' ? e.actor.id : null, seen: d.source !== 'site', moved: 0 };
    s.orders.set(o.id, o); s.byCode.set(o.code, o.id); if (d.rid) s.byRid.set(d.rid, o.id); list(s, o);
    if (d.cid) {
      let c = s.clients.get(d.cid);
      if (!c) { c = { id: d.cid, name: '', phone: '', email: '', note: '', orders: 0, spent: 0, noShows: 0, cancels: 0, first: e.at, last: e.at, blocked: false, optin: false }; s.clients.set(c.id, c); }
      if (pii.name) c.name = pii.name;
      if (pii.phone) { c.phone = pii.phone; s.byPhone.set(pii.phone, c.id); }
      if (pii.email) c.email = pii.email;
      c.orders += 1; c.last = e.at;
    }
    for (const l of d.lines) { const c = s.cartes.get(d.day); if (c && c.items[l.k] && typeof c.items[l.k].left === 'number') c.items[l.k].left = Math.max(0, c.items[l.k].left - l.q); }
  },
  'order.accepted'(s, d) { const o = s.orders.get(d.id); if (o) { o.status = 'todo'; o.seen = true; } },
  'order.changed'(s, d, e, pii) {
    const o = s.orders.get(d.id); if (!o) return;
    if (d.day && d.day !== o.day) { unlist(s, o); o.day = d.day; list(s, o); }
    if (d.slot != null && d.slot !== o.slot) { o.slot = d.slot; o.moved += 1; o.lateTold = false; }
    if (d.lines) { o.lines = d.lines; o.total = d.total; o.quarters = d.quarters; }
    if (d.cut) o.cut = d.cut;
    if (d.status) o.status = d.status;
    if ('note' in pii) o.note = pii.note;
    if ('staffNote' in pii) o.staffNote = pii.staffNote;
    if (d.delay != null) o.delay = d.delay;
  },
  'order.ready'(s, d, e) { const o = s.orders.get(d.id); if (o) { o.status = 'ready'; o.readyAt = e.at; o.seen = true; } },
  'order.done'(s, d, e) {
    const o = s.orders.get(d.id); if (!o) return;
    o.status = 'done'; o.doneAt = e.at; o.doneMin = d.at; o.pay = d.pay || null; o.seen = true;
    const c = o.cid && s.clients.get(o.cid); if (c) c.spent += o.total;
  },
  'order.reverted'(s, d) {
    const o = s.orders.get(d.id); if (!o) return;
    const c = o.cid && s.clients.get(o.cid);
    if (c && o.status === 'done') c.spent -= o.total;
    if (c && o.status === 'noshow') c.noShows = Math.max(0, c.noShows - 1);
    if (c && o.status === 'cancelled') c.cancels = Math.max(0, c.cancels - 1);
    o.status = d.to; delete o.doneAt; delete o.doneMin; delete o.pay; delete o.cancel;
    if (d.to === 'todo') delete o.readyAt;
  },
  'order.cancelled'(s, d, e) {
    const o = s.orders.get(d.id); if (!o) return;
    o.status = 'cancelled'; o.cancel = { by: d.by, why: d.why || '', at: e.at }; if (d.by !== 'client') o.seen = true; else o.seen = false;
    const c = o.cid && s.clients.get(o.cid); if (c) c.cancels += 1;
  },
  'order.noshow'(s, d, e) {
    const o = s.orders.get(d.id); if (!o) return;
    o.status = 'noshow'; o.cancel = { by: d.auto ? 'system' : 'staff', why: 'Pas venu', at: e.at };
    const c = o.cid && s.clients.get(o.cid); if (c) c.noShows += 1;
  },
  'order.seen'(s, d) { for (const id of d.ids) { const o = s.orders.get(id); if (o) o.seen = true; } },

  'client.noted'(s, d, e, pii) { const c = s.clients.get(d.id); if (c) { if ('note' in pii) c.note = pii.note; if ('name' in pii) c.name = pii.name; if ('email' in pii) c.email = pii.email; } },
  'client.flag'(s, d) { const c = s.clients.get(d.id); if (c) { if (d.blocked != null) c.blocked = d.blocked; if (d.optin != null) c.optin = d.optin; if (d.forgive) c.noShows = 0; } },
  'client.erased'(s, d) {
    const c = s.clients.get(d.id); if (!c) return;
    if (c.phone) s.byPhone.delete(c.phone);
    s.clients.delete(d.id);
    for (const o of s.orders.values()) if (o.cid === d.id) { o.name = ''; o.phone = ''; o.email = ''; o.note = ''; o.staffNote = ''; o.erased = true; }
    for (const q of s.inquiries.values()) if (q.cid === d.id) { q.name = ''; q.phone = ''; q.email = ''; q.message = ''; q.address = ''; q.notes = []; q.quote = q.quote ? { ...q.quote, text: '' } : null; q.erased = true; }
    for (const m of s.outbox.values()) if (m.cid === d.id) { m.to = ''; m.text = ''; }
  },

  'inquiry.received'(s, d, e, pii) {
    s.inquiries.set(d.id, { id: d.id, code: d.code, kind: d.kind, date: d.date || '', guests: d.guests || 0, budget: d.budget || 0, status: 'new', cid: d.cid || null, source: d.source || 'site', rid: d.rid || '',
      lines: d.lines || [], trays: d.trays || [], estimate: d.estimate || 0, time: d.time ?? null, address: pii.address || '',
      name: pii.name || '', phone: pii.phone || '', email: pii.email || '', message: pii.message || '', at: e.at, v: e.v, notes: [], quote: null, touched: e.at });
    if (d.cid && !s.clients.has(d.cid)) {
      s.clients.set(d.cid, { id: d.cid, name: pii.name || '', phone: pii.phone || '', email: pii.email || '', note: '', orders: 0, spent: 0, noShows: 0, cancels: 0, first: e.at, last: e.at, blocked: false, optin: false });
      if (pii.phone) s.byPhone.set(pii.phone, d.cid);
    }
  },
  'inquiry.status'(s, d, e, pii) {
    const q = s.inquiries.get(d.id); if (!q) return;
    q.status = d.status; q.touched = e.at; delete q.nudged;
    if (d.status === 'quoted') q.quote = { amount: d.amount || 0, deposit: d.deposit || 0, text: pii.text || '', at: e.at };
    if (d.date) q.date = d.date; if (d.guests) q.guests = d.guests; if (d.why) q.why = d.why;
  },
  'inquiry.noted'(s, d, e, pii) { const q = s.inquiries.get(d.id); if (q) { q.notes.push({ at: e.at, by: e.actor.n || '', text: pii.note || '' }); q.touched = e.at; } },
  'inquiry.nudged'(s, d) { const q = s.inquiries.get(d.id); if (q) q.nudged = true; },

  'staff.added'(s, d, e, pii) {
    s.staff.set(d.id, { id: d.id, role: d.role, name: pii.name || '', email: pii.email || '', phone: pii.phone || '', active: true, pwd: '', pin: '', revokedAt: 0, at: e.at });
    if (pii.email) s.byEmail.set(pii.email, d.id);
  },
  'staff.changed'(s, d, e, pii) {
    const p = s.staff.get(d.id); if (!p) return;
    if (d.role) p.role = d.role;
    if (d.active != null) { p.active = d.active; if (!d.active) p.revokedAt = e.at; }
    if ('name' in pii) p.name = pii.name;
    if ('phone' in pii) p.phone = pii.phone;
    if ('email' in pii) { if (p.email) s.byEmail.delete(p.email); p.email = pii.email; if (p.email) s.byEmail.set(p.email, p.id); }
  },
  'staff.secret'(s, d, e) { const p = s.staff.get(d.id); if (p) { p[d.kind] = d.hash; if (d.signOut) p.revokedAt = e.at; } },
  'staff.revoked'(s, d, e) { const p = s.staff.get(d.id); if (p) p.revokedAt = e.at; },
  'device.added'(s, d, e) { s.devices.set(d.id, { id: d.id, label: d.label, hash: d.hash, at: e.at, by: e.actor.id, revoked: false }); s.byDeviceHash.set(d.hash, d.id); },
  'device.revoked'(s, d) { const x = s.devices.get(d.id); if (x) { x.revoked = true; s.byDeviceHash.delete(x.hash); } },

  'msg.queued'(s, d, e, pii) { s.outbox.set(d.id, { id: d.id, kind: d.kind, channel: d.channel, ref: d.ref || '', cid: d.cid || null, due: d.due || e.at, to: pii.to || '', subject: pii.subject || '', text: pii.text || '', status: 'queued', tries: 0, at: e.at }); },
  'msg.claimed'(s, d) { const m = s.outbox.get(d.id); if (m) m.lock = d.until; },
  'msg.sent'(s, d, e) { const m = s.outbox.get(d.id); if (m) { delete m.lock; m.status = 'sent'; m.sentAt = e.at; m.sim = !!d.sim; m.tries += 1; } },
  'msg.failed'(s, d) { const m = s.outbox.get(d.id); if (m) { delete m.lock; m.tries += 1; m.error = d.error || ''; if (d.final) m.status = 'failed'; else m.due = d.retryAt; } },
  'msg.dropped'(s, d) { const m = s.outbox.get(d.id); if (m) m.status = 'dropped'; },

  'task.dismissed'(s, d) { s.dismissed.set(d.key, d.day); },
  'step.ran'(s, d) { s.ran.set(d.step, d.mark); }
};

/** Apply one event. Unknown types are kept in the journal and ignored here (an older server reading a newer journal). */
export function evolve(s, e) {
  const r = R[e.type];
  if (r) r(s, e.data || {}, e, piiOf(e.pii));
  s.version = e.v; s.head = e.h; s.at = e.at;
  return s;
}
export const EVENT_TYPES = Object.keys(R);
