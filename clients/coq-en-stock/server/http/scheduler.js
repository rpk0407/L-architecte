// @ts-check
// Background work: the automatic steps (commands/system.js), then the messages that are due.
// Carried by traffic (at most once a minute), by the server's own timer, and by /api/cron/tick for the quiet hours.
// A message that is due right after a write (a confirmation) does not wait for the minute: the route flushes it.
import { tick, delivered, drop, claim } from '../commands/system.js';

const SYSTEM = { t: /** @type {'system'} */ ('system'), id: 'system' };
/** A message that no longer has a reason to leave: its order was cancelled or already handed over. */
const STALE = { reminder: ['cancelled', 'noshow', 'done'], ready: ['cancelled', 'noshow', 'done'], delay: ['cancelled', 'noshow', 'done', 'ready'] };
const metaOf = (rt) => ({ actor: SYSTEM, caps: new Set(['*']), origin: rt.origin, secret: rt.linkSecret });
const isDue = (m, now) => m.status === 'queued' && m.due <= now && !(m.lock && m.lock > now);

/** Sends what is due, oldest first, at most 12 at a time. Each message is claimed in the journal before it leaves. */
export async function deliverDue(rt) {
  const meta = metaOf(rt), s = rt.engine.state, now = rt.engine.now();
  const due = [...s.outbox.values()].filter((m) => isDue(m, now)).sort((a, b) => a.due - b.due).slice(0, 12);
  let sent = 0, failed = 0;
  for (const m of due) {
    const o = s.orders.get(m.ref);
    if (o && (STALE[m.kind] || []).includes(o.status)) { await rt.engine.run(drop, { id: m.id }, meta); continue; }
    if (!m.to) { await rt.engine.run(delivered, { id: m.id, ok: false, final: true, error: 'Destinataire effacé' }, meta); continue; }
    const mine = await rt.engine.run(claim, { id: m.id }, meta);
    if (!mine || !mine.ok) continue;
    const p = m.channel === 'sms' ? rt.sms : rt.mail;
    try { await p.send(m.to, m.text, m.subject); await rt.engine.run(delivered, { id: m.id, ok: true, sim: !!p.sim }, meta); sent++; }
    catch (e) { await rt.engine.run(delivered, { id: m.id, ok: false, error: e && e.message ? e.message : String(e) }, meta); failed++; }
  }
  return { sent, failed };
}
export async function runTick(rt) {
  const r = await rt.engine.run(tick, {}, metaOf(rt));
  return { ...r, ...(await deliverDue(rt)) };
}

/** `kick`: at most one run a minute, never two at once; a failure is logged and waits for the next minute.
 *  `kick.flush`: only the messages that are due, right now (null when nothing is due or a run is in progress). */
export function makeKick(rt) {
  let last = 0, running = false;
  const guarded = (fn) => { running = true; return fn().catch((e) => { console.error('[coq] tick failed:', e && e.message ? e.message : e); return null; }).finally(() => { running = false; }); };
  function kick(force = false) {
    if (running || (!force && Date.now() - last < 60000)) return null;
    last = Date.now();
    return guarded(() => runTick(rt));
  }
  kick.flush = function flush() {
    if (running) return null;
    const now = rt.engine.now();
    for (const m of rt.engine.state.outbox.values()) if (isDue(m, now)) return guarded(() => deliverDue(rt));
    return null;
  };
  return kick;
}
