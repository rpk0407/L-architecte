// @ts-check
// Staff sessions: a signed cookie, checked against the live state on every request, so a person who left or a tablet
// that was lost is out at once.
import { hmac, safeEqual, rand62, sha256 } from '../lib/util.js';

export const SESSION_COOKIE = 'coq_s';
export const DEVICE_COOKIE = 'coq_d';
export const HOUR = 3600000;
/** A manager's password session, and a PIN session on a shop device (one working day). */
export const PWD_LIFE = 30 * 24 * HOUR, PIN_LIFE = 14 * HOUR;

const b64 = (t) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (t) => decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));

/** @typedef {{ sid: string, uid: string, did?: string|null, kind: 'pwd'|'pin', iat: number, exp: number }} Session */

/** @param {string} secret @param {Omit<Session, 'sid'>} p */
export function signSession(secret, p) {
  const payload = b64(JSON.stringify({ sid: rand62(12), ...p }));
  return payload + '.' + hmac(secret, 'session:' + payload);
}
/** @returns {Session|null} */
export function readSession(secret, token, now) {
  if (!token || token.length > 1024) return null;
  const i = token.lastIndexOf('.');
  if (i < 1 || !safeEqual(token.slice(i + 1), hmac(secret, 'session:' + token.slice(0, i)))) return null;
  try { const p = JSON.parse(unb64(token.slice(0, i))); return typeof p.exp === 'number' && p.exp > now && typeof p.uid === 'string' ? p : null; } catch { return null; }
}
/** The shop device behind a device cookie, or null. */
export function deviceOf(s, token) {
  if (!token) return null;
  const d = s.devices.get(s.byDeviceHash.get(sha256(token)));
  return d && !d.revoked ? d : null;
}
/** Is this signed session still good against the shop as it is now? */
export function liveSession(s, p, deviceToken) {
  const staff = s.staff.get(p.uid);
  if (!staff || !staff.active) return null;
  if (staff.revokedAt && p.iat <= staff.revokedAt) return null;
  // a PIN session only lives on the shop device it was opened on
  if (p.kind === 'pin') { const d = deviceOf(s, deviceToken); if (!d || d.id !== p.did) return null; }
  return staff;
}
