// @ts-check
// The spit: batches, what leaves over the counter, what is lost.
import { fail } from '../core/engine.js';
import { hm, chickens } from '../lib/util.js';
import { batchesOf, timeline, stock } from '../domain/broche.js';
import { dayHours } from '../domain/hours.js';
import { WHOLE } from '../domain/defaults.js';
import { ensureDay, clockOf } from './common.js';

function batchOf(s, ctx, day, id) {
  const b = batchesOf(s, day).find((x) => x.id === id);
  if (!b) fail(404, 'not_found', 'Fournée introuvable.');
  return { b, t: timeline(s, b, clockOf(ctx)) };
}
/** Start a batch now, or plan one for later (today or another day). */
export const add = {
  name: 'batch.add',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = i.day || ctx.local.day, now = day === ctx.local.day;
    if (day < ctx.local.day) fail(409, 'past', 'Cette journée est passée.');
    if (!dayHours(s, day).ranges.length) fail(409, 'closed', 'La boutique est fermée ce jour-là.');
    const start = i.start ?? (now ? ctx.local.min : fail(400, 'start', 'À quelle heure ?'));
    const started = now && start <= ctx.local.min + 2;
    const n = i.n || s.settings.broche.batch;
    ensureDay(s, ctx, day);
    const id = ctx.id('b');
    ctx.emit('batch.added', { day, id, start: started ? Math.min(start, ctx.local.min) : start, n, started });
    return { id, out: start + s.settings.broche.cook, n, started };
  }
};
export const change = {
  name: 'batch.change',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = i.day || ctx.local.day, { t } = batchOf(s, ctx, day, i.id);
    if (t.st === 'cancelled') fail(409, 'state', 'Cette fournée est annulée.');
    if (i.start != null && t.st !== 'planned') fail(409, 'state', 'Cette fournée tourne déjà : son heure ne se change plus.');
    ensureDay(s, ctx, day);
    ctx.emit('batch.changed', { day, id: i.id, n: i.n, start: i.start });
    return { ok: true };
  }
};
export const start = {
  name: 'batch.start',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = ctx.local.day, { b, t } = batchOf(s, ctx, day, i.id);
    if (b.startedAt != null || b.outAt != null) return { ok: true, out: t.out };
    if (t.st === 'cancelled') fail(409, 'state', 'Cette fournée est annulée.');
    ensureDay(s, ctx, day);
    ctx.emit('batch.started', { day, id: i.id, at: ctx.local.min });
    return { ok: true, out: ctx.local.min + s.settings.broche.cook };
  }
};
export const out = {
  name: 'batch.out',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = ctx.local.day, { b, t } = batchOf(s, ctx, day, i.id);
    if (b.outAt != null && i.temp == null) return { ok: true };
    if (t.st === 'cancelled') fail(409, 'state', 'Cette fournée est annulée.');
    ensureDay(s, ctx, day);
    ctx.emit('batch.out', { day, id: i.id, at: b.outAt ?? ctx.local.min, temp: i.temp });
    return { ok: true };
  }
};
export const cancel = {
  name: 'batch.cancel',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = i.day || ctx.local.day, { t } = batchOf(s, ctx, day, i.id);
    if (t.st === 'out') fail(409, 'state', 'Cette fournée est déjà sortie. Déclarez plutôt une perte.');
    ensureDay(s, ctx, day);
    ctx.emit('batch.cancelled', { day, id: i.id });
    return { ok: true };
  }
};
/** One sold over the counter (+4 quarters), or a correction (−4). */
export const counter = {
  name: 'broche.counter',
  run(s, i, ctx) {
    ctx.need('broche.write');
    const day = ctx.local.day, st = stock(s, day, clockOf(ctx));
    if (i.q < 0 && st.counter + i.q < 0) fail(409, 'zero', 'Le compteur est déjà à zéro.');
    ctx.emit('broche.counter', { day, at: ctx.local.min, q: i.q });
    const free = st.free - i.q;
    return { ok: true, counter: st.counter + i.q, free, warn: i.q > 0 && free < 0 ? `Le compte dit qu’il ne reste plus de poulet libre : ${chickens(st.reserved)} sont réservés d’ici ${hm(Math.max(...st.batches.map((b) => b.out), ctx.local.min))}.` : '' };
  }
};
export const loss = {
  name: 'broche.loss',
  run(s, i, ctx) {
    ctx.need('broche.write');
    ctx.emit('broche.loss', { day: ctx.local.day, at: ctx.local.min, q: i.q, why: i.why || '' });
    return { ok: true };
  }
};
export { WHOLE };
