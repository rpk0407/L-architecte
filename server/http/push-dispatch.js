// @ts-check
// The notifications that are due, sent: claimed in one write (so a request and the tick never both send one), pushed,
// then the dead subscriptions forgotten and the unavailable ones given back for the next pass. The demo sends nothing.
import { duePushes } from '../domain/push-due.js';
import { claimPush, releasePush, removePush } from '../commands/push.js';
import { sendPush } from '../push/webpush.js';
import { localParts } from '../../shared/dates.js';
import { COLORS } from '../commands/common.js';

const SYSTEM = { actor: /** @type {const} */ ({ t: 'system', id: 'push', n: 'Automatique' }), caps: new Set() };
const PER_PASS = 80;
const AT_ONCE = 8;
export const SITE = 'https://www.barberlarchitecte.com';

/** What the push services are told about who sends: the salon's site, never a person. */
export const subjectOf = (rt) => (/^https:\/\//.test(rt.origin || '') ? rt.origin : SITE);

/** A team member's alerts wear his own app's icon (public/team). */
function iconOf(s, sub) {
  const color = sub.kind === 'staff' ? String(s.staff.get(sub.staffId)?.color || '').toUpperCase() : '';
  return COLORS.includes(color) ? { icon: '/team/' + color.slice(1).toLowerCase() + '-192.png?v=2' } : {};
}

/** One notification to one browser. */
export async function pushTo(rt, sub, n) {
  return sendPush(sub, { title: n.title, body: n.body, url: n.url, tag: n.tag, ...iconOf(rt.engine.state, sub) }, { vapid: await rt.vapid(), subject: subjectOf(rt), ttl: n.ttl, urgency: n.urgency, fetch: rt.pushFetch });
}

/**
 * Never throws: whatever asked for it (a booking, the tick) is done already.
 * @param {any} rt @param {any} meta @returns {Promise<number>} how many left
 */
export async function dispatchPush(rt, meta) {
  try {
    const e = rt.engine, s = e.state;
    if (!s.pushSubs || !s.pushSubs.size) return 0;
    const now = e.clock();
    const due = duePushes(s, now, localParts(now), meta || {}).slice(0, PER_PASS);
    if (!due.length) return 0;
    let claimed = new Set();
    const wrote = await e.batch((step) => { claimed = new Set(step(claimPush, { keys: due.map((d) => d.key) }, SYSTEM).keys); });
    if (wrote < 0) return 0;
    const todo = due.filter((d) => claimed.has(d.key));
    // the demo's salon rings no one (rt.pushFetch: a test standing in for the push services)
    if (s.mode === 'demo' && !rt.pushFetch) return 0;
    const gone = new Set(), again = [];
    let sent = 0;
    const one = async (d) => {
      const sub = e.state.pushSubs.get(d.subId);
      if (!sub) return;
      const out = await pushTo(rt, sub, d);
      if (out === 'sent') sent++;
      else if (out === 'gone') gone.add(d.subId);
      else if (out === 'retry') again.push(d.key);
    };
    for (let i = 0; i < todo.length; i += AT_ONCE) await Promise.all(todo.slice(i, i + AT_ONCE).map(one));
    if (gone.size || again.length) {
      await e.batch((step) => {
        if (gone.size) step(removePush, { ids: [...gone] }, SYSTEM);
        if (again.length) step(releasePush, { keys: again }, SYSTEM);
      });
    }
    return sent;
  } catch (err) {
    console.error('[lx] push', err && /** @type {any} */ (err).message ? /** @type {any} */ (err).message : err);
    return 0;
  }
}
