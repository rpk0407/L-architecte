// @ts-check
// Small helpers with no import but the hash: they run on the server and in the page (demonstration).
export { sha256, hmac, safeEqual } from './sha256.js';

const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CLEAR = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L: a code read over the phone

function bytes(n) { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return b; }

/** Random string of `n` characters from `alphabet` (uniform: rejection sampling). */
function pick(n, alphabet) {
  const max = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < n) for (const b of bytes(n * 2)) { if (b < max && out.length < n) out += alphabet[b % alphabet.length]; }
  return out;
}
export const rand62 = (n) => pick(n, B62);
/** Time-sortable id: prefix + base36 time + 8 random characters. */
export const newId = (prefix, now = Date.now()) => prefix + '_' + now.toString(36) + rand62(8);
/** A secret handed to a browser (device, link): 43 characters, ~256 bits. */
export const newToken = () => rand62(43);
/** The code a client reads at the counter: CQ-7K2P. */
export const humanCode = (prefix = 'CQ') => prefix + '-' + pick(4, CLEAR);

/** JSON with sorted keys, so the same object always hashes the same way. */
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** French phone to E.164 (+33…). '' when it is not a plausible number. */
export function normPhone(v) {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+33')) d = '0' + d.slice(3);
  if (d.startsWith('+')) return /^\+\d{8,15}$/.test(d) ? d : '';
  return /^0[1-9]\d{8}$/.test(d) ? '+33' + d.slice(1) : '';
}
/** A French mobile: the only numbers a text can reach. */
export const isMobile = (e164) => /^\+33[67]\d{8}$/.test(String(e164 || ''));
/** "+33612345678" → "06 12 34 56 78" */
export function fmtPhone(e164) {
  if (!e164) return '';
  return e164.startsWith('+33') && e164.length === 12 ? ('0' + e164.slice(3)).replace(/(\d{2})(?=\d)/g, '$1 ') : e164;
}
export const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i.test(String(v || '')) && String(v).length <= 254;

export function capFirst(t) {
  t = String(t || '').trim().replace(/\s+/g, ' ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
/** Without accents, lower case: what a search compares. */
export const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** 1890 → "18,90 €" */
export const euro = (cents) => (Math.round(cents) / 100).toFixed(2).replace('.', ',') + ' €';
/** 765 → "12h45", 720 → "12h" */
export const hm = (min) => Math.floor(min / 60) + 'h' + (min % 60 ? String(min % 60).padStart(2, '0') : '');
/** Quarters of a chicken as the team says it: 4 → "1", 6 → "1,5", 1 → "0,25" */
export const chickens = (quarters) => String(Math.round(quarters * 25) / 100).replace('.', ',');
/** "1 poulet", "2,5 poulets": French takes the plural from two. */
export const chickenWord = (quarters) => chickens(quarters) + (quarters >= 8 ? ' poulets' : ' poulet');
export const plural = (n, word, many = word + 's') => n + ' ' + (n > 1 ? many : word);

/** Seeded generator (Park–Miller): the demonstration's history only. */
export function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
