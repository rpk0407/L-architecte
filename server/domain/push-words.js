// @ts-check
// The words both sides of the notifications share (domain/push-due.js, domain/push-team.js).
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const what = (a) => (a.services || []).map((x) => x.name).join(' + ');
export const staffName = (s, id) => { const st = s.staff.get(id); return st ? st.name : ''; };

/** « Julien M. »: enough to know who, nothing more on a locked screen. */
export function clientName(s, a) {
  const c = a.clientId ? s.clients.get(a.clientId) : null;
  const [first, ...rest] = String(a.name || (c && !c.erased ? [c.first, c.last].filter(Boolean).join(' ') : '') || 'Client').trim().split(/\s+/);
  return first + (rest.length ? ' ' + rest[rest.length - 1].charAt(0).toUpperCase() + '.' : '');
}
