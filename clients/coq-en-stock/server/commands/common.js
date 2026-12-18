// @ts-check
// What several commands share.
import { fail } from '../core/engine.js';
import { clientMessage } from '../domain/messages.js';
import { planOf } from '../domain/broche.js';

/** Queue a message for the client of an order or an inquiry. Returns whether one was queued. */
export function tell(s, ctx, kind, target, x = {}, id = '') {
  const m = clientMessage(s, ctx, kind, target, x);
  if (!m) return false;
  ctx.emit('msg.queued', { id: id || ctx.id('m'), kind: m.kind, channel: m.channel, ref: target.id, cid: target.cid || null, due: m.due }, { to: m.to, subject: m.subject, text: m.text });
  return true;
}
export function orderOf(s, id) { const o = s.orders.get(id); if (!o) fail(404, 'not_found', 'Commande introuvable.'); return o; }
export const clockOf = (ctx) => ({ day: ctx.local.day, min: ctx.local.min });

/** Write the usual plan of a day in the journal the first time someone changes that day's spit. */
export function ensureDay(s, ctx, day) {
  const d = s.broche.get(day);
  if (d && d.set) return;
  ctx.emit('broche.day', { day, batches: planOf(s, day).map((b) => ({ id: b.id, start: b.start, n: b.n })) });
}
