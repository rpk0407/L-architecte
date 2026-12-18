// @ts-check
// The shop lives on Paris time, wherever the server runs. A day is "YYYY-MM-DD", a time of day is minutes since midnight.

export const TZ = 'Europe/Paris';
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** @param {number} ts @returns {{ day: string, wd: number, min: number, y: number, m: number, d: number }} */
export function localParts(ts) {
  /** @type {Record<string, string>} */
  const p = {};
  for (const x of fmt.formatToParts(new Date(ts))) p[x.type] = x.value;
  return { day: p.year + '-' + p.month + '-' + p.day, wd: WD.indexOf(p.weekday), min: (+p.hour % 24) * 60 + +p.minute, y: +p.year, m: +p.month, d: +p.day };
}

export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
/** Day of the week of a day, 0 = Sunday. */
export const wdOf = (day) => new Date(day + 'T12:00:00Z').getUTCDay();
export const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

/** The instant of `min` minutes after midnight, Paris time, on `day` (a time skipped by the clock change lands an hour later). */
export function tsOf(day, min) {
  const want = Date.parse(day + 'T00:00:00Z') + min * 60000;
  let ts = want - 3600000;
  for (let i = 0; i < 3; i++) {
    const p = localParts(ts);
    const got = Date.parse(p.day + 'T00:00:00Z') + p.min * 60000;
    if (got === want) return ts;
    ts += want - got;
  }
  return ts;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dayName = (day) => JOURS[wdOf(day)];
/** "mardi 15 décembre" */
export const dayLabel = (day) => JOURS[wdOf(day)] + ' ' + (+day.slice(8) === 1 ? '1er' : +day.slice(8)) + ' ' + MOIS[+day.slice(5, 7) - 1];
/** "aujourd’hui", "demain", or "mardi 15 décembre" */
export function dayWord(day, today) {
  const n = daysBetween(today, day);
  return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : n > 1 && n < 7 ? JOURS[wdOf(day)] : dayLabel(day);
}

/** Easter Sunday (Gregorian, Meeus). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return y + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}
/** The French public holidays of a year: day → name. */
export function holidays(y) {
  const e = easter(y);
  return {
    [y + '-01-01']: 'Jour de l’an', [addDays(e, 1)]: 'Lundi de Pâques', [y + '-05-01']: 'Fête du Travail', [y + '-05-08']: 'Victoire 1945',
    [addDays(e, 39)]: 'Ascension', [addDays(e, 50)]: 'Lundi de Pentecôte', [y + '-07-14']: 'Fête nationale', [y + '-08-15']: 'Assomption',
    [y + '-11-01']: 'Toussaint', [y + '-11-11']: 'Armistice', [y + '-12-25']: 'Noël'
  };
}
export const holidayName = (day) => holidays(+day.slice(0, 4))[day] || '';
