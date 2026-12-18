// @ts-check
// The spit. Chickens are cooked in batches; an order may only be promised a chicken that will be out by its pickup time
// and that nobody else was promised. Everything is counted in quarters of a chicken (WHOLE = 4).
//
// `ledger` is the one calculation behind "is there a chicken left for 12h45?", the stock shown in the Comptoir, and the
// warning "il manque 2 poulets pour ce soir": it hands every chicken of the day to what took or reserved it, in time order.
import { WHOLE } from './defaults.js';
import { dayHours } from './hours.js';
import { wdOf } from '../lib/time.js';

const OPEN = new Set(['pending', 'todo', 'ready']);

/** The batches of a day: the ones the team touched, or the usual plan while nobody did. */
export function batchesOf(s, day) {
  const d = s.broche.get(day);
  if (d && d.set) return [...d.batches.values()].sort((a, b) => a.start - b.start);
  const added = d ? [...d.batches.values()] : [];
  return planOf(s, day).concat(added).sort((a, b) => a.start - b.start);
}
/** The usual plan of a day, as batches not yet written in the journal. */
export function planOf(s, day) {
  const ranges = dayHours(s, day).ranges;
  if (!ranges.length) return [];
  const close = ranges[ranges.length - 1][1];
  return (s.settings.broche.plan[wdOf(day)] || []).filter(([start]) => start < close).map(([start, n], i) => ({ id: 'b-' + day + '-' + (i + 1), day, start, n, planned: true }));
}

/**
 * A batch with its state at `clock` ({ day, min }): planned, turning, out, cancelled.
 * With `broche.auto`, a planned batch is taken as started on time and out after the cooking time, so the team touches
 * the screen only when the day differs from the plan. Without it, a batch waits for "Lancée" and its start slides.
 */
export function timeline(s, b, clock) {
  const { cook, auto } = s.settings.broche;
  const past = b.day < clock.day, today = b.day === clock.day, confirmed = b.startedAt != null;
  const late = !confirmed && !auto && today && clock.min > b.start && !b.cancelled;
  const start = confirmed ? b.startedAt : late ? clock.min : b.start;
  const out = b.outAt != null ? b.outAt : start + cook;
  let st = 'planned';
  if (b.cancelled || (past && !auto && !confirmed && b.outAt == null)) st = 'cancelled';
  else if (b.outAt != null || past || (today && (auto || confirmed) && clock.min >= out)) st = 'out';
  else if (confirmed || (auto && today && clock.min >= start)) st = 'turning';
  const pct = st === 'out' ? 100 : st === 'turning' ? Math.max(0, Math.min(99, Math.round(((clock.min - start) / Math.max(1, out - start)) * 100))) : 0;
  return { id: b.id, day: b.day, n: b.n, start, out, st, late, pct, planned: !!b.planned, temp: b.temp ?? null, confirmed };
}

/**
 * Hand out the chickens of `day`.
 * @param {any} s @param {string} day @param {{ day: string, min: number }} clock
 * @param {{ t: number, q: number }|null} [extra] an order being considered
 * @param {string|null} [exclude] an order left out (the one being moved)
 */
export function ledger(s, day, clock, extra = null, exclude = null) {
  const cfg = s.settings.broche, d = s.broche.get(day);
  const batches = batchesOf(s, day).map((b) => timeline(s, b, clock)).filter((b) => b.st !== 'cancelled')
    .map((b) => ({ ...b, exp: cfg.keep > 0 ? b.out + cfg.keep : 1441, cap: b.n * WHOLE, left: b.n * WHOLE, counter: 0, lost: 0, done: 0, held: 0, reserved: 0 }))
    .sort((a, b) => a.exp - b.exp || a.out - b.out);
  const take = (t, q, field, anyway) => {
    let need = q;
    for (const b of batches) { if (need <= 0) break; if (b.out > t || b.exp <= t || b.left <= 0) continue; const x = Math.min(b.left, need); b.left -= x; b[field] += x; need -= x; }
    // it did leave the shop: the count of a batch was wrong, or one came out early. Reality wins over the plan.
    if (need > 0 && anyway) for (const b of batches) { if (need <= 0) break; if (b.left <= 0) continue; const x = Math.min(b.left, need); b.left -= x; b[field] += x; need -= x; }
    return need;
  };
  // 1. what already left over the counter, or was lost. A correction (−1) undoes the latest sale.
  const sold = [];
  for (const c of d ? d.counter : []) {
    if (c.q > 0) sold.push({ t: c.at, q: c.q });
    else { let back = -c.q; while (back > 0 && sold.length) { const l = sold[sold.length - 1]; const x = Math.min(l.q, back); l.q -= x; back -= x; if (!l.q) sold.pop(); } }
  }
  for (const c of sold) take(c.t, c.q, 'counter', true);
  for (const l of d ? d.loss : []) take(l.at, l.q, 'lost', true);
  // 2. the counter's share of each batch, out of the orders' reach
  for (const b of batches) { b.held = Math.min(b.left, Math.max(0, cfg.walkin * WHOLE - b.counter)); b.left -= b.held; }
  // 3. the orders, in the order they are picked up
  const demands = [];
  for (const id of s.byDay.get(day) || []) {
    const o = s.orders.get(id);
    if (!o || id === exclude || !o.quarters) continue;
    if (o.status === 'done') demands.push({ id, t: Math.min(o.slot, o.doneMin ?? o.slot), q: o.quarters, done: true, v: o.v });
    else if (OPEN.has(o.status)) demands.push({ id, t: o.slot, q: o.quarters, done: false, v: o.v });
  }
  if (extra && extra.q > 0) demands.push({ id: '', t: extra.t, q: extra.q, done: false, v: Infinity });
  demands.sort((a, b) => a.t - b.t || (a.done ? 0 : 1) - (b.done ? 0 : 1) || a.v - b.v);
  const short = [];
  let unmet = 0;
  for (const x of demands) {
    const miss = take(x.t, x.q, x.done ? 'done' : 'reserved', x.done);
    if (miss > 0 && !x.done) { short.push({ id: x.id, t: x.t, q: miss }); unmet += miss; }
  }
  return { batches: batches.sort((a, b) => a.start - b.start), short, unmet };
}

/** Whether `q` quarters can be promised for `t` without taking a chicken someone else was promised. */
export function fits(s, day, clock, t, q, exclude = null) {
  if (q <= 0) return true;
  return ledger(s, day, clock, { t, q }, exclude).unmet <= ledger(s, day, clock, null, exclude).unmet;
}
/** The most quarters that can still be promised for `t` (up to `max`). */
export function roomAt(s, day, clock, t, max = 40) {
  let lo = 0, hi = max;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(s, day, clock, t, mid)) lo = mid; else hi = mid - 1; }
  return lo;
}

/** The numbers of the Broche screen, in quarters. */
export function stock(s, day, clock) {
  const L = ledger(s, day, clock), d = s.broche.get(day);
  const sum = (list, f) => list.reduce((n, b) => n + f(b), 0);
  const outNow = L.batches.filter((b) => b.st === 'out'), live = outNow.filter((b) => day !== clock.day || b.exp > clock.min);
  const counter = Math.max(0, sum(d ? d.counter : [], (c) => c.q)), lost = sum(d ? d.loss : [], (l) => l.q);
  let reservedAll = 0, doneQ = 0;
  for (const id of s.byDay.get(day) || []) { const o = s.orders.get(id); if (!o) continue; if (OPEN.has(o.status)) reservedAll += o.quarters; else if (o.status === 'done') doneQ += o.quarters; }
  const turning = L.batches.filter((b) => b.st === 'turning');
  return {
    cooked: sum(outNow, (b) => b.cap), planned: sum(L.batches, (b) => b.cap),
    counter, lost, handed: doneQ, gone: counter + lost + doneQ,
    reserved: sum(outNow, (b) => b.reserved), reservedAll,
    free: sum(live, (b) => b.left + b.held),
    stale: sum(outNow.filter((b) => !live.includes(b)), (b) => b.left + b.held),
    turning: sum(turning, (b) => b.cap), nextOut: turning.length ? Math.min(...turning.map((b) => b.out)) : null,
    short: L.short, unmet: L.unmet, batches: L.batches
  };
}
