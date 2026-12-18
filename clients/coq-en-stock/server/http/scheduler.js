// @ts-check
// Background work: the automatic steps (commands/system.js), then the messages that are due.
// Carried by traffic (at most once a minute), by the server's own timer, and by /api/cron/tick for the quiet hours.
import { tick, delivered, drop } from '../commands/system.js';

const SYSTEM = { t: /** @type {'system'} */ ('system'), id: 'system' };
/** A message that no longer has a reason to leave: its order was cancelled or already handed over. */
const STALE = { reminder: ['cancelled', 'noshow', 'done'], ready: ['cancelled', 'noshow', 'done'], delay: ['cancelled', 'noshow', 'done', 'ready'] };

export async function runTick(rt) {
  const meta = { actor: SYSTEM, caps: new Set(['*']), origin: rt.origin, secret: rt.linkSecret };
  const r = await rt.engine.run(tick, {}, meta);
  const s = rt.engine.state, now = rt.engine.now();
  const due = [...s.outbox.values()].filter((m) => m.status === 'queued' && m.due <= now).sort((a, b) => a.due - b.due).slice(0, 12);
  let sent = 0, failed = 0;
  for (const m of due) {
    const o = s.orders.get(m.ref);
    if (o && (STALE[m.kind] || []).includes(o.status)) { await rt.engine.run(drop, { id: m.id }, meta); continue; }
    if (!m.to) { await rt.engine.run(delivered, { id: m.id, ok: false, final: true, error: 'Destinataire effacé' }, meta); continue; }
    const p = m.channel === 'sms' ? rt.sms : rt.mail;
    try { await p.send(m.to, m.text, m.subject); await rt.engine.run(delivered, { id: m.id, ok: true, sim: !!p.sim }, meta); sent++; }
    catch (e) { await rt.engine.run(delivered, { id: m.id, ok: false, error: e && e.message ? e.message : String(e) }, meta); failed++; }
  }
  return { ...r, sent, failed };
}

/** At most one run a minute, never two at once; a failure is logged and waits for the next minute. */
export function makeKick(rt) {
  let last = 0, running = false;
  return function kick(force = false) {
    if (running || (!force && Date.now() - last < 60000)) return null;
    running = true; last = Date.now();
    return runTick(rt).catch((e) => { console.error('[coq] tick failed:', e && e.message ? e.message : e); return null; }).finally(() => { running = false; });
  };
}
