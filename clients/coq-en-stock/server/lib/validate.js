// @ts-check
// A tiny schema validator. Every request body goes through one of these before it reaches the rules,
// so a command only ever sees well-formed, bounded values. Unknown keys are dropped.
import { isDay } from './time.js';

export class InvalidInput extends Error {
  constructor(path, msg) { super((path ? path + ' : ' : '') + msg); this.path = path; this.status = 400; this.code = 'invalid'; }
}
/** @template T @typedef {{ parse: (x: any, path: string) => T, optional?: boolean }} Schema */

export const str = ({ min = 0, max = 200, pattern = /** @type {RegExp|null} */ (null), lower = false } = {}) => ({
  parse(x, p) {
    if (typeof x !== 'string') throw new InvalidInput(p, 'texte attendu');
    let v = x.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
    if (lower) v = v.toLowerCase();
    if (v.length < min) throw new InvalidInput(p, min === 1 ? 'obligatoire' : `au moins ${min} caractères`);
    if (v.length > max) throw new InvalidInput(p, `${max} caractères maximum`);
    if (pattern && !pattern.test(v)) throw new InvalidInput(p, 'format invalide');
    return v;
  }
});
export const int = ({ min = -2147483648, max = 2147483647 } = {}) => ({
  parse(x, p) {
    const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
    if (typeof n !== 'number' || !Number.isInteger(n)) throw new InvalidInput(p, 'nombre entier attendu');
    if (n < min || n > max) throw new InvalidInput(p, `entre ${min} et ${max}`);
    return n;
  }
});
export const bool = () => ({ parse(x, p) { if (typeof x !== 'boolean') throw new InvalidInput(p, 'oui ou non attendu'); return x; } });
export const oneOf = (values) => ({ parse(x, p) { if (!values.includes(x)) throw new InvalidInput(p, 'valeur non permise'); return x; } });
export const day = () => ({ parse(x, p) { if (!isDay(x)) throw new InvalidInput(p, 'date AAAA-MM-JJ attendue'); return x; } });
export const id = () => str({ min: 1, max: 64, pattern: /^[A-Za-z0-9_:.-]+$/ });
export const arr = (item, { min = 0, max = 100 } = {}) => ({
  parse(x, p) {
    if (!Array.isArray(x)) throw new InvalidInput(p, 'liste attendue');
    if (x.length < min || x.length > max) throw new InvalidInput(p, `de ${min} à ${max} éléments`);
    return x.map((v, i) => item.parse(v, p + '[' + i + ']'));
  }
});
export const opt = (s) => ({ optional: true, parse(x, p) { return x === undefined || x === null || x === '' ? undefined : s.parse(x, p); } });
/** Optional, and an empty string means "erase what was there" (a note, a date). */
export const clearable = (s) => ({ optional: true, parse(x, p) { return x === undefined || x === null ? undefined : x === '' ? '' : s.parse(x, p); } });
/** A map with free keys (item ids) and one schema for the values. */
export const map = (value, { max = 100 } = {}) => ({
  parse(x, p) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new InvalidInput(p, 'objet attendu');
    const keys = Object.keys(x);
    if (keys.length > max) throw new InvalidInput(p, `${max} éléments maximum`);
    /** @type {Record<string, any>} */
    const out = {};
    for (const k of keys) { if (!/^[A-Za-z0-9_:.-]{1,64}$/.test(k)) throw new InvalidInput(p, 'clé invalide'); out[k] = value.parse(x[k], p + '.' + k); }
    return out;
  }
});
export const obj = (shape) => ({
  parse(x, p = '') {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new InvalidInput(p, 'objet attendu');
    /** @type {Record<string, any>} */
    const out = {};
    for (const k of Object.keys(shape)) {
      const v = shape[k].parse(x[k] === undefined && !shape[k].optional ? missing(p, k) : x[k], p ? p + '.' + k : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
});
function missing(p, k) { throw new InvalidInput(p ? p + '.' + k : k, 'obligatoire'); }
/** Minutes since midnight. */
export const minute = () => int({ min: 0, max: 1439 });
/** Opening ranges of one day: [[570, 840], [960, 1170]], in order, not overlapping. */
export const ranges = () => ({
  parse(x, p) {
    const list = arr(arr(minute(), { min: 2, max: 2 }), { max: 4 }).parse(x, p);
    let last = -1;
    for (const [a, b] of list) { if (a >= b || a <= last) throw new InvalidInput(p, 'plages dans l’ordre, sans chevauchement'); last = b; }
    return list;
  }
});
