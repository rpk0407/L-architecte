// @ts-check
// What leaves the server: the shape of each screen's data. A view never shows more than its reader may see.
import { hm, fmtPhone, fold } from '../lib/util.js';
import { addDays, dayLabel, dayWord, holidays, localParts, tsOf } from '../lib/time.js';
import { dayHours, shopStatus } from './hours.js';
import { stock } from './broche.js';
import { slotsOf, orderDays, available, priceOf, priceLines } from './slots.js';
import { tasks } from './tasks.js';
import { dayFigures } from './report.js';
import { can, ROLES, CAPS } from './permissions.js';
import { ALLERGENS, CATEGORIES, PAYMENTS } from './defaults.js';

const clockOf = (now) => { const t = localParts(now); return { day: t.day, min: t.min }; };
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');

function itemView(s, it, day) {
  const c = s.cartes.get(day), e = c && c.items[it.id];
  return { id: it.id, name: it.name, short: it.short, price: priceOf(s, it.id, day), unit: it.unit, cat: it.cat, fixed: !!it.fixed, orderable: !!it.orderable, quarters: it.quarters || 0,
    allergens: it.allergens || [], photo: it.photo || '', on: available(s, it.id, day), left: e && typeof e.left === 'number' ? e.left : null, order: it.order || 50,
    ...(it.from || it.until ? { from: it.from || '', until: it.until || '' } : {}), ...(it.notice ? { notice: it.notice } : {}) };
}
const sorted = (s) => [...s.items.values()].filter((it) => it.active).sort((a, b) => (a.order || 50) - (b.order || 50) || a.name.localeCompare(b.name));

/** Everything the public site needs to draw itself: open or closed, the carte, what is sold out. */
export function vitrine(s, now) {
  const clock = clockOf(now), today = clock.day, cfg = s.settings.orders;
  const paused = s.pause.until > now, carte = s.cartes.get(today);
  const upcoming = [];
  const hol = { ...holidays(+today.slice(0, 4)), ...holidays(+today.slice(0, 4) + 1) };
  for (let i = 0; i <= 21; i++) {
    const day = addDays(today, i), h = dayHours(s, day);
    if (h.why !== 'weekly' || hol[day]) upcoming.push({ day, label: cap(dayLabel(day)), name: h.label, closed: !h.ranges.length, hours: h.ranges, undecided: h.undecided });
  }
  return {
    v: s.version, now: clock, shop: { ...s.settings.shop, ...shopStatus(s, now) }, hours: s.settings.hours, today: dayHours(s, today).ranges, upcoming,
    online: { on: cfg.online && !paused, paused, until: paused ? hm(localParts(s.pause.until).min) : '', message: !cfg.online ? 'Les commandes en ligne sont fermées pour le moment. Appelez-nous.' : paused ? `Beaucoup de monde : les commandes en ligne reprennent à ${hm(localParts(s.pause.until).min)}.` : '' },
    limits: { maxPerLine: cfg.maxPerLine, maxChickens: cfg.maxQuarters / 4, lead: cfg.lead, cancelUntil: cfg.cancelUntil },
    items: sorted(s).filter((it) => it.fixed || it.orderable).map((it) => itemView(s, it, today)),
    carte: { day: today, published: !!carte, plats: carte ? sorted(s).filter((it) => !it.fixed && carte.items[it.id]).map((it) => itemView(s, it, today)) : [] }
  };
}

/** The slots of every day an order can be placed for, for a basket. */
export function slotsView(s, now, lines, { staff = false, exclude = null } = {}) {
  const clock = clockOf(now);
  return orderDays(s, clock).map((day) => {
    const p = priceLines(s, day, lines, { staff });
    const slots = slotsOf(s, day, clock, p.quarters, { staff, exclude });
    return { day, label: cap(dayWord(day, clock.day)), date: cap(dayLabel(day)), problems: p.problems.map((x) => ({ k: x.k, name: x.name, why: x.why })), total: p.total,
      slots: slots.filter((x) => x.why !== 'past').map((x) => (staff ? x : { m: x.m, ok: x.ok && !p.problems.length })) };
  });
}

/** The client's own page (the link in the confirmation). */
export function orderPublic(s, o, now) {
  const mayChange = ['pending', 'todo'].includes(o.status) && tsOf(o.day, o.slot) - now >= s.settings.orders.cancelUntil * 60000;
  return { code: o.code, name: o.name, day: o.day, date: cap(dayLabel(o.day)), when: dayWord(o.day, localParts(now).day), slot: o.slot, lines: o.lines, total: o.total, cut: o.cut, status: o.status,
    mayChange, cancelUntil: s.settings.orders.cancelUntil, delay: o.delay || 0, shop: { name: s.settings.shop.name, address: s.settings.shop.address, phone: s.settings.shop.phone } };
}

function orderRow(s, o, clock, short) {
  const c = o.cid ? s.clients.get(o.cid) : null, cfg = s.settings.orders;
  return { id: o.id, code: o.code, day: o.day, slot: o.slot, name: o.name || (o.erased ? 'Client effacé' : 'Sans nom'), phone: fmtPhone(o.phone), tel: o.phone, lines: o.lines, total: o.total, quarters: o.quarters, cut: o.cut,
    source: o.source, status: o.status, note: o.note, staffNote: o.staffNote || '', isNew: !o.seen, at: o.at, readyAt: o.readyAt || 0, doneAt: o.doneAt || 0, pay: o.pay || null, moved: o.moved, delay: o.delay || 0,
    why: o.cancel ? o.cancel.why : '', cancelledBy: o.cancel ? o.cancel.by : '',
    late: o.day === clock.day && ['todo', 'ready'].includes(o.status) && o.slot + cfg.lateAfter <= clock.min, short: short.has(o.id),
    client: c ? { id: c.id, orders: c.orders, noShows: c.noShows, note: c.note, blocked: c.blocked } : null,
    what: o.lines.map((l) => l.q + ' × ' + ((s.items.get(l.k) || {}).short || l.n)).join(', ') + (o.cut === 'decoupe' ? ' · découpé' : '') };
}

/** The Comptoir's day: orders, the spit, what to handle, the figures. */
export function board(s, day, now, caps) {
  const clock = clockOf(now), today = clock.day, st = stock(s, day, clock), short = new Set(st.short.map((x) => x.id));
  const orders = (s.byDay.get(day) || []).map((id) => s.orders.get(id)).filter(Boolean).sort((a, b) => a.slot - b.slot || a.at - b.at).map((o) => orderRow(s, o, clock, short));
  const upcoming = [];
  for (let i = 1; i <= s.settings.orders.daysAhead; i++) {
    const d = addDays(today, i), list = (s.byDay.get(d) || []).map((id) => s.orders.get(id)).filter((o) => o && ['pending', 'todo', 'ready'].includes(o.status));
    if (list.length) upcoming.push({ day: d, label: cap(dayWord(d, today)), n: list.length, total: list.reduce((n, o) => n + o.total, 0), quarters: list.reduce((n, o) => n + o.quarters, 0) });
  }
  const carte = s.cartes.get(day);
  return {
    v: s.version, now: clock, day, isToday: day === today, label: cap(dayLabel(day)), shop: shopStatus(s, now), hours: dayHours(s, day),
    pause: s.pause.until > now ? { until: hm(localParts(s.pause.until).min), why: s.pause.why } : null,
    orders, upcoming,
    broche: { ...st, batches: st.batches.map((b) => ({ id: b.id, n: b.n, start: b.start, out: b.out, st: b.st, pct: b.pct, late: b.late, temp: b.temp, left: b.left + b.held, reserved: b.reserved })), auto: s.settings.broche.auto, cook: s.settings.broche.cook, batch: s.settings.broche.batch, short: st.short },
    tasks: day === today ? tasks(s, now, clock, caps) : [],
    carte: { day, published: !!carte, at: carte ? carte.at : 0, items: sorted(s).filter((it) => !it.menu).map((it) => ({ ...itemView(s, it, day), inCarte: !!(carte && carte.items[it.id]), off: (s.off.get(day) || new Set()).has(it.id) })) },
    figures: can(caps, 'figures.read') ? dayFigures(s, day, clock) : null
  };
}

/** What the Comptoir loads once: who is signed in, what they may do, the lists the forms need. */
export function bootstrap(s, staff, caps, now) {
  const team = can(caps, 'team.write');
  return {
    me: { id: staff.id, name: staff.name, role: staff.role, roleLabel: ROLES[staff.role], email: staff.email, hasPin: !!staff.pin }, caps: [...caps], now: clockOf(now),
    shop: s.settings.shop, settings: can(caps, 'settings.write') ? s.settings : { orders: { step: s.settings.orders.step }, broche: { batch: s.settings.broche.batch, cook: s.settings.broche.cook, auto: s.settings.broche.auto } },
    roles: ROLES, capLabels: CAPS, allergens: ALLERGENS, categories: CATEGORIES, payments: PAYMENTS,
    team: team ? [...s.staff.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, email: p.email, phone: fmtPhone(p.phone), active: p.active, hasPin: !!p.pin, hasPwd: !!p.pwd })) : [],
    devices: team ? [...s.devices.values()].filter((d) => !d.revoked).map((d) => ({ id: d.id, label: d.label, at: d.at })) : [],
    exceptions: [...s.exceptions].filter(([day]) => day >= clockOf(now).day).sort().map(([day, e]) => ({ day, label: cap(dayLabel(day)), name: e.label, closed: e.closed, hours: e.hours }))
  };
}

export function clientView(s, c, full = false) {
  const orders = full ? [...s.orders.values()].filter((o) => o.cid === c.id).sort((a, b) => b.at - a.at).slice(0, 30).map((o) => ({ id: o.id, code: o.code, day: o.day, slot: o.slot, total: o.total, status: o.status, what: o.lines.map((l) => l.q + ' × ' + l.n).join(', ') })) : undefined;
  return { id: c.id, name: c.name, phone: fmtPhone(c.phone), email: c.email, note: c.note, orders: c.orders, spent: c.spent, noShows: c.noShows, cancels: c.cancels, first: c.first, last: c.last, blocked: c.blocked, optin: c.optin, history: orders };
}
/** Clients by name or number, the most recent first. */
export function searchClients(s, q, limit = 40) {
  const f = fold(q), digits = String(q || '').replace(/\D/g, '');
  const list = [...s.clients.values()].filter((c) => !f || fold(c.name).includes(f) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits.replace(/^0/, ''))));
  return list.sort((a, b) => b.last - a.last).slice(0, limit).map((c) => clientView(s, c));
}
/** The event menu and the meal trays, for the site's catering page (and the Comptoir's request form). */
export function traiteurView(s, now) {
  const t = s.settings.traiteur || { on: false, notice: 24, delivery: true, plateau: { on: false } }, groups = [];
  for (const it of sorted(s)) {
    if (it.menu !== 'evenement') continue;
    let g = groups.find((x) => x.title === it.group);
    if (!g) { g = { title: it.group, items: [] }; groups.push(g); }
    g.items.push({ id: it.id, name: it.name, unit: it.unit || '1', price: it.price, allergens: it.allergens || [] });
  }
  const today = clockOf(now).day;
  return { on: !!t.on, notice: t.notice, first: addDays(today, Math.ceil(t.notice / 24)), last: addDays(today, 365), delivery: !!t.delivery, phone: s.settings.shop.phone, groups, plateau: t.plateau && t.plateau.on ? t.plateau : null };
}
export function inquiryView(q) {
  return { id: q.id, code: q.code, kind: q.kind, lines: q.lines || [], trays: q.trays || [], estimate: q.estimate || 0, time: q.time ?? null, address: q.address || '', date: q.date, dateLabel: q.date ? cap(dayLabel(q.date)) : '', guests: q.guests, budget: q.budget, status: q.status, source: q.source, name: q.name || (q.erased ? 'Client effacé' : ''), phone: fmtPhone(q.phone), tel: q.phone, email: q.email,
    message: q.message, at: q.at, touched: q.touched, notes: q.notes, quote: q.quote, why: q.why || '' };
}
export function messageView(m) { return { id: m.id, kind: m.kind, channel: m.channel, to: m.channel === 'sms' ? fmtPhone(m.to) : m.to, text: m.text, status: m.status, sim: !!m.sim, at: m.at, sentAt: m.sentAt || 0, error: m.error || '', ref: m.ref }; }
