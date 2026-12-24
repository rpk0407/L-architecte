// What the app's home works out from the salon's public answers: open or closed right now, each barber's next free
// time, and the booking link that lands on the right step. Plain functions (tests/unit/app-board.test.js).
// @ts-ignore — plain JS module shared with the server (imported by path so that node --test reads this file)
import * as D from '../../../shared/dates.js';

const dates = D as { weekday(key: string): number; addDays(key: string, n: number): string; diffDays(a: string, b: string): number; fmtTime(min: number): string; DAYS_FR: string[] };

export type Barber = { id: string; name: string; initials: string; color: string; photo?: string; away?: { note?: string } | null };
export type Service = { id: string; slug?: string; name: string; dur: number; price: number };
export type Salon = {
  shop: { name: string; address: string; zip: string; city: string; phone: string; mapsUrl: string; instagram?: string };
  hours: Record<string, [number, number][]>; hoursText: string;
  closures: { from: string; to: string }[]; openings: { day: string; intervals: [number, number][] }[];
  services: Service[]; barbers: Barber[];
};
/** GET /api/public/availability?all=1: who is free at each time is a bit mask over `staff`. */
export type Availability = { staff: string[]; sets: { services: string[]; dur: number; days: { day: string; slots: [number, number, number][] }[] }[] };
export type Slot = { day: string; m: number };

/** The salon's opening intervals on a day: a closure wins, then an exceptional opening, then the week. */
export function intervals(s: Pick<Salon, 'hours' | 'closures' | 'openings'>, day: string): [number, number][] {
  if (s.closures.some((c) => day >= c.from && day <= c.to)) return [];
  const o = s.openings.find((x) => x.day === day);
  if (o) return o.intervals;
  return s.hours[String(dates.weekday(day))] || [];
}

export type Status = { open: boolean; text: string };
/** « Ouvert jusqu’à 18 h », « Ouvre à 9 h », « Ouvre mardi à 9 h ». */
export function status(s: Pick<Salon, 'hours' | 'closures' | 'openings'>, day: string, min: number): Status {
  const now = intervals(s, day).find(([a, b]) => min >= a && min < b);
  if (now) return { open: true, text: 'Ouvert jusqu’à ' + dates.fmtTime(now[1]) };
  const later = intervals(s, day).find(([a]) => a > min);
  if (later) return { open: false, text: 'Ouvre à ' + dates.fmtTime(later[0]) };
  for (let i = 1; i <= 21; i++) {
    const d = dates.addDays(day, i), first = intervals(s, d)[0];
    if (first) return { open: false, text: 'Ouvre ' + (i === 1 ? 'demain' : dates.DAYS_FR[dates.weekday(d)]) + ' à ' + dates.fmtTime(first[0]) };
  }
  return { open: false, text: 'Fermé' };
}

/**
 * Each barber's first free time for this service, soonest first; barbers with none keep the salon's order, last. `now`
 * leaves out what has passed: a phone without network shows the answer it kept, never yesterday's hour.
 */
export function board(barbers: Barber[], av: Availability | null, serviceId: string, now: { day: string; min: number }): { barber: Barber; next: Slot | null }[] {
  const set = av && (av.sets.find((x) => x.services.includes(serviceId)) || av.sets[0]);
  const rows = barbers.map((barber) => {
    const bit = av ? av.staff.indexOf(barber.id) : -1;
    let next: Slot | null = null;
    if (set && bit >= 0 && !barber.away) {
      for (const d of set.days) {
        if (d.day < now.day) continue;
        const hit = d.slots.find(([m, , mask]) => mask & (1 << bit) && (d.day > now.day || m > now.min));
        if (hit) { next = { day: d.day, m: hit[0] }; break; }
      }
    }
    return { barber, next };
  });
  const rank = (x: { next: Slot | null }) => (x.next ? x.next.day + String(x.next.m).padStart(4, '0') : '~');
  return rows.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0));
}

/** A barber's free times for this service, day by day: the first days that have any. */
export function freeTimes(av: Availability | null, staffId: string, serviceId: string, now: { day: string; min: number }, days = 2): { day: string; times: number[] }[] {
  const set = av && (av.sets.find((x) => x.services.includes(serviceId)) || av.sets[0]);
  const bit = av ? av.staff.indexOf(staffId) : -1;
  if (!set || bit < 0) return [];
  const out: { day: string; times: number[] }[] = [];
  for (const d of set.days) {
    if (out.length >= days) break;
    if (d.day < now.day) continue;
    const times = d.slots.filter(([m, , mask]) => mask & (1 << bit) && (d.day > now.day || m > now.min)).map(([m]) => m);
    if (times.length) out.push({ day: d.day, times });
  }
  return out;
}

/** The name a booking link calls a barber by, as the site reads it (public/site.html slugName). */
export const barberSlug = (n: string) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(le|la|les|l'|l’)\s*/, '').replace(/[^a-z0-9]/g, '') || 'barbier';

/**
 * /?reserver with the barber, the service and the time chosen: with all three the sheet opens on the details, the slot
 * kept. « app » brings the person back to the app when the sheet closes.
 */
export function bookHref(o: { barber?: Barber | null; service?: Service | null; slot?: Slot | null } = {}): string {
  return '/?reserver&app' + (o.barber ? '&barbier=' + encodeURIComponent(barberSlug(o.barber.name)) : '') + (o.service ? '&prestation=' + encodeURIComponent(o.service.slug || o.service.id) : '') + (o.slot && o.barber && o.service ? '&jour=' + o.slot.day + '&heure=' + o.slot.m : '');
}

/** « dans 2 h », « dans 3 jours », « maintenant ». */
export function countdown(day: string, start: number, today: string, min: number): string {
  const d = dates.diffDays(today, day);
  if (d > 1) return 'dans ' + d + ' jours';
  if (d === 1) return 'demain';
  const m = start - min;
  if (m <= 0) return 'maintenant';
  return 'dans ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 >= 10 ? ' ' + (m % 60) : ''));
}
