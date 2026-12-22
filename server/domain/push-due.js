// @ts-check
// What should buzz a phone right now, read from the state alone: the same answer whoever asks (the request that just
// booked, or the tick five minutes later), and each notification has one key, so it leaves once (projections/push.js).
// Nothing older than the subscription itself, and nothing stale: news of a change for 12 h, of a booking to the team for 6 h.
import { addDays, instantOf, dayShort, dayLong, fmtTime } from '../../shared/dates.js';
import { afterQuiet, fileOf } from './messages.js';
import { contactCidOf } from './notify.js';
import { prefsOf } from '../projections/staffprefs.js';

const HOUR = 3600000;
const NEWS = 12 * HOUR;
const FRESH = 6 * HOUR;
/** The reminder of the day itself leaves this many minutes before at most… */
const SOON = 120;
/** …and never for a booking taken in the last 45 minutes: he knows. */
const JUST_BOOKED = 45 * 60000;
const ACTIVE = new Set(['booked', 'arrived']);

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const what = (a) => (a.services || []).map((x) => x.name).join(' + ');
const staffName = (s, id) => { const st = s.staff.get(id); return st ? st.name : ''; };
const when = (a) => dayShort(a.day) + ', ' + fmtTime(a.start);
const startsAt = (a) => instantOf(a.day, a.start);

/** « Julien M. »: enough to know who, nothing more on a locked screen. */
function clientName(s, a) {
  const c = a.clientId ? s.clients.get(a.clientId) : null;
  const [first, ...rest] = String(a.name || (c && !c.erased ? [c.first, c.last].filter(Boolean).join(' ') : '') || 'Client').trim().split(/\s+/);
  return first + (rest.length ? ' ' + rest[rest.length - 1].charAt(0).toUpperCase() + '.' : '');
}

/**
 * @typedef {{ key: string, subId: string, title: string, body: string, url: string, tag: string, ttl: number, urgency?: 'high' }} Due
 */

/** The subscriptions erased with these client files: theirs, and any that follows one of their appointments by its link. */
export function pushIdsOf(s, ids) {
  const set = new Set(ids);
  return [...(s.pushSubs?.values() || [])].filter((x) => set.has(x.cid) || x.apptIds.some((a) => set.has(s.appts.get(a)?.clientId))).map((x) => x.id);
}

/**
 * A team member's phone rings only while the access it was turned on with still holds: not after he is archived or
 * signed out of everywhere (password, code), nor once that phone or post is unlinked. Turning them on again renews it.
 */
export function staffSubLive(s, sub) {
  const st = s.staff.get(sub.staffId);
  if (!st || !st.active || (st.revokedAt && sub.at <= st.revokedAt)) return false;
  return !(sub.deviceId && s.devices.get(sub.deviceId)?.revoked);
}

/**
 * @param {any} s @param {number} now @param {{ day: string, min: number }} local
 * @param {{ linkFor?: (a: any) => string, offerLink?: (wid: string) => string }} meta
 * @returns {Due[]}
 */
export function duePushes(s, now, local, meta = {}) {
  /** @type {Due[]} */
  const out = [];
  if (!s.pushSubs || !s.pushSubs.size) return out;
  const M = s.settings.messages;
  const quiet = afterQuiet(M.quiet, now) > now;
  const clients = [], team = [];
  for (const sub of s.pushSubs.values()) {
    if (sub.kind === 'staff') {
      const notify = staffSubLive(s, sub) ? prefsOf(s, s.staff.get(sub.staffId)).notify : 'none';
      if (notify !== 'none') team.push({ sub, notify });
    } else clients.push({ sub, appts: new Set(sub.apptIds), file: sub.cid ? fileOf(s, sub.cid) : null });
  }
  const keys = new Set();
  const add = (sub, key, n) => {
    const k = sub.id + ':' + key;
    if (!s.pushSent.has(k) && !keys.has(k)) { keys.add(k); out.push({ key: k, subId: sub.id, ...n }); }
  };
  // a formule's dates are booked (or freed) in one go: one notification for the lot, on the first of them
  const serieOf = (a) => (a.ext && a.ext.formule ? s.formules.get(a.ext.formule) || null : null);
  const others = (f) => { const n = f.apptIds.length - 1; return n > 0 ? ' · et ' + n + (n > 1 ? ' autres dates' : ' autre date') : ''; };
  const fresh = (sub, at, window) => !!at && at >= sub.at && now - at < window;

  for (const a of s.appts.values()) {
    // history, the old site's imports and the demo's made-up bookings never ring anyone
    if (a.legacy || a.demo || a.day < local.day) continue;
    const start = startsAt(a);
    const cancelled = a.status === 'cancelled';
    const serie = serieOf(a);
    const lot = serie && a.createdAt === serie.createdAt ? serie : null;
    const made = lot ? 'f:' + lot.id : a.id;
    const freed = serie && a.cancel ? 'f:' + serie.id + ':' + a.cancel.at : a.id;
    for (const c of clients) {
      const mine = c.appts.has(a.id) || (!!c.file && !!a.clientId && (fileOf(s, contactCidOf(a, s)) === c.file || fileOf(s, a.clientId) === c.file));
      if (!mine) continue;
      const url = meta.linkFor ? meta.linkFor(a) : '/app';
      const tag = 'rdv-' + a.id;
      const left = Math.max(60, Math.round((start - now) / 1000));
      if (cancelled) {
        if (a.cancel && a.cancel.by === 'salon' && fresh(c.sub, a.cancel.at, NEWS) && start > now) add(c.sub, 'cx:' + freed, { title: 'Ton rendez-vous est annulé', body: cap(dayLong(a.day)) + ' à ' + fmtTime(a.start) + '. Touche pour en prendre un autre.', url: '/?reserver', tag, ttl: left, urgency: 'high' });
        continue;
      }
      if (!ACTIVE.has(a.status) || start <= now) continue;
      const withWho = staffName(s, a.staffId) ? ' avec ' + staffName(s, a.staffId) : '';
      if (a.movedBy !== 'client' && fresh(c.sub, a.movedAt, NEWS)) add(c.sub, 'mv:' + a.id + ':' + a.moves, { title: 'Ton rendez-vous a bougé', body: 'Nouveau créneau : ' + dayLong(a.day) + ' à ' + fmtTime(a.start) + withWho + '.', url, tag, ttl: left, urgency: 'high' });
      else if (!a.moves && a.source !== 'site' && fresh(c.sub, a.createdAt, FRESH)) add(c.sub, 'new:' + made, { title: 'C’est réservé', body: cap(dayLong(a.day)) + ' à ' + fmtTime(a.start) + withWho + (lot ? others(lot) : '') + '.', url, tag, ttl: left });
      // the evening before, at the hour of Réglages › Messages; not for a booking taken after that hour
      if (M.reminder !== false && a.status === 'booked' && a.day === addDays(local.day, 1) && local.min >= M.reminderHour * 60 && !quiet && a.createdAt <= instantOf(local.day, M.reminderHour * 60)) {
        add(c.sub, 'eve:' + a.id + ':' + a.day, { title: 'Demain à ' + fmtTime(a.start), body: what(a) + withWho + '. Un empêchement ? Touche pour déplacer.', url, tag, ttl: left });
      }
      const lead = a.day === local.day ? a.start - local.min : -1;
      if ((M.reminder !== false || M.reminder2h) && a.status === 'booked' && lead > 0 && lead <= SOON && !quiet && now - a.createdAt >= JUST_BOOKED) {
        add(c.sub, 'soon:' + a.id + ':' + a.day + ':' + a.start, { title: 'À tout à l’heure, ' + fmtTime(a.start), body: what(a) + withWho + '.', url, tag, ttl: left, urgency: 'high' });
      }
    }

    for (const { sub, notify } of team) {
      const own = a.staffId === sub.staffId;
      const left = 12 * 3600;
      const tag = 'eq-' + a.id;
      // the agenda on that day, with the appointment's card open
      const url = '/comptoir/agenda?day=' + a.day + '&rdv=' + encodeURIComponent(a.id);
      const who = clientName(s, a) + (own ? '' : ' · ' + staffName(s, a.staffId));
      const today = a.day === local.day;
      // a client who changed chair: the barber who loses him hears it too
      const lost = !own && a.movedFrom && a.movedFrom.staffId === sub.staffId;
      if (notify === 'mine' && !own && !lost) continue;
      if (cancelled) {
        const by = a.cancel && a.cancel.by;
        // by the client: always news; by a colleague: only when it changes today
        if ((by === 'client' || (by === 'salon' && today && a.cancel.actor !== sub.staffId)) && fresh(sub, a.cancel.at, FRESH)) add(sub, 'st-cx:' + freed, { title: 'Annulé : ' + when(a), body: who + ' · le créneau est libre.', url, tag, ttl: left });
        continue;
      }
      if (!ACTIVE.has(a.status)) continue;
      if (fresh(sub, a.movedAt, FRESH)) {
        if (a.movedBy === 'client' || (a.movedById !== sub.staffId && (today || (a.movedFrom && a.movedFrom.day === local.day)))) add(sub, 'st-mv:' + a.id + ':' + a.moves, { title: 'Déplacé : ' + when(a), body: who + (a.movedFrom ? ' (était ' + dayShort(a.movedFrom.day) + ', ' + fmtTime(a.movedFrom.start) + ')' : ''), url, tag, ttl: left });
      } else if (!a.moves && fresh(sub, a.createdAt, FRESH)) {
        const online = a.source === 'site';
        // « payer d'abord » bookings are news once paid (status booked), which this already waits for
        if (online || (today && own && a.createdBy !== sub.staffId)) add(sub, 'st-new:' + made, { title: (online ? 'Réservé en ligne : ' : 'Ajouté pour toi : ') + when(a), body: who + ' · ' + what(a) + (lot ? others(lot) : ''), url, tag, ttl: left, ...(today ? { urgency: /** @type {const} */ ('high') } : {}) });
      }
    }
  }

  // a freed place offered from the waiting list: the mail leaves too, the phone is just faster
  for (const w of s.waitlist.values()) {
    if (w.status !== 'offered' || !w.offer || w.offer.exp <= now || w.day < local.day) continue;
    for (const c of clients) {
      const f = c.file;
      const mine = c.sub.waitIds.includes(w.id) || (!!f && ((!!w.phone && f.phone === w.phone) || (!!w.email && !!f.email && f.email.toLowerCase() === String(w.email).toLowerCase())));
      if (!mine) continue;
      add(c.sub, 'of:' + w.id + ':' + w.day + ':' + w.offer.start + ':' + w.offer.staffId, {
        title: 'Une place s’est libérée', body: cap(dayLong(w.day)) + ' à ' + fmtTime(w.offer.start) + (staffName(s, w.offer.staffId) ? ' avec ' + staffName(s, w.offer.staffId) : '') + '. Touche pour la prendre.',
        url: meta.offerLink ? meta.offerLink(w.id) : '/app', tag: 'att-' + w.id, ttl: Math.max(60, Math.round((w.offer.exp - now) / 1000)), urgency: 'high'
      });
    }
  }
  return out;
}
