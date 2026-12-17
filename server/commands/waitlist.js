// @ts-check
// The waiting list: a client who finds his day full (or no time that suits him) leaves a first name and an address; when a
// place frees up, the salon writes to him with a link that takes it in two touches. Nobody at the salon has to do anything.
//
// The rules (docs/liste-attente.md says why):
// - First come, first served: the list is read in the order people joined it.
// - A place far enough ahead (RUSH_MIN or more) is KEPT for the first person it suits, OFFER_MIN minutes, then passed to
//   the next one. A place that starts sooner is OPEN: everyone it suits is told at once (OPEN_CAP at most) and the first to
//   confirm takes it, because a place kept 30 minutes for someone who does not read it would be lost for everyone.
// - Never the same place twice to the same person (w.tried), never one place kept for two people (the run's own claims),
//   at most MAX_OFFERS offers per entry, nothing during the quiet hours (a place kept at night would be gone by morning),
//   and never a place that starts in less than LEAD_MIN minutes (time to read it and come).
// - An entry ends by itself: booked (from the offer or any other way, the same day), its day gone, or MAX_OFFERS unanswered.
// - The client leaves the list or gives a place back from the links of his e-mails (http/routes-public.js).
// Runs from the tick (commands/system.js), and right after anything frees time (http/app.js wakes it).
import { fail } from '../core/engine.js';
import { str, int, opt, obj, day, id, oneOf, parse } from '../lib/validate.js';
import { freeSlots } from '../domain/availability.js';
import { normPhone, capFirst, isEmail, maskEmail } from '../lib/util.js';
import { queueMessage, whenWords, afterQuiet } from '../domain/messages.js';
import { snapshotServices } from './common.js';
import { clientByEmail } from './clients.js';
import { diffDays, fmtTime, dayLong, instantOf, fmtDur } from '../../shared/dates.js';
import { fmtEur } from '../../shared/money.js';

/** A place kept for one person, in minutes. */
export const OFFER_MIN = 30;
/** Below this many minutes before the place starts, it is open to everyone waiting for it: first to confirm takes it. */
export const RUSH_MIN = 180;
/** A place is offered only if it starts at least this long after the offer leaves. */
export const LEAD_MIN = 30;
/** Offers per entry, at most: then the entry ends (« plus de réponse »), so nobody gets a mail every hour. */
export const MAX_OFFERS = 4;
/** People told at once about one open place. */
export const OPEN_CAP = 10;
/** Days one contact may wait for at once. */
export const DAYS_PER_CONTACT = 3;

/** The moments of the day a client may ask for, in minutes after midnight [from, to): a place starts inside. */
export const WINDOWS = /** @type {const} */ ({ day: [0, 1440], matin: [0, 720], 'apres-midi': [720, 960], soir: [960, 1440] });
/** @param {number} from @param {number} to */
export function windowOf(from, to) {
  for (const [k, [a, b]] of Object.entries(WINDOWS)) if (a === from && b === to) return k;
  return '';
}
/** « l'après-midi », « entre 10 h et 14 h », or '' for the whole day. */
export function windowWords(from, to) {
  const k = windowOf(from, to);
  if (k === 'day' || (from <= 0 && to >= 1440)) return '';
  if (k === 'matin') return 'le matin';
  if (k === 'apres-midi') return 'l’après-midi';
  if (k === 'soir') return 'en fin de journée';
  return 'entre ' + fmtTime(from) + ' et ' + fmtTime(to);
}

const LIVE = new Set(['waiting', 'offered']);
const ACTIVE = new Set(['pending', 'booked', 'arrived', 'in_chair']);
const capital = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
const slotKey = (staffId, start) => staffId + '|' + start;
const lower = (e) => String(e || '').trim().toLowerCase();

/** Is this entry the same person as that contact (a number, an address)? */
function sameContact(w, phone, email) {
  return (!!phone && !!w.phone && w.phone === phone) || (!!email && !!w.email && lower(w.email) === lower(email));
}

/* ---------------- joining ---------------- */

const waitSchema = obj({
  day: day(), staffId: str({ min: 1, max: 64 }), serviceId: id(),
  window: opt(oneOf(/** @type {any} */ (Object.keys(WINDOWS)))), from: opt(int({ min: 0, max: 1439 })), to: opt(int({ min: 1, max: 1440 })),
  first: str({ min: 2, max: 40, pattern: /^[^:/]*$/ }), phone: opt(str({ max: 24 })), email: opt(str({ max: 120 })), clientId: opt(id())
});

/**
 * Join the list for one day. The site asks what the salon books with (settings.booking.contact: an address, or a number);
 * the counter may give either. Refused while a place that suits is still free: the client takes it directly.
 * Returns the entry's id (and already: true when the same person already waits for that day, with what he asked then).
 */
export const addWait = {
  run(s, input, ctx) {
    if (!s.settings.booking.waitlist) fail(409, 'off', 'La liste d’attente est désactivée.');
    const x = parse(waitSchema, input);
    const client = ctx.actor.t === 'client';
    const [sv] = snapshotServices(s, [x.serviceId]);
    const svc = s.services.get(sv.id);
    if (client && (!svc || svc.online === false || svc.pack)) fail(409, 'not_online', 'Cette prestation se réserve au salon.');
    if (x.staffId !== 'any') {
      const st = s.staff.get(x.staffId);
      if (!st || !st.active || !st.chair || (client && !st.bookable)) fail(404, 'not_found', 'Ce barbier ne prend pas de rendez-vous.');
    }
    const phone = x.phone ? normPhone(x.phone) : '';
    if (x.phone && !phone) fail(400, 'invalid', 'phone : ce numéro n’est pas valide.');
    const email = x.email ? lower(x.email) : '';
    if (x.email && !isEmail(email)) fail(400, 'invalid', 'email : indique une adresse e-mail valide.');
    const byEmail = s.settings.booking.contact === 'email';
    if (client && byEmail && !email) fail(400, 'invalid', 'email : indique ton adresse e-mail, c’est là qu’on te prévient.');
    if (client && !byEmail && !phone) fail(400, 'invalid', 'phone : indique ton numéro, c’est là qu’on te prévient.');
    if (!phone && !email) fail(400, 'invalid', 'Indique une adresse e-mail ou un numéro pour prévenir la personne.');
    if (x.day < ctx.local.day) fail(400, 'invalid', 'Cette journée est passée.');
    if (diffDays(ctx.local.day, x.day) > s.settings.booking.maxDaysAhead) fail(400, 'invalid', 'Cette journée est trop loin pour réserver.');
    const [from, to] = x.window ? WINDOWS[x.window] : [x.from ?? 0, x.to ?? 1440];
    if (to <= from) fail(400, 'invalid', 'Choisis un moment de la journée.');

    const mine = [...s.waitlist.values()].filter((w) => LIVE.has(w.status) && w.day >= ctx.local.day && sameContact(w, phone, email));
    const same = mine.find((w) => w.day === x.day);
    if (same) return { ok: true, already: true, id: same.id, window: windowOf(same.from, same.to) || 'day' };
    if (mine.length >= DAYS_PER_CONTACT) fail(409, 'too_many', 'Tu attends déjà une place sur ' + DAYS_PER_CONTACT + ' journées. Retire-toi d’une d’elles pour en ajouter une.');

    // on the site, a place that suits is free right now: no need to wait for it, take it (the counter may add anyone)
    const dur = sv.dur + (svc && svc.buffer ? svc.buffer : 0);
    const now = client && freeSlots(s, { day: x.day, dur, serviceIds: [sv.id], staffId: x.staffId, now: ctx.now, local: ctx.local, online: true })
      .find((m) => m.m >= from && m.m < to);
    if (now) {
      const st = s.staff.get(now.staffId);
      fail(409, 'free_now', 'Il reste une place ce jour-là à ' + fmtTime(now.m) + (st ? ' avec ' + st.name : '') + ' : prends-la directement.', { start: now.m, staffId: now.staffId });
    }

    const wid = ctx.id('wl');
    const byPhone = phone ? s.clientByPhone.get(phone) : null;
    const byMail = !byPhone && email ? clientByEmail(s, email) : null;
    const cid = (!client && x.clientId) || byPhone || (byMail ? byMail.id : null) || null;
    const first = capFirst(x.first.split(/\s+/)[0]);
    ctx.emit('waitlist.added', { id: wid, day: x.day, staffId: x.staffId, serviceId: sv.id, from, to, clientId: cid, cid: cid || undefined, src: client ? 'site' : 'salon' },
      { first, ...(phone ? { phone } : {}), ...(email ? { email } : {}) });
    const mail = email && client ? joinedMail(s, ctx, { id: wid, day: x.day, staffId: x.staffId, serviceId: sv.id, from, to, clientId: cid, first, email }) : null;
    return { id: wid, window: windowOf(from, to) || 'day', ...(email ? { to: maskEmail(email) } : {}), ...(mail ? { mail } : {}) };
  }
};

/** The mail that says « c'est noté », with the way off the list: the address is checked by the same token. */
function joinedMail(s, ctx, w) {
  if (s.settings.messages.email === false) return null;
  const shop = s.settings.shop;
  const link = ctx.meta && ctx.meta.waitLink ? ctx.meta.waitLink(w.id) : '';
  const what = describe(s, w);
  const text = [
    'Bonjour ' + w.first + ',', '',
    'C’est noté : tu es sur la liste d’attente pour ' + what.when + ', ' + what.who + ' (' + what.service + ').', '',
    'Dès qu’une place se libère, on t’écrit ici avec un lien pour la prendre en deux touches. Si elle est dans plus de 3 heures, elle est gardée pour toi ' + OFFER_MIN + ' minutes ; plus tôt que ça, la première personne qui la prend l’a.', '',
    ...(link ? ['Tu as trouvé autrement, ou ça ne t’intéresse plus ? Retire-toi de la liste ici : ' + link, ''] : []),
    'À bientôt,', 'L’équipe ' + shop.name + (shop.phone ? ' · ' + shop.phone : '')
  ].join('\n');
  return queueMessage(s, ctx, {
    key: 'mwlj_' + w.id, channel: 'email', template: 'waitlistJoined', to: w.email, cid: w.clientId, vars: {},
    subject: 'Liste d’attente : ' + what.when + ' · ' + shop.name, text,
    ...(link ? { cta: { label: 'Voir ma demande', url: link }, links: [link] } : {})
  });
}

/** The words of an entry: « jeudi 18 décembre, l'après-midi », « avec JKut » or « avec n'importe quel barbier ». */
export function describe(s, w) {
  const st = w.staffId && w.staffId !== 'any' ? s.staff.get(w.staffId) : null;
  const sv = s.services.get(w.serviceId);
  const win = windowWords(w.from, w.to);
  return { when: dayLong(w.day) + (win ? ', ' + win : ''), who: st ? 'avec ' + st.name : 'avec n’importe quel barbier', service: sv ? sv.name : 'ta prestation' };
}

/* ---------------- leaving, giving a place back ---------------- */

/** Ends an entry (the counter's ✕, the client's « Me retirer »), and gives back the place it was holding. */
function end(s, ctx, w, status, by) {
  ctx.emit('waitlist.updated', { id: w.id, patch: { status, offer: null, endedBy: by } });
  if (w.offer && w.offer.holdId && s.holds.has(w.offer.holdId)) ctx.emit('hold.released', { id: w.offer.holdId });
}

export const removeWait = {
  run(s, input, ctx) {
    const w = s.waitlist.get(input.id);
    if (!w || w.status === 'removed') fail(404, 'not_found', 'Demande introuvable.');
    end(s, ctx, w, 'removed', ctx.actor.t === 'client' ? 'client' : 'salon');
    return { ok: true };
  }
};

/** The client's « Me retirer de la liste », from the link of his mail (the token proves it is his). */
export const leaveWait = {
  run(s, input, ctx) {
    const w = s.waitlist.get(String(input.id || ''));
    if (!w) fail(404, 'not_found', 'Demande introuvable.');
    if (!LIVE.has(w.status)) return { ok: true, status: w.status };
    end(s, ctx, w, 'removed', 'client');
    return { ok: true, status: 'removed' };
  }
};

/** « Je ne peux pas » on a place offered: it goes to the next person now, and he stays on the list for another one. */
export const declineOffer = {
  run(s, input, ctx) {
    const w = s.waitlist.get(String(input.id || ''));
    if (!w) fail(404, 'not_found', 'Demande introuvable.');
    if (w.status !== 'offered' || !w.offer) return { ok: true, status: w.status };
    ctx.emit('waitlist.updated', { id: w.id, patch: { status: (w.offers || 0) >= MAX_OFFERS ? 'expired' : 'waiting', offer: null, ...((w.offers || 0) >= MAX_OFFERS ? { endedBy: 'system' } : {}) } });
    if (w.offer.holdId && s.holds.has(w.offer.holdId)) ctx.emit('hold.released', { id: w.offer.holdId });
    return { ok: true, status: 'waiting' };
  }
};

/* ---------------- the offers ---------------- */

/** A booking of the same person on the entry's day, made after he joined: he found a place, the entry is done. */
export function servedBy(s, w) {
  for (const id of s.apptsByDay.get(w.day) || []) {
    const a = s.appts.get(id);
    if (!a || !ACTIVE.has(a.status) || (a.createdAt || 0) < w.at) continue;
    if (w.clientId && a.clientId === w.clientId) return a.id;
    const c = a.clientId ? s.clients.get(a.clientId) : null;
    if (c && !c.erased && sameContact(w, c.phone, c.email)) return a.id;
  }
  return null;
}

/** Is an open offer's place still free for that service (nobody took it, no hold on it)? */
function openStillFree(s, ctx, w) {
  const sv = s.services.get(w.serviceId);
  if (!sv || !w.offer) return false;
  return freeSlots(s, { day: w.day, dur: sv.dur + (sv.buffer || 0), serviceIds: [sv.id], staffId: w.offer.staffId, now: ctx.now, local: ctx.local, online: true })
    .some((x) => x.m === w.offer.start);
}

/**
 * One pass over the list: entries that ended, offers that ran out, then new offers. Returns the ids of the messages it
 * queued, so a caller can send them now (http/scheduler.js dispatchNow) rather than at the next tick.
 * @param {any} s @param {any} ctx @param {{ cap?: number }} [o]
 * @returns {{ ids: string[], offered: number, changed: number }}
 */
export function runOffers(s, ctx, o = {}) {
  const B = s.settings.booking, M = s.settings.messages;
  const out = { ids: /** @type {string[]} */ ([]), offered: 0, changed: 0 };
  if (!B.waitlist) return out;
  const L = ctx.local, now = ctx.now;
  const cap = o.cap ?? 40;
  /** the status each entry has after this pass's own changes (the state only sees them once the command is over) */
  const status = new Map();
  const patch = (w, p) => { ctx.emit('waitlist.updated', { id: w.id, patch: p }); if (p.status) status.set(w.id, p.status); out.changed++; };

  // 1. what ended by itself
  for (const w of s.waitlist.values()) {
    if (!LIVE.has(w.status)) continue;
    if (out.changed >= cap) break;
    if (w.day < L.day) { patch(w, { status: 'expired', offer: null, endedBy: 'system' }); continue; }
    const served = servedBy(s, w);
    if (served) {
      patch(w, { status: 'booked', apptId: served, offer: null, endedBy: 'client', via: 'self' });
      if (w.offer && w.offer.holdId && s.holds.has(w.offer.holdId)) ctx.emit('hold.released', { id: w.offer.holdId });
      continue;
    }
    if (w.status === 'offered' && w.offer) {
      const gone = w.offer.exp <= now || (w.offer.open ? !openStillFree(s, ctx, w) : !s.holds.has(w.offer.holdId));
      if (!gone) continue;
      const last = (w.offers || 0) >= MAX_OFFERS;
      patch(w, { status: last ? 'expired' : 'waiting', offer: null, ...(last ? { endedBy: 'system' } : {}) });
      if (!w.offer.open && w.offer.holdId && s.holds.has(w.offer.holdId)) ctx.emit('hold.released', { id: w.offer.holdId });
    }
  }

  // 2. new offers: never at night, never when the salon switched the message off
  if (M.waitlist === false || afterQuiet(M.quiet, now) > now) return out;
  /** places kept in this pass: not in the state yet, so the next person never gets the same one */
  const claimed = /** @type {{ staffId: string, day: string, start: number, end: number }[]} */ ([]);
  /** people told about one open place in this pass (and before it) */
  const openCount = new Map();
  for (const w of s.waitlist.values()) if (w.status === 'offered' && w.offer && w.offer.open && status.get(w.id) !== 'waiting') {
    const k = w.day + '|' + slotKey(w.offer.staffId, w.offer.start);
    openCount.set(k, (openCount.get(k) || 0) + 1);
  }
  const queue = [...s.waitlist.values()]
    .filter((w) => (status.get(w.id) || w.status) === 'waiting' && w.day >= L.day && (w.offers || 0) < MAX_OFFERS)
    .sort((a, b) => a.at - b.at);
  for (const w of queue) {
    if (out.offered + out.changed >= cap) break;
    const sv = s.services.get(w.serviceId);
    if (!sv || sv.active === false) continue;
    const dur = sv.dur + (sv.buffer || 0);
    const tried = new Set(w.tried || []);
    const ahead = diffDays(L.day, w.day) * 1440;
    let pick = null;
    for (const x of freeSlots(s, { day: w.day, dur, serviceIds: [sv.id], staffId: w.staffId, now, local: L, online: true, each: true })) {
      if (x.m < w.from || x.m >= w.to) continue;
      const lead = ahead + x.m - L.min;
      if (lead < LEAD_MIN) continue;
      for (const staffId of x.free || [x.staffId]) {
        if (tried.has(slotKey(staffId, x.m))) continue;
        if (claimed.some((c) => c.staffId === staffId && c.day === w.day && c.start < x.m + dur && x.m < c.end)) continue;
        const open = lead < RUSH_MIN;
        if (open && (openCount.get(w.day + '|' + slotKey(staffId, x.m)) || 0) >= OPEN_CAP) continue;
        pick = { staffId, start: x.m, open, lead };
        break;
      }
      if (pick) break;
    }
    if (!pick) continue;
    const key = slotKey(pick.staffId, pick.start);
    /** @type {any} */
    let offer;
    if (pick.open) {
      // open: no place kept; good until a little before it starts (the site's own notice), first to confirm takes it
      const exp = instantOf(w.day, pick.start) - Math.max(B.minNoticeMin || 0, 10) * 60000;
      offer = { open: true, staffId: pick.staffId, start: pick.start, exp, at: now };
      const k = w.day + '|' + key;
      openCount.set(k, (openCount.get(k) || 0) + 1);
    } else {
      const hid = ctx.id('ho');
      const exp = now + OFFER_MIN * 60000;
      ctx.emit('appt.held', { id: hid, staffId: pick.staffId, day: w.day, start: pick.start, dur, serviceIds: [sv.id], exp, by: 'waitlist' });
      claimed.push({ staffId: pick.staffId, day: w.day, start: pick.start, end: pick.start + dur });
      offer = { holdId: hid, staffId: pick.staffId, start: pick.start, exp, at: now };
    }
    ctx.emit('waitlist.updated', { id: w.id, patch: { status: 'offered', offer, offers: (w.offers || 0) + 1, tried: [...(w.tried || []), key].slice(-40) } });
    status.set(w.id, 'offered');
    out.offered++;
    out.ids.push(...offerMessages(s, ctx, w, offer, sv));
  }
  return out;
}

/**
 * The offer, by e-mail when the entry has an address (the salon's way here), and by text when it has a number and the
 * salon books by number. Keys per entry and place: a pass run twice writes once.
 * @returns {string[]} the ids queued
 */
function offerMessages(s, ctx, w, offer, sv) {
  const M = s.settings.messages, shop = s.settings.shop;
  const st = s.staff.get(offer.staffId);
  const barber = st ? st.name : 'ton barbier';
  const link = ctx.meta && ctx.meta.offerLink ? ctx.meta.offerLink(w.id) : '';
  const leave = ctx.meta && ctx.meta.waitLink ? ctx.meta.waitLink(w.id) : '';
  const when = whenWords(w.day, offer.start);
  const k = w.id + '_' + w.day + '_' + offer.start + '_' + offer.staffId;
  const ids = [];
  if (w.email && M.email !== false) {
    const until = fmtTime(Math.round((offer.exp - instantOf(w.day, 0)) / 60000));
    const sameDay = offer.exp < instantOf(w.day, 1440) && offer.exp >= instantOf(w.day, 0);
    const keep = offer.open
      ? 'Elle est dans peu de temps : d’autres personnes de la liste sont prévenues en même temps, la première qui la prend l’a.'
      : 'Elle est gardée pour toi jusqu’à ' + (sameDay ? until : fmtTime(localMin(offer.exp, ctx))) + '. Passé ce délai, elle est proposée à la personne suivante.';
    const text = [
      'Bonjour ' + (w.first || '') + ',', '',
      'Bonne nouvelle : une place s’est libérée ' + dayLong(w.day) + ' à ' + fmtTime(offer.start) + ' avec ' + barber + ' (' + sv.name + ').', '',
      keep, '',
      ...(link ? ['Prendre la place : ' + link, ''] : []),
      ...(link ? ['Tu ne peux pas ? Ouvre le même lien et touche « Je ne peux pas » : la place passe au suivant et tu restes sur la liste.', ''] : []),
      ...(leave ? ['Ne plus être prévenu pour ce jour-là : ' + leave, ''] : []),
      'À tout de suite,', 'L’équipe ' + shop.name + (shop.phone ? ' · ' + shop.phone : '')
    ].join('\n');
    const rows = /** @type {[string, string][]} */ ([['Prestation', sv.name], ['Barbier', barber], ['Durée', fmtDur(sv.dur)], ['Prix', (sv.from ? 'dès ' : '') + fmtEur(sv.price)]]);
    const id = queueMessage(s, ctx, {
      key: 'mwl_' + k, channel: 'email', template: 'waitlist', to: w.email, cid: w.clientId, vars: {},
      subject: (offer.open ? 'Place libre ' : 'Une place pour toi ') + when.date.toLowerCase() + ' à ' + fmtTime(offer.start) + ' · ' + shop.name,
      text, card: { title: capital(dayLong(w.day)), time: fmtTime(offer.start), rows },
      ...(link ? { cta: { label: 'Prendre la place', url: link } } : {}), links: [link, leave]
    });
    if (id) ids.push(id);
  }
  if (w.phone && (!w.email || s.settings.booking.contact !== 'email')) {
    const vars = { prenom: w.first, ...when, barbier: barber, lien: link };
    const id = queueMessage(s, ctx, {
      key: 'wl_' + k, template: 'waitlist', to: w.phone, cid: w.clientId, vars,
      ...(offer.open ? { text: "L'Architecte : place libre " + when.date + ' à ' + when.heure + ' avec ' + barber + ', premier qui la prend : ' + link } : {})
    });
    if (id) ids.push(id);
  }
  return ids;
}
/** The local minute of an instant on its own day (the end of an offer that runs past midnight is not one). */
function localMin(ms, ctx) { return Math.round((ms - instantOf(ctx.local.day, 0)) / 60000) % 1440; }

/** The pass alone, as a command: run right after something freed time (http/app.js), not only at the next tick. */
export const offerWaitlist = {
  run(s, input, ctx) { return runOffers(s, ctx); }
};

/* ---------------- what the client's links show ---------------- */

/**
 * What « Prendre la place » opens (/?offre=…): the place, kept (mode 'hold', with the hold the booking takes) or open
 * (mode 'open': nobody kept it, the first to confirm has it), or why it is gone. The link was mailed to this address:
 * the first name and the contact come back to fill the form.
 * @returns {{ ok: boolean, view?: any, code?: string, message?: string }}
 */
export function offerView(s, w, ctx) {
  if (!w) return { ok: false, code: 'not_found', message: 'Cette proposition est introuvable.' };
  if (w.status === 'booked') return { ok: false, code: 'booked', message: 'C’est déjà réservé pour toi ce jour-là. À bientôt au salon.' };
  if (w.status === 'removed' || w.status === 'expired') return { ok: false, code: 'ended', message: 'Tu n’es plus sur la liste d’attente pour ce jour-là.' };
  const live = w.status === 'offered' && w.offer && w.offer.exp > ctx.now && (w.offer.open ? openStillFree(s, ctx, w) : s.holds.has(w.offer.holdId));
  if (!live) return { ok: false, code: 'expired', message: 'Cette place n’est plus disponible : quelqu’un l’a prise ou le délai est passé. Tu restes sur la liste d’attente, on t’écrit si une autre se libère.' };
  const st = s.staff.get(w.offer.staffId);
  return {
    ok: true,
    view: {
      mode: w.offer.open ? 'open' : 'hold', serviceId: w.serviceId, staffId: w.offer.staffId, staffName: st ? st.name : '', day: w.day, start: w.offer.start,
      holdId: w.offer.open ? null : w.offer.holdId, exp: w.offer.exp, first: w.first, phone: w.phone || '', email: w.email || ''
    }
  };
}

/** His entry, for « Voir ma demande » (/?attente=…). */
export function waitView(s, w) {
  const d = describe(s, w);
  return { status: w.status, day: w.day, window: windowOf(w.from, w.to) || 'custom', when: d.when, who: d.who, service: d.service, first: w.first, serviceId: w.serviceId, staffId: w.staffId };
}
