// @ts-check
// The figures. Everything is computed from the journal's orders and the spit's counts: one calculation for the day
// screen, the reports and the morning summary, so they always agree.
//
// The Comptoir is not a cash register: "encaissé" is the value of the orders handed over, as the team marked them. The
// shop's own till remains the accounting record.
import { stock } from './broche.js';
import { addDays, wdOf } from '../lib/time.js';

/** @param {{ day: string, min: number }} clock */
export function dayFigures(s, day, clock) {
  const f = { day, orders: 0, done: 0, open: 0, pending: 0, cancelled: 0, noshow: 0, revenue: 0, expected: 0, missed: 0, site: 0, tel: 0, comptoir: 0,
    /** @type {Record<string, number>} */ pay: {}, /** @type {Record<string, { n: string, q: number, total: number }>} */ items: {}, /** @type {Record<number, number>} */ hours: {} };
  for (const id of s.byDay.get(day) || []) {
    const o = s.orders.get(id);
    if (!o) continue;
    if (o.status === 'cancelled') { f.cancelled++; continue; }
    if (o.status === 'noshow') { f.noshow++; f.missed += o.total; continue; }
    f.orders++; f[o.source] = (f[o.source] || 0) + 1;
    f.hours[Math.floor(o.slot / 60)] = (f.hours[Math.floor(o.slot / 60)] || 0) + 1;
    if (o.status === 'done') { f.done++; f.revenue += o.total; const k = o.pay || 'non précisé'; f.pay[k] = (f.pay[k] || 0) + o.total; }
    else { f.open++; f.expected += o.total; if (o.status === 'pending') f.pending++; }
    for (const l of o.lines) { const x = f.items[l.k] || (f.items[l.k] = { n: l.n, q: 0, total: 0 }); x.q += l.q; x.total += l.q * l.p; }
  }
  const st = stock(s, day, clock), past = day < clock.day;
  const whole = s.items.get('entier');
  return { ...f, basket: f.done ? Math.round(f.revenue / f.done) : 0,
    cooked: st.cooked, planned: st.planned, counter: st.counter, lost: st.lost, handed: st.handed, sold: st.counter + st.handed, reservedAll: st.reservedAll, unmet: st.unmet,
    waste: past ? Math.max(0, st.cooked - st.gone) : st.stale,
    /** an estimate: the counter's chickens at the price of a whole one */
    counterEst: Math.round((st.counter / 4) * (whole ? whole.price : 0)) };
}

/** A period, day by day and in total. */
export function report(s, from, to, clock) {
  const days = [], total = { orders: 0, done: 0, cancelled: 0, noshow: 0, revenue: 0, counterEst: 0, sold: 0, cooked: 0, waste: 0, site: 0, tel: 0, comptoir: 0 };
  /** @type {Record<string, any>} */ const items = {}, pay = {};
  /** @type {Record<number, number>} */ const hours = {}, weekdays = {};
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const f = dayFigures(s, day, clock);
    if (!f.orders && !f.cooked && !f.cancelled && !f.noshow) continue;
    days.push({ day, orders: f.orders, done: f.done, revenue: f.revenue, counterEst: f.counterEst, sold: f.sold, cooked: f.cooked, waste: f.waste, noshow: f.noshow, cancelled: f.cancelled });
    for (const k of Object.keys(total)) total[k] += f[k] || 0;
    for (const [k, x] of Object.entries(f.items)) { const t = items[k] || (items[k] = { n: x.n, q: 0, total: 0 }); t.q += x.q; t.total += x.total; }
    for (const [k, v] of Object.entries(f.pay)) pay[k] = (pay[k] || 0) + v;
    for (const [h, n] of Object.entries(f.hours)) hours[+h] = (hours[+h] || 0) + n;
    weekdays[wdOf(day)] = (weekdays[wdOf(day)] || 0) + f.revenue;
  }
  const taken = total.orders + total.noshow;
  return { from, to, days, total: { ...total, basket: total.done ? Math.round(total.revenue / total.done) : 0, noShowRate: taken ? Math.round((total.noshow / taken) * 1000) / 10 : 0, siteShare: total.orders ? Math.round((total.site / total.orders) * 100) : 0 },
    items: Object.entries(items).map(([k, x]) => ({ k, ...x })).sort((a, b) => b.total - a.total), pay, hours, weekdays };
}
export function reportCsv(r) {
  const eur = (c) => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['Jour', 'Commandes', 'Remises', 'Encaissé (commandes)', 'Comptoir (estimation)', 'Poulets cuits', 'Poulets vendus', 'Restants', 'Pas venus', 'Annulées']];
  for (const d of r.days) rows.push([d.day, d.orders, d.done, eur(d.revenue), eur(d.counterEst), d.cooked / 4, d.sold / 4, d.waste / 4, d.noshow, d.cancelled]);
  return '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n') + '\r\n';
}
