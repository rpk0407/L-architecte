// @ts-check
// Clients and the requests for a reception (a buffet, a large order for an event, a big table).
import { fail } from '../core/engine.js';
import { capFirst, normPhone, isEmail } from '../lib/util.js';
import { isDay, addDays, dayLabel } from '../lib/time.js';
import { tell } from './common.js';

function clientOf(s, id) { const c = s.clients.get(id); if (!c) fail(404, 'not_found', 'Fiche introuvable.'); return c; }

export const noteClient = {
  name: 'client.note',
  run(s, i, ctx) {
    ctx.need('clients.write');
    const c = clientOf(s, i.id), pii = {};
    if (i.note != null) pii.note = i.note;
    if (i.name != null) pii.name = capFirst(i.name);
    if (i.email != null) { if (i.email && !isEmail(i.email)) fail(400, 'email', 'Cette adresse e-mail ne semble pas complète.'); pii.email = i.email.toLowerCase(); }
    ctx.emit('client.noted', { id: c.id }, pii);
    return { ok: true };
  }
};
/** Block a number from ordering online, forgive its missed pickups, or record its yes to news from the shop. */
export const flagClient = {
  name: 'client.flag',
  run(s, i, ctx) {
    ctx.need('clients.write');
    const c = clientOf(s, i.id);
    ctx.emit('client.flag', { id: c.id, blocked: i.blocked, optin: i.optin, forgive: i.forgive || undefined });
    return { ok: true };
  }
};
/** GDPR: the person's name, number, e-mail and notes leave the journal for good; the orders stay, anonymous. */
export const eraseClient = {
  name: 'client.erase',
  run(s, i, ctx) {
    if (ctx.actor.t !== 'system') ctx.need('clients.erase');
    const c = clientOf(s, i.id);
    for (const o of s.orders.values()) if (o.cid === c.id && ['pending', 'todo', 'ready'].includes(o.status)) fail(409, 'open', 'Cette personne a une commande en cours. Terminez-la ou annulez-la d’abord.');
    ctx.emit('client.erased', { id: c.id });
    return { ok: true };
  }
};

const KINDS = ['reception', 'buffet', 'plateaux', 'tablee', 'entreprise', 'autre'];
const CALL = 'Appelez-nous, on s’en occupe.';
/** A request from the site's form (or noted by the team after a call). */
export const submitInquiry = {
  name: 'inquiry.submit',
  run(s, i, ctx) {
    const staff = ctx.actor.t === 'staff';
    if (staff) ctx.need('inquiries.write');
    if (ctx.rid) for (const q of s.inquiries.values()) if (q.rid === ctx.rid) return { id: q.id, code: q.code };
    const phone = normPhone(i.phone), email = i.email && isEmail(i.email) ? i.email.toLowerCase() : '';
    if (!phone && !email) fail(400, 'contact', 'Un numéro ou un e-mail, pour vous répondre.');
    if (i.date && (!isDay(i.date) || i.date < ctx.local.day)) fail(400, 'date', 'Cette date est passée.');
    // what was picked on the event menu and the meal trays: priced here, never by the page
    const cfg = s.settings.traiteur || { on: false, notice: 24, plateau: { on: false } }, picked = (i.lines || []).length + (i.trays || []).length > 0;
    const lines = [], trays = [];
    let estimate = 0;
    if (picked) {
      if (!staff && !cfg.on) fail(409, 'offline', `Les demandes traiteur en ligne sont fermées pour le moment. ${CALL}`);
      if (!i.date) fail(400, 'date', 'Pour quel jour ?');
      const first = addDays(ctx.local.day, Math.ceil(cfg.notice / 24));
      if (!staff && i.date < first) fail(409, 'notice', `En ligne, on prend les demandes à partir de ${dayLabel(first)}. Pour plus tôt, ${CALL.toLowerCase()}`);
      const m = new Map();
      for (const { k, q } of i.lines || []) m.set(k, (m.get(k) || 0) + q);
      for (const [k, q] of m) {
        const it = s.items.get(k);
        if (!it || !it.active || it.menu !== 'evenement') fail(409, 'items', 'Un article n’est plus à la carte traiteur. Rechargez la page.', { k });
        lines.push({ k, q, p: it.price, n: it.name, u: it.unit || '1', g: it.group });
        estimate += it.price * q;
      }
      const pl = cfg.plateau || {};
      for (const t of i.trays || []) {
        if (!pl.on) fail(409, 'items', `Les plateaux repas ne se demandent pas en ligne pour le moment. ${CALL}`);
        for (const [key, list, word] of [['e', pl.entrees, 'Cette entrée'], ['p', pl.plats, 'Ce plat'], ['d', pl.desserts, 'Ce dessert'], ['b', pl.boissons, 'Cette boisson']])
          if (!(list || []).includes(t[key])) fail(409, 'items', `${word} n’est plus proposé${word.endsWith('e') ? 'e' : ''} : ${t[key] || '—'}.`, { tray: t });
        trays.push({ e: t.e, p: t.p, d: t.d, b: t.b, q: t.q, price: pl.price });
        estimate += pl.price * t.q;
      }
    }
    const kind = KINDS.includes(i.kind) ? i.kind : trays.length && !lines.length ? 'plateaux' : lines.length ? 'buffet' : 'reception';
    const id = ctx.id('q'), code = ctx.code().replace('CQ-', 'R-');
    const cid = phone ? s.byPhone.get(phone) || ctx.id('c') : null;
    const pii = { name: capFirst(i.name), phone, email, message: i.message || '', address: i.address || '' };
    ctx.emit('inquiry.received', { id, code, kind, date: i.date || '', guests: i.guests || 0, budget: i.budget || 0, cid, source: staff ? 'tel' : 'site', rid: ctx.rid,
      ...(picked ? { lines, trays, estimate, time: i.time ?? null } : {}) }, pii);
    if (!staff) tell(s, ctx, 'inquiry', { id, code, cid, ...pii });
    return { id, code, estimate, kind };
  }
};
const NEXT = { new: ['quoted', 'declined', 'cancelled', 'accepted'], quoted: ['quoted', 'accepted', 'declined', 'cancelled'], accepted: ['deposit', 'done', 'cancelled', 'quoted'], deposit: ['done', 'cancelled'], done: [], declined: ['new'], cancelled: ['new'] };
/** Move a request along: devis envoyé, accepté, acompte reçu, livré; or refusé, annulé. */
export const inquiryStatus = {
  name: 'inquiry.status',
  run(s, i, ctx) {
    ctx.need('inquiries.write');
    const q = s.inquiries.get(i.id);
    if (!q) fail(404, 'not_found', 'Demande introuvable.');
    if (!(NEXT[q.status] || []).includes(i.status)) fail(409, 'state', 'Cette étape ne suit pas la précédente.');
    if (i.status === 'quoted' && !i.amount) fail(400, 'amount', 'Le montant du devis.');
    ctx.emit('inquiry.status', { id: q.id, cid: q.cid, status: i.status, amount: i.amount, deposit: i.deposit, date: i.date, guests: i.guests, why: i.why }, i.text ? { text: i.text } : undefined);
    if (i.tell !== false && i.status === 'quoted') tell(s, ctx, 'quote', q, { amount: i.amount, deposit: i.deposit || 0, text: i.text || '' });
    if (i.tell !== false && i.status === 'declined') tell(s, ctx, 'inquiryDeclined', q, { why: i.why || '' });
    return { ok: true };
  }
};
export const noteInquiry = {
  name: 'inquiry.note',
  run(s, i, ctx) {
    ctx.need('inquiries.write');
    const q = s.inquiries.get(i.id);
    if (!q) fail(404, 'not_found', 'Demande introuvable.');
    ctx.emit('inquiry.noted', { id: q.id, cid: q.cid }, { note: i.note });
    return { ok: true };
  }
};
