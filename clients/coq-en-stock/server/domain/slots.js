// @ts-check
// Pickup slots, and what can be ordered when.
import { dayHours } from './hours.js';
import { fits } from './broche.js';
import { addDays } from '../lib/time.js';

const TAKES = new Set(['pending', 'todo', 'ready', 'done']);

/** The slot times of a day (minutes since midnight). */
export function slotTimes(s, day) {
  const { step, firstAfterOpen, lastBeforeClose } = s.settings.orders, out = [];
  for (const [a, b] of dayHours(s, day).ranges) for (let m = a + firstAfterOpen; m <= b - lastBeforeClose; m += step) out.push(m);
  return out;
}
/** How many orders each slot of a day already holds. */
export function slotLoad(s, day, exclude = null) {
  const n = new Map();
  for (const id of s.byDay.get(day) || []) { const o = s.orders.get(id); if (o && id !== exclude && TAKES.has(o.status)) n.set(o.slot, (n.get(o.slot) || 0) + 1); }
  return n;
}
/**
 * Each slot of a day for an order of `quarters`: free, or why not ('past', 'full', 'stock').
 * `staff`: an order taken at the counter or on the phone may be for right now and may go over the slot's count
 * (the person at the counter sees the queue); the chickens' rule holds for everyone.
 */
export function slotsOf(s, day, clock, quarters, { staff = false, exclude = null } = {}) {
  const o = s.settings.orders, load = slotLoad(s, day, exclude);
  return slotTimes(s, day).map((m) => {
    const n = load.get(m) || 0;
    let why = '';
    if (day < clock.day || (day === clock.day && m < clock.min + (staff ? -o.step : o.lead))) why = 'past';
    else if (!staff && n >= o.perSlot) why = 'full';
    else if (quarters > 0 && !fits(s, day, clock, m, quarters, exclude)) why = 'stock';
    return { m, ok: !why, why, n };
  });
}
/** The days an order can be placed for, from today. */
export function orderDays(s, clock) {
  const out = [];
  for (let i = 0; i <= s.settings.orders.daysAhead; i++) { const day = addDays(clock.day, i); if (dayHours(s, day).ranges.length) out.push(day); }
  return out;
}

/** Whether an item is on sale on `day`. */
export function available(s, id, day) {
  const it = s.items.get(id);
  if (!it || !it.active) return false;
  if ((s.off.get(day) || new Set()).has(id)) return false;
  if (it.from && day < it.from) return false;
  if (it.until && day > it.until) return false;
  if (it.fixed) return true;
  const c = s.cartes.get(day), e = c && c.items[id];
  return !!e && e.on !== false && (typeof e.left !== 'number' || e.left > 0);
}
/** The price of an item on `day`: the day's carte may carry its own. */
export function priceOf(s, id, day) {
  const it = s.items.get(id), c = s.cartes.get(day), e = c && c.items[id];
  return e && typeof e.price === 'number' && e.price > 0 ? e.price : it ? it.price : 0;
}

/**
 * Price an order's lines as of now. Throws nothing: returns the lines that cannot be sold in `problems`.
 * @param {{ k: string, q: number }[]} lines
 */
export function priceLines(s, day, lines, { staff = false } = {}) {
  const out = [], problems = [];
  let total = 0, quarters = 0;
  for (const { k, q } of lines) {
    const it = s.items.get(k);
    if (!it || !it.active || it.menu || (!it.orderable && !staff)) { problems.push({ k, why: 'unknown', name: it ? it.name : k }); continue; }
    if (!available(s, k, day)) { problems.push({ k, why: 'soldout', name: it.name }); continue; }
    const c = s.cartes.get(day), e = c && c.items[k];
    if (e && typeof e.left === 'number' && e.left < q) { problems.push({ k, why: 'left', name: it.name, left: e.left }); continue; }
    const p = priceOf(s, k, day);
    out.push({ k, q, p, n: it.name });
    total += p * q; quarters += (it.quarters || 0) * q;
  }
  return { lines: out, total, quarters, problems };
}
