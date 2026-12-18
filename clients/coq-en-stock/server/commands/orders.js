// @ts-check
// Orders: taken on the site, on the phone or at the counter; prepared, handed over, moved, cancelled.
import { fail } from '../core/engine.js';
import { normPhone, capFirst, hm, euro, isEmail, hmac, safeEqual } from '../lib/util.js';
import { tsOf, dayWord, localParts } from '../lib/time.js';
import { dayHours } from '../domain/hours.js';
import { slotsOf, orderDays, priceLines } from '../domain/slots.js';
import { orderToken, orderLink } from '../domain/messages.js';
import { PAYMENTS } from '../domain/defaults.js';
import { tell, orderOf, clockOf } from './common.js';

const OPEN = ['pending', 'todo', 'ready'];
const CALL = 'Appelez-nous, on s’en occupe.';

/** What the site (or the Comptoir) gets back once an order exists. */
export function answer(s, o, ctx) {
  return { id: o.id, code: o.code, token: orderToken(ctx.secret, o), link: orderLink(ctx, o), day: o.day, slot: o.slot, total: o.total, status: o.status, lines: o.lines, name: o.name };
}
/** The order behind a client's link, or a 404 that says nothing more. */
export function orderByToken(s, secret, token) {
  const t = String(token || ''), i = t.lastIndexOf('.');
  const o = i > 0 ? s.orders.get(s.byCode.get(t.slice(0, i))) : null;
  if (!o || !safeEqual(t.slice(i + 1), hmac(secret, 'order:' + o.id).slice(0, 20))) fail(404, 'not_found', 'Ce lien n’est plus valable.');
  return o;
}
function mergeLines(lines, max) {
  const m = new Map();
  for (const { k, q } of lines) if (q > 0) m.set(k, (m.get(k) || 0) + q);
  for (const [k, q] of m) if (q > max) fail(409, 'big', `Pas plus de ${max} du même article par commande en ligne. ${CALL}`, { k });
  return [...m].map(([k, q]) => ({ k, q }));
}
/** Check the day, the lines and the slot of an order; returns the priced lines. */
function check(s, ctx, i, { staff, exclude = null }) {
  const cfg = s.settings.orders, clock = clockOf(ctx);
  if (!orderDays(s, clock).includes(i.day) && !(staff && i.day >= clock.day && dayHours(s, i.day).ranges.length)) {
    const h = dayHours(s, i.day);
    fail(409, 'day', h.undecided ? `Ce jour-là est férié (${h.label}) : nos horaires ne sont pas encore fixés. ${CALL}` : i.day < clock.day ? 'Cette date est passée.' : h.ranges.length ? 'On ne prend pas encore de commande aussi loin.' : 'La boutique est fermée ce jour-là.');
  }
  const lines = mergeLines(i.lines, staff ? 99 : cfg.maxPerLine);
  if (!lines.length) fail(400, 'empty', 'Ajoutez au moins un article.');
  const priced = priceLines(s, i.day, lines, { staff });
  if (priced.problems.length) {
    const p = priced.problems[0];
    fail(409, 'items', p.why === 'left' ? `Il ne reste que ${p.left} × ${p.name}.` : p.why === 'soldout' ? `${p.name} : épuisé ${dayWord(i.day, clock.day)}.` : 'Cet article n’est plus à la carte.', { problems: priced.problems });
  }
  for (const l of priced.lines) {
    const it = s.items.get(l.k);
    if (!staff && it.notice && tsOf(i.day, i.slot) - ctx.now < it.notice * 3600000) fail(409, 'notice', `${it.name} se commande au moins ${it.notice} h à l’avance. ${CALL}`);
  }
  if (!staff && priced.quarters > cfg.maxQuarters) fail(409, 'big', `Pour plus de ${cfg.maxQuarters / 4} poulets, ${CALL.toLowerCase()}`);
  const slots = slotsOf(s, i.day, clock, priced.quarters, { staff, exclude });
  const sl = slots.find((x) => x.m === i.slot);
  if (!sl) fail(409, 'slot', 'Ce créneau n’existe pas ce jour-là.', { slots });
  if (!sl.ok && !(staff && i.force && sl.why === 'stock')) {
    fail(409, sl.why, sl.why === 'stock' ? `Plus assez de poulets pour ${hm(i.slot)}. Choisissez une autre heure.` : sl.why === 'full' ? `Le créneau de ${hm(i.slot)} est complet. Choisissez une autre heure.` : 'Cette heure est passée.', { slots });
  }
  return priced;
}

export const place = {
  name: 'order.place',
  run(s, i, ctx) {
    const staff = ctx.actor.t === 'staff', cfg = s.settings.orders;
    if (staff) ctx.need('orders.write');
    if (ctx.rid && s.byRid.has(ctx.rid)) return answer(s, s.orders.get(s.byRid.get(ctx.rid)), ctx);
    if (!staff) {
      if (!cfg.online) fail(409, 'offline', `Les commandes en ligne sont fermées pour le moment. ${CALL}`);
      if (s.pause.until > ctx.now && i.day === ctx.local.day) fail(409, 'paused', `Beaucoup de monde en ce moment : les commandes en ligne reprennent à ${hm(localParts(s.pause.until).min)}. ${CALL}`);
    }
    const phone = normPhone(i.phone);
    if (i.phone && !phone) fail(400, 'phone', 'Ce numéro de téléphone ne semble pas complet.');
    if (!staff && !phone) fail(400, 'phone', 'Votre numéro, pour vous prévenir en cas de souci.');
    const email = i.email && isEmail(i.email) ? i.email.toLowerCase() : '';
    const known = phone ? s.clients.get(s.byPhone.get(phone)) : null;
    if (!staff && known && (known.blocked || (cfg.blockAfterNoShows > 0 && known.noShows >= cfg.blockAfterNoShows))) fail(403, 'call', `Pour cette commande, merci de nous appeler directement.`);
    const priced = check(s, ctx, i, { staff });
    const big = priced.quarters >= cfg.confirmQuarters || priced.total >= cfg.confirmTotal;
    let code = ctx.code();
    while (s.byCode.has(code)) code = ctx.code();
    const o = { id: ctx.id('o'), code, day: i.day, slot: i.slot, lines: priced.lines, total: priced.total, quarters: priced.quarters, cut: i.cut || 'entier',
      source: staff ? i.source || 'tel' : 'site', status: !staff && big ? 'pending' : 'todo', cid: phone ? (known ? known.id : ctx.id('c')) : null };
    const pii = { name: capFirst(i.name) || (staff ? 'Client' : ''), phone, email, note: i.note || '' };
    if (!pii.name) fail(400, 'name', 'Votre prénom, pour le retrait.');
    ctx.emit('order.placed', { ...o, rid: ctx.rid || undefined }, pii);
    const full = { ...o, ...pii };
    if (!staff || i.tell) tell(s, ctx, o.status === 'pending' ? 'pending' : 'confirm', full);
    return answer(s, full, ctx);
  }
};

export const accept = {
  name: 'order.accept',
  run(s, i, ctx) {
    ctx.need('orders.cancel');
    const o = orderOf(s, i.id);
    if (o.status !== 'pending') fail(409, 'state', 'Cette commande n’attend plus de confirmation.');
    ctx.emit('order.accepted', { id: o.id });
    tell(s, ctx, 'accepted', o);
    return { ok: true };
  }
};
export const ready = {
  name: 'order.ready',
  run(s, i, ctx) {
    ctx.need('orders.write');
    const o = orderOf(s, i.id);
    if (o.status === 'ready') return { ok: true };
    if (!['pending', 'todo'].includes(o.status)) fail(409, 'state', 'Cette commande n’est plus à préparer.');
    ctx.emit('order.ready', { id: o.id });
    if (o.day === ctx.local.day) tell(s, ctx, 'ready', o);
    return { ok: true };
  }
};
export const done = {
  name: 'order.done',
  run(s, i, ctx) {
    ctx.need('orders.write');
    const o = orderOf(s, i.id);
    if (o.status === 'done') return { ok: true };
    if (!OPEN.includes(o.status) && o.status !== 'noshow') fail(409, 'state', 'Cette commande est annulée.');
    if (o.day > ctx.local.day) fail(409, 'early', `Cette commande est pour ${dayWord(o.day, ctx.local.day)}. Déplacez-la à aujourd’hui avant de la remettre.`);
    if (i.pay && !PAYMENTS.includes(i.pay)) fail(400, 'pay', 'Moyen de paiement inconnu.');
    if (o.status === 'noshow') ctx.emit('order.reverted', { id: o.id, to: 'ready' });
    ctx.emit('order.done', { id: o.id, at: o.day === ctx.local.day ? ctx.local.min : o.slot, pay: i.pay || null });
    return { ok: true, total: o.total };
  }
};
/** Undo the last step: a tap on the wrong line. */
export const revert = {
  name: 'order.revert',
  run(s, i, ctx) {
    ctx.need('orders.write');
    const o = orderOf(s, i.id);
    const to = { done: 'ready', ready: 'todo', noshow: 'ready', cancelled: 'todo' }[o.status];
    if (!to) fail(409, 'state', 'Rien à annuler sur cette commande.');
    if (o.status === 'cancelled') { ctx.need('orders.cancel'); check(s, ctx, { day: o.day, slot: o.slot, lines: o.lines.map((l) => ({ k: l.k, q: l.q })), force: i.force }, { staff: true, exclude: o.id }); }
    ctx.emit('order.reverted', { id: o.id, to });
    return { ok: true, status: to };
  }
};
export const cancel = {
  name: 'order.cancel',
  run(s, i, ctx) {
    ctx.need('orders.cancel');
    const o = orderOf(s, i.id);
    if (!OPEN.includes(o.status)) fail(409, 'state', 'Cette commande n’est plus en cours.');
    const refused = o.status === 'pending';
    ctx.emit('order.cancelled', { id: o.id, by: 'staff', why: i.why || '' });
    if (i.tell !== false) tell(s, ctx, refused ? 'refused' : 'cancelled', o, { why: i.why || '' });
    return { ok: true };
  }
};
export const noshow = {
  name: 'order.noshow',
  run(s, i, ctx) {
    ctx.need('orders.cancel');
    const o = orderOf(s, i.id);
    if (!['todo', 'ready'].includes(o.status)) fail(409, 'state', 'Cette commande n’est plus en attente de retrait.');
    if (tsOf(o.day, o.slot) > ctx.now) fail(409, 'early', 'L’heure du retrait n’est pas encore passée.');
    ctx.emit('order.noshow', { id: o.id, auto: false });
    return { ok: true };
  }
};
/** Change the time, the lines, the cut or the notes of an order (the team, on the phone with the client). */
export const edit = {
  name: 'order.edit',
  run(s, i, ctx) {
    ctx.need('orders.write');
    const o = orderOf(s, i.id);
    if (!OPEN.includes(o.status)) fail(409, 'state', 'Cette commande n’est plus en cours.');
    /** @type {any} */ const d = { id: o.id };
    const pii = {};
    const day = i.day || o.day, slot = i.slot ?? o.slot;
    const moved = day !== o.day || slot !== o.slot;
    if (moved || i.lines) {
      const priced = check(s, ctx, { day, slot, lines: i.lines || o.lines.map((l) => ({ k: l.k, q: l.q })), force: i.force }, { staff: true, exclude: o.id });
      if (moved) { d.day = day; d.slot = slot; }
      if (i.lines) { d.lines = priced.lines; d.total = priced.total; d.quarters = priced.quarters; }
    }
    if (i.cut) d.cut = i.cut;
    if (i.note != null) pii.note = i.note;
    if (i.staffNote != null) pii.staffNote = i.staffNote;
    if (Object.keys(d).length === 1 && !Object.keys(pii).length) return { ok: true };
    if (Object.keys(pii).length) d.cid = o.cid;
    ctx.emit('order.changed', d, Object.keys(pii).length ? pii : undefined);
    if (moved && i.tell !== false) tell(s, ctx, 'moved', { ...o, day, slot });
    return { ok: true };
  }
};
export const seen = {
  name: 'order.seen',
  run(s, i, ctx) {
    ctx.need('orders.write');
    const ids = i.ids.filter((id) => { const o = s.orders.get(id); return o && !o.seen; });
    if (ids.length) ctx.emit('order.seen', { ids });
    return { ok: true };
  }
};
/** "On a 10 minutes de retard" : tell everyone whose pickup is in the next `within` minutes. */
export const delay = {
  name: 'order.delay',
  run(s, i, ctx) {
    ctx.need('orders.write');
    let n = 0;
    for (const id of s.byDay.get(ctx.local.day) || []) {
      const o = s.orders.get(id);
      if (!o || !['todo', 'pending'].includes(o.status) || o.slot < ctx.local.min - 5 || o.slot > ctx.local.min + i.within) continue;
      ctx.emit('order.changed', { id: o.id, delay: i.minutes });
      if (tell(s, ctx, 'delay', o, { minutes: i.minutes })) n++;
    }
    return { ok: true, told: n };
  }
};

/* ---------------- the client, from the link in the confirmation ---------------- */

function clientMay(s, o, ctx) {
  if (!['pending', 'todo'].includes(o.status)) fail(409, 'state', o.status === 'ready' ? `Votre commande est déjà prête. ${CALL}` : 'Cette commande n’est plus en cours.');
  if (tsOf(o.day, o.slot) - ctx.now < s.settings.orders.cancelUntil * 60000) fail(409, 'late', `C’est trop proche de l’heure du retrait pour changer en ligne. ${CALL}`);
}
export const clientCancel = {
  name: 'order.client-cancel',
  run(s, i, ctx) {
    const o = orderByToken(s, ctx.secret, i.token);
    if (o.status === 'cancelled') return { ok: true };
    clientMay(s, o, ctx);
    ctx.emit('order.cancelled', { id: o.id, by: 'client', why: i.why || '' });
    tell(s, ctx, 'cancelledByClient', o);
    return { ok: true };
  }
};
export const clientMove = {
  name: 'order.client-move',
  run(s, i, ctx) {
    const o = orderByToken(s, ctx.secret, i.token);
    clientMay(s, o, ctx);
    if (i.day === o.day && i.slot === o.slot) return answer(s, o, ctx);
    if (s.pause.until > ctx.now && i.day === ctx.local.day) fail(409, 'paused', `Beaucoup de monde en ce moment. ${CALL}`);
    check(s, ctx, { day: i.day, slot: i.slot, lines: o.lines.map((l) => ({ k: l.k, q: l.q })) }, { staff: false, exclude: o.id });
    ctx.emit('order.changed', { id: o.id, day: i.day, slot: i.slot });
    const next = { ...o, day: i.day, slot: i.slot };
    tell(s, ctx, 'moved', next);
    return answer(s, next, ctx);
  }
};
