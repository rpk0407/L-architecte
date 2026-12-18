// @ts-check
// The carte, the items, the hours, the settings, the pause.
import { fail } from '../core/engine.js';
import { hm, capFirst, fold } from '../lib/util.js';
import { addDays, dayLabel } from '../lib/time.js';
import { ALLERGENS, CATEGORIES } from '../domain/defaults.js';
import { closingOf, rangeAt } from '../domain/hours.js';

/** Publish the day's carte: which dishes are in the window, at what price, how many portions. */
export const publishCarte = {
  name: 'carte.publish',
  run(s, i, ctx) {
    ctx.need('carte.write');
    const day = i.day || ctx.local.day;
    if (day < ctx.local.day) fail(409, 'past', 'Cette journée est passée.');
    /** @type {Record<string, any>} */ const items = {};
    for (const [id, e] of Object.entries(i.items)) {
      const it = s.items.get(id);
      if (!it || it.fixed || it.menu || !it.active) continue;
      items[id] = { on: e.on !== false, ...(e.price ? { price: e.price } : {}), ...(typeof e.left === 'number' ? { left: e.left } : {}) };
    }
    ctx.emit('carte.published', { day, items });
    return { ok: true, day, count: Object.values(items).filter((e) => e.on).length };
  }
};
/** Portions left of a dish today (0: sold out on the site at once). */
export const setLeft = {
  name: 'carte.left',
  run(s, i, ctx) {
    ctx.need('carte.write');
    const day = ctx.local.day, c = s.cartes.get(day);
    if (!c || !c.items[i.id]) fail(409, 'unpublished', 'Ce plat n’est pas à la carte d’aujourd’hui.');
    ctx.emit('carte.left', { day, id: i.id, left: i.left });
    return { ok: true };
  }
};
/** "Épuisé" on an item for a day (it comes back by itself the next day). */
export const availability = {
  name: 'item.availability',
  run(s, i, ctx) {
    ctx.need('carte.write');
    const it = s.items.get(i.id);
    if (!it) fail(404, 'not_found', 'Article introuvable.');
    const day = i.day || ctx.local.day;
    if (((s.off.get(day) || new Set()).has(i.id)) === !i.on) return { ok: true };
    ctx.emit('item.availability', { id: i.id, day, on: i.on });
    return { ok: true };
  }
};
export const saveItem = {
  name: 'item.save',
  run(s, i, ctx) {
    ctx.need('catalog.write');
    const old = i.id ? s.items.get(i.id) : null;
    if (i.id && !old) fail(404, 'not_found', 'Article introuvable.');
    const name = i.name != null ? capFirst(i.name) : old.name;
    if (!name) fail(400, 'name', 'Le nom de l’article.');
    const menu = i.menu ?? (old ? old.menu : undefined);
    for (const it of s.items.values()) if (it.active && it.id !== i.id && (it.menu || '') === (menu || '') && fold(it.name) === fold(name)) fail(409, 'duplicate', `« ${it.name} » existe déjà.`);
    if (menu && (i.fixed || i.orderable)) fail(400, 'menu', 'Un article de la carte traiteur se demande par devis : il ne se retire pas au comptoir.');
    const cat = i.cat || (old ? old.cat : 'traiteur');
    if (!CATEGORIES.includes(cat)) fail(400, 'cat', 'Rayon inconnu.');
    const allergens = (i.allergens || (old ? old.allergens : [])).filter((a) => ALLERGENS.includes(a));
    const id = i.id || ctx.id('i');
    // a new line of the event menu goes to the end of its section (or opens a new section after the others)
    const group = menu ? capFirst(i.group ?? (old ? old.group : '')) || 'Autres' : '';
    const peers = menu ? [...s.items.values()].filter((it) => it.menu === menu) : [], mine = peers.filter((it) => it.group === group);
    const place = !menu || old || i.order != null ? undefined : mine.length ? Math.max(...mine.map((it) => it.order || 0)) : Math.min(999, Math.max(99, ...peers.map((it) => it.order || 0)) + 1);
    const next = { id, name, short: old ? old.short : name.toLowerCase(), price: i.price ?? (old ? old.price : 0), cat, unit: i.unit || (old ? old.unit : 'portion'),
      fixed: i.fixed ?? (old ? old.fixed : false), orderable: i.orderable ?? (old ? old.orderable : false), quarters: i.quarters ?? (old ? old.quarters : 0),
      allergens, active: i.active ?? (old ? old.active : true), photo: old ? old.photo : '', order: i.order ?? (old ? old.order : place ?? 50),
      from: i.from ?? (old ? old.from : undefined), until: i.until ?? (old ? old.until : undefined), notice: i.notice ?? (old ? old.notice : undefined),
      ...(menu ? { menu, group } : {}) };
    if (next.orderable && !next.price) fail(400, 'price', 'Un article commandable en ligne a un prix.');
    if (next.from && next.until && next.from > next.until) fail(400, 'dates', 'La date de fin est avant la date de début.');
    ctx.emit('item.saved', next);
    return { id };
  }
};

/** A closure or a day with other hours. Says which orders that day are now outside the hours. */
export const setException = {
  name: 'hours.exception',
  run(s, i, ctx) {
    ctx.need('hours.write');
    if (i.day < ctx.local.day) fail(409, 'past', 'Cette date est passée.');
    if (!i.closed && !i.hours) fail(400, 'hours', 'Fermé, ou ouvert de quelle heure à quelle heure ?');
    ctx.emit('hours.exception', { day: i.day, closed: !!i.closed, hours: i.closed ? undefined : i.hours, label: i.label || '' });
    const hit = [];
    for (const id of s.byDay.get(i.day) || []) {
      const o = s.orders.get(id);
      if (o && ['pending', 'todo', 'ready'].includes(o.status) && (i.closed || !i.hours.some(([a, b]) => o.slot >= a && o.slot < b))) hit.push(id);
    }
    return { ok: true, orders: hit, message: hit.length ? `${hit.length} commande(s) déjà prise(s) pour ${dayLabel(i.day)} : à déplacer ou à annuler.` : '' };
  }
};
export const removeException = {
  name: 'hours.exception.remove',
  run(s, i, ctx) {
    ctx.need('hours.write');
    if (s.exceptions.has(i.day)) ctx.emit('hours.exception.removed', { day: i.day });
    return { ok: true };
  }
};
/** Stop the site's orders for today's rush; they come back by themselves. */
export const pause = {
  name: 'orders.pause',
  run(s, i, ctx) {
    ctx.need('orders.pause');
    if (!i.minutes) { if (s.pause.until > ctx.now) ctx.emit('orders.paused', { until: 0, why: '' }); return { ok: true, until: 0 }; }
    const day = ctx.local.day, r = rangeAt(s, day, ctx.local.min);
    const end = i.minutes >= 600 ? closingOf(s, day) || 1439 : Math.min(ctx.local.min + i.minutes, r ? r[1] : ctx.local.min + i.minutes);
    const until = ctx.now + (end - ctx.local.min) * 60000;
    ctx.emit('orders.paused', { until, why: i.why || '' });
    return { ok: true, until, text: 'Commandes en ligne en pause jusqu’à ' + hm(end) + '.' };
  }
};

/** Réglages. Each section is validated by the route's schema; here only what a schema cannot say. */
export const changeSettings = {
  name: 'settings.change',
  run(s, i, ctx) {
    ctx.need('settings.write');
    const p = i.patch, cur = s.settings;
    const o = { ...cur.orders, ...(p.orders || {}) }, b = { ...cur.broche, ...(p.broche || {}) };
    if (o.lateAfter > o.releaseAfter) fail(400, 'orders', 'Le délai « pas venu » ne peut pas dépasser celui où les poulets sont remis en vente.');
    if (o.confirmQuarters > o.maxQuarters) fail(400, 'orders', 'Le seuil de confirmation dépasse la taille maximale d’une commande en ligne.');
    if (b.walkin > b.batch) fail(400, 'broche', 'La part du comptoir dépasse la taille d’une fournée.');
    ctx.emit('settings.changed', { patch: p });
    return { ok: true };
  }
};
export const dismiss = {
  name: 'task.dismiss',
  run(s, i, ctx) {
    ctx.need('board.read');
    ctx.emit('task.dismissed', { key: i.key, day: ctx.local.day });
    return { ok: true };
  }
};
export { addDays };
