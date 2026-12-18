// @ts-check
// When the shop is open: the usual week, the exceptions a manager set (a closure, a special day), and public holidays.
import { wdOf, holidayName, addDays, dayName, localParts } from '../lib/time.js';
import { hm } from '../lib/util.js';

/**
 * The opening ranges of one day and why.
 * `undecided`: a public holiday nobody decided about. The shop is taken as closed for orders until a manager says.
 * @returns {{ ranges: number[][], label: string, why: 'weekly'|'exception'|'holiday', undecided: boolean }}
 */
export function dayHours(s, day) {
  const ex = s.exceptions.get(day), holiday = holidayName(day), weekly = s.settings.hours[wdOf(day)] || [];
  if (ex) return { ranges: ex.closed ? [] : ex.hours || weekly, label: ex.label || holiday, why: 'exception', undecided: false };
  if (holiday && s.settings.holidays === 'closed') return { ranges: [], label: holiday, why: 'holiday', undecided: weekly.length > 0 };
  return { ranges: weekly, label: holiday, why: 'weekly', undecided: false };
}
export const isOpenDay = (s, day) => dayHours(s, day).ranges.length > 0;
/** The range that contains `min`, or undefined. */
export const rangeAt = (s, day, min) => dayHours(s, day).ranges.find(([a, b]) => min >= a && min < b);
export const closingOf = (s, day) => { const r = dayHours(s, day).ranges; return r.length ? r[r.length - 1][1] : 0; };
export const openingOf = (s, day) => { const r = dayHours(s, day).ranges; return r.length ? r[0][0] : 0; };

/** Open or closed right now, in the words the site and the Comptoir show. */
export function shopStatus(s, now) {
  const t = localParts(now), today = dayHours(s, t.day);
  const cur = today.ranges.find(([a, b]) => t.min >= a && t.min < b);
  if (cur) return { open: true, short: 'Ouvert', long: 'Ouvert jusqu’à ' + hm(cur[1]), until: cur[1] };
  const later = today.ranges.find(([a]) => t.min < a);
  if (later) return { open: false, short: 'Ouvre à ' + hm(later[0]), long: 'Fermé pour l’instant, on rouvre à ' + hm(later[0]), next: { day: t.day, min: later[0] } };
  for (let i = 1; i <= 30; i++) {
    const day = addDays(t.day, i), h = dayHours(s, day);
    if (h.ranges.length) {
      const when = i === 1 ? 'demain' : i < 7 ? dayName(day) : 'le ' + +day.slice(8) + '/' + day.slice(5, 7);
      return { open: false, short: 'Ouvre ' + when, long: 'Fermé, on rouvre ' + when + ' à ' + hm(h.ranges[0][0]), next: { day, min: h.ranges[0][0] } };
    }
  }
  return { open: false, short: 'Fermé', long: 'Fermé' };
}
