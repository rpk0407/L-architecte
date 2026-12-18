// @ts-check
// What the shop does by itself. The scheduler calls `tick` about once a minute; every step reads the state and writes
// only what is due, so running it twice, or on two servers at once, changes nothing the second time.
import { addDays, tsOf } from '../lib/time.js';
import { isEmail, chickens } from '../lib/util.js';
import { clientMessage, digestText } from '../domain/messages.js';
import { dayFigures } from '../domain/report.js';
import { isOpenDay } from '../domain/hours.js';
import { dayLabel } from '../lib/time.js';

const DAY = 86400000;

export const tick = {
  name: 'system.tick',
  run(s, _i, ctx) {
    if (!s.settings) return { did: [] };
    const cfg = s.settings, today = ctx.local.day, min = ctx.local.min, did = [];
    const queue = (id, kind, o, x = {}) => {
      if (s.outbox.has(id)) return;
      const m = clientMessage(s, ctx, kind, o, x);
      if (m) { ctx.emit('msg.queued', { id, kind: m.kind, channel: m.channel, ref: o.id, cid: o.cid || null, due: m.due }, { to: m.to, subject: m.subject, text: m.text }); did.push(kind); }
    };

    // 1. pickups nobody came for: after `releaseAfter` the chickens go back on sale and the order is marked absent.
    //    An order that still waited for the shop's yes at that point is cancelled with an apology.
    for (const day of [addDays(today, -2), addDays(today, -1), today]) {
      for (const id of [...(s.byDay.get(day) || [])]) {
        const o = s.orders.get(id);
        if (!o || !['pending', 'todo', 'ready'].includes(o.status)) continue;
        if (ctx.now < tsOf(o.day, o.slot) + cfg.orders.releaseAfter * 60000) continue;
        if (o.status === 'pending') { ctx.emit('order.cancelled', { id, by: 'system', why: 'Sans réponse de la boutique' }); queue('m:refused:' + id, 'refused', o, { why: '' }); }
        else ctx.emit('order.noshow', { id, auto: true });
        did.push('release');
      }
    }

    // 2. the morning of the pickup, for an order taken a day or more before
    if (cfg.messages.reminder && min >= cfg.messages.reminderAt) {
      for (const id of s.byDay.get(today) || []) {
        const o = s.orders.get(id);
        if (!o || o.status !== 'todo' || tsOf(today, 0) < o.at || o.slot < min + 30) continue;
        queue('m:reminder:' + id, 'reminder', o);
      }
    }

    // 3. the managers' morning summary
    if (cfg.messages.digest && min >= cfg.messages.digestAt && s.ran.get('digest') !== today && isOpenDay(s, today)) {
      const clock = { day: today, min }, f = dayFigures(s, today, clock), y = dayFigures(s, addDays(today, -1), clock);
      const events = [...s.inquiries.values()].filter((q) => ['accepted', 'deposit'].includes(q.status) && q.date >= today && q.date <= addDays(today, 7)).map((q) => `${dayLabel(q.date)} : ${q.name}${q.guests ? ', ' + q.guests + ' personnes' : ''}`);
      const text = digestText(s, today, { ...f, inquiries: [...s.inquiries.values()].filter((q) => q.status === 'new').length, events, yesterday: y.orders || y.cooked ? y : null });
      for (const p of s.staff.values()) if (p.active && p.role === 'gerant' && isEmail(p.email)) ctx.emit('msg.queued', { id: 'm:digest:' + today + ':' + p.id, kind: 'digest', channel: 'email', ref: today, due: ctx.now }, { to: p.email, subject: `${cfg.shop.name} · ${dayLabel(today)}`, text });
      ctx.emit('step.ran', { step: 'digest', mark: today });
      did.push('digest');
    }

    // 4. a request for a reception nobody answered within a day: marked, so the Comptoir shows it in red once
    for (const q of s.inquiries.values()) if (q.status === 'new' && !q.nudged && ctx.now - q.at > DAY) { ctx.emit('inquiry.nudged', { id: q.id }); did.push('nudge'); }

    // 5. once a day: clients who have not ordered for `keepMonths` are erased (their orders stay, without a name)
    if (s.ran.get('purge') !== today && cfg.data.keepMonths > 0) {
      const limit = ctx.now - cfg.data.keepMonths * 30.44 * DAY;
      let n = 0;
      for (const c of s.clients.values()) {
        if (n >= 25) break;
        if (c.last >= limit) continue;
        if ([...s.orders.values()].some((o) => o.cid === c.id && ['pending', 'todo', 'ready'].includes(o.status))) continue;
        if ([...s.inquiries.values()].some((q) => q.cid === c.id && !['done', 'declined', 'cancelled'].includes(q.status))) continue;
        ctx.emit('client.erased', { id: c.id, auto: true }); n++;
      }
      ctx.emit('step.ran', { step: 'purge', mark: today });
      if (n) did.push('purge:' + n);
    }
    return { did };
  }
};

/** The outcome of one delivery attempt (http/scheduler.js). A text is tried 3 times, 2 then 10 minutes apart. */
export const delivered = {
  name: 'msg.delivered',
  run(s, i, ctx) {
    const m = s.outbox.get(i.id);
    if (!m || m.status !== 'queued') return { ok: true };
    if (i.ok) ctx.emit('msg.sent', { id: m.id, sim: !!i.sim });
    else { const final = m.tries >= 2 || !!i.final; ctx.emit('msg.failed', { id: m.id, error: String(i.error || '').slice(0, 140), final, retryAt: ctx.now + (m.tries ? 10 : 2) * 60000 }); }
    return { ok: true };
  }
};
/** Taken by one sender for two minutes: with several server instances awake at once, only the first one sends. */
export const claim = {
  name: 'msg.claim',
  run(s, i, ctx) {
    const m = s.outbox.get(i.id);
    if (!m || m.status !== 'queued' || m.due > ctx.now || (m.lock && m.lock > ctx.now)) return { ok: false };
    ctx.emit('msg.claimed', { id: m.id, until: ctx.now + 120000 });
    return { ok: true };
  }
};
/** A message that no longer makes sense (its order was cancelled before it left). */
export const drop = { name: 'msg.drop', run(s, i, ctx) { const m = s.outbox.get(i.id); if (m && m.status === 'queued') ctx.emit('msg.dropped', { id: m.id }); return { ok: true }; } };
export { chickens };
