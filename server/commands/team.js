// @ts-check
// The team: profiles, roles, working hours, time off (and the handover of its clients), credentials and shop devices.
import { fail } from '../core/engine.js';
import { str, int, bool, opt, obj, arr, day, oneOf, id, week, either, parse } from '../lib/validate.js';
import { isEmail as isEmailLike } from '../lib/util.js';
import { getStaff, getAppt, checkIntervals, COLORS } from './common.js';
import { addDays, diffDays, dayParts, fmtTime, DAYS_FR } from '../../shared/dates.js';
import { isFree, eligibleStaff, staffIntervals, bookedMinutes, occupies } from '../domain/availability.js';
import { queueMessage, apptVars } from '../domain/messages.js';
import { clientMayChange } from '../domain/policy.js';
import { moveAppointment, cancelAppointment } from './agenda.js';
import { HOMES, HOME_DAYS, NOTIFY, BLUR, LINK_MS, LINK_SENT_MS, PHONE_MISSES, calTopOf, linkUsed, prefsOf } from '../projections/staffprefs.js';
import { capsOf } from '../domain/permissions.js';

const roles = /** @type {const} */ (['owner', 'manager', 'desk', 'barber']);
const staffShape = {
  name: str({ min: 2, max: 40 }), role: oneOf(roles), color: opt(str({ pattern: /^#[0-9A-Fa-f]{6}$/, max: 7 })), initials: opt(str({ min: 1, max: 3 })),
  bookable: opt(bool()), chair: opt(bool()), services: opt(either([oneOf(/** @type {const} */ (['all'])), arr(id(), { max: 80 })])),
  schedule: opt(week()), commission: opt(obj({ service: int({ min: 0, max: 10000 }), product: int({ min: 0, max: 10000 }) })),
  bio: opt(str({ max: 280 })), instagram: opt(str({ max: 120 })), order: opt(int({ min: 0, max: 99 })), email: opt(str({ max: 120, lower: true }))
};
const addSchema = obj(staffShape);
const patchSchema = obj(Object.fromEntries(Object.entries(staffShape).map(([k, v]) => [k, /** @type {any} */ (opt(v))])));

function initialsOf(name) {
  const w = name.replace(/^(le|la|les|l’|l')\s+/i, '').split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.slice(0, 2)).toUpperCase();
}
function checkSchedule(sc) { if (sc) for (const k of Object.keys(sc)) checkIntervals(sc[k], 'horaires'); }
function owners(s) { return [...s.staff.values()].filter((x) => x.active && x.role === 'owner'); }
const OPEN = new Set(['pending', 'booked', 'arrived']);

/** What a patch really changes in someone's pay or rank (a field sent with its current value is no change). */
function govChanges(st, patch) {
  const out = [];
  const com = st.commission || { service: 0, product: 0 };
  if (patch.commission && (patch.commission.service !== com.service || patch.commission.product !== com.product)) out.push({ field: 'commission', from: { service: com.service, product: com.product }, to: { service: patch.commission.service, product: patch.commission.product } });
  if (patch.role !== undefined && patch.role !== st.role) out.push({ field: 'role', from: st.role, to: patch.role });
  return out;
}
/**
 * Governance (TEAM-01): a change someone other than the owner makes to a colleague's commission, role or access, or a
 * colleague he adds (role, and the commission he chose), is told to the owner by a team.changed in the same command
 * (projections/governance.js). The owner's own changes and a person's own access are no news; nor is the system's (seed,
 * imports), which has no staff behind it.
 */
function told(ctx, st, c) {
  if (!ctx.staff || ctx.staff.role === 'owner' || ctx.staff.id === st.id) return;
  ctx.emit('team.changed', { staffId: st.id, field: c.field, from: c.from, to: c.to, by: ctx.staff.id });
}

export const addStaff = {
  run(s, input, ctx) {
    ctx.need('team');
    const x = parse(addSchema, input);
    if (x.role === 'owner' && ctx.staff?.role !== 'owner') fail(403, 'forbidden', 'Seul le gérant peut nommer un autre gérant.');
    if (x.email && !isEmailLike(x.email)) fail(400, 'invalid', 'E-mail invalide.');
    if (x.email && [...s.staff.values()].some((o) => o.email === x.email)) fail(409, 'exists', 'Cet e-mail est déjà utilisé par un membre de l’équipe.');
    checkSchedule(x.schedule);
    const sid = ctx.id('st');
    const { email, ...rest } = x;
    const staff = {
      color: COLORS[s.staff.size % COLORS.length], initials: initialsOf(x.name), bookable: x.role === 'barber', chair: x.role === 'barber' || x.role === 'owner',
      services: 'all', schedule: { ...s.settings.hours }, commission: { service: 4000, product: 1000 }, order: s.staff.size, ...rest
    };
    ctx.emit('staff.added', { id: sid, staff }, email ? { email } : undefined);
    // a newcomer's rank, and a rate other than the salon's default, are the owner's to know (from null: he is new)
    told(ctx, { id: sid }, { field: 'role', from: null, to: staff.role });
    if (x.commission) told(ctx, { id: sid }, { field: 'commission', from: null, to: { service: staff.commission.service, product: staff.commission.product } });
    return { id: sid };
  }
};

export const updateStaff = {
  run(s, input, ctx) {
    const st = getStaff(s, input.id);
    const self = ctx.staff && ctx.staff.id === st.id;
    const patch = parse(patchSchema, input.patch || {});
    const selfOnly = ['bio', 'instagram', 'color'];
    // a prestataire's access (commands/support.js) leaves who signs in, and as what, to the owner
    if (ctx.actor.via && (patch.email !== undefined || patch.role !== undefined)) fail(403, 'support', 'Un accès prestataire ne change ni l’e-mail de connexion ni le rôle de quelqu’un.');
    if (!ctx.can('team') && !(self && Object.keys(patch).every((k) => selfOnly.includes(k)))) fail(403, 'forbidden', 'Seul le gérant modifie l’équipe.');
    if ((patch.role === 'owner' || st.role === 'owner') && ctx.staff?.role !== 'owner' && patch.role !== undefined) fail(403, 'forbidden', 'Seul le gérant change ce rôle.');
    if (st.role === 'owner' && patch.role && patch.role !== 'owner' && owners(s).length <= 1) fail(409, 'last_owner', 'Il faut au moins un gérant.');
    // nobody raises his own pay or rank: a manager's commission is the owner's call, and a role is always set by another
    const changes = govChanges(st, patch);
    if (self && changes.some((c) => c.field === 'commission') && ctx.staff.role !== 'owner') fail(403, 'self_commission', 'Ta commission se règle avec le gérant.');
    if (self && changes.some((c) => c.field === 'role')) fail(403, 'self_role', 'Ton rôle se change par un autre gérant.');
    if (patch.email && !isEmailLike(patch.email)) fail(400, 'invalid', 'E-mail invalide.');
    checkSchedule(patch.schedule);
    const { email, ...rest } = patch;
    if (!Object.keys(rest).length && email === undefined) return { ok: true };
    ctx.emit('staff.updated', { id: st.id, patch: rest }, email !== undefined ? { email } : undefined);
    for (const c of changes) told(ctx, st, c);
    // a weekly day off, shorter days or a chair taken away never move a client by themselves: the appointments already
    // booked outside the new hours are counted, and Équipe sends them through « Reporter ses rendez-vous »
    if (rest.schedule === undefined && rest.chair === undefined) return { ok: true };
    const after = { ...s, staff: new Map(s.staff).set(st.id, { ...st, ...rest }) };
    return { ok: true, stranded: strandedAppts(after, st.id, { now: ctx.now, local: ctx.local }).length };
  }
};

const specialSchema = obj({ staffId: id(), from: day(), to: day(), startMin: int({ min: 0, max: 1440 }), endMin: int({ min: 0, max: 1440 }) });
/** How long special hours may last: beyond, it is a new week (Horaires de la semaine), not an exception. */
const SPECIAL_DAYS = 62;

/**
 * Special hours: « from the 28th to the 31st he leaves at 17:30 ». They hold for their dates only, then his week
 * comes back by itself; the last posted wins on a day two periods share.
 */
export const addSpecialHours = {
  run(s, input, ctx) {
    ctx.need('team');
    const x = parse(specialSchema, input);
    const st = getStaff(s, x.staffId);
    if (!st.active || !st.chair) fail(404, 'not_found', 'Barbier introuvable.');
    if (x.to < x.from) fail(400, 'invalid', 'La date de fin est avant la date de début.');
    if (x.to < ctx.local.day) fail(400, 'invalid', 'Ces dates sont déjà passées.');
    if (diffDays(x.from, x.to) >= SPECIAL_DAYS) fail(400, 'invalid', 'Des horaires spéciaux durent deux mois au plus. Au-delà, change ses horaires de la semaine.');
    checkIntervals([[x.startMin, x.endMin]]);
    const sid = ctx.id('sh');
    // what has passed leaves, and so does what the new period covers entirely
    const kept = (st.special || []).filter((o) => o.to >= ctx.local.day && !(o.from >= x.from && o.to <= x.to));
    const special = [...kept, { id: sid, from: x.from, to: x.to, startMin: x.startMin, endMin: x.endMin, at: ctx.now, by: ctx.staff ? ctx.staff.id : null }];
    const after = { ...s, staff: new Map(s.staff).set(st.id, { ...st, special }) };
    const hoursOnly = { ...after, timeoff: new Map() };
    let worked = 0;
    for (let d = x.from < ctx.local.day ? ctx.local.day : x.from; d <= x.to; d = addDays(d, 1)) if (staffIntervals(hoursOnly, st.id, d).length) worked++;
    if (!worked) fail(409, 'closed', 'Il ne travaille aucun de ces jours à ces heures (salon fermé, jour de repos ou heures hors ouverture).');
    ctx.emit('staff.updated', { id: st.id, patch: { special } });
    return { id: sid, days: worked, stranded: strandedAppts(after, st.id, { now: ctx.now, local: ctx.local }).length };
  }
};
/** Back to his usual week, before the end date. */
export const removeSpecialHours = {
  run(s, input, ctx) {
    ctx.need('team');
    const st = getStaff(s, input.staffId);
    const list = st.special || [];
    if (!list.some((o) => o.id === input.id)) fail(404, 'not_found', 'Ces horaires spéciaux n’existent plus.');
    const special = list.filter((o) => o.id !== input.id && o.to >= ctx.local.day);
    ctx.emit('staff.updated', { id: st.id, patch: { special } });
    const after = { ...s, staff: new Map(s.staff).set(st.id, { ...st, special }) };
    return { ok: true, stranded: strandedAppts(after, st.id, { now: ctx.now, local: ctx.local }).length };
  }
};

/** Is [start, end] inside one of these intervals? */
const within = (iv, start, end) => iv.some(([a, b]) => a <= start && end <= b);
/** The label of the absence archiveStaff posts for someone who leaves with clients still booked. */
export const DEPARTURE = 'Départ';

/**
 * The appointments still to come that fall outside the barber's working hours as they are now: his week (a new weekly
 * day off, a shorter day), the salon's hours and exceptional closures. Those inside an absence are not counted: they
 * have their own list (timeoffConflicts). Nothing for someone who left: archiveStaff posts his departure as an absence.
 * @param {any} s @param {string} staffId @param {{ now: number, local: { day: string, min: number } }} o
 */
export function strandedAppts(s, staffId, o) {
  const st = s.staff.get(staffId);
  if (!st || !st.active) return [];
  // his hours as if he took no time off: an absence is another matter, with its own plan
  const h = { ...s, timeoff: new Map() };
  const offs = [...s.timeoff.values()].filter((t) => t.staffId === staffId);
  const out = [];
  for (const [d, ids] of s.apptsByDay) {
    if (d < o.local.day) continue;
    let iv = null;
    for (const id of ids) {
      const a = s.appts.get(id);
      if (!a || a.staffId !== staffId || !OPEN.has(a.status) || !occupies(a, o.now, s)) continue;
      if (d === o.local.day && a.start + a.dur <= o.local.min) continue;
      if (offs.some((t) => d >= t.from && d <= t.to && (t.startMin == null || t.from !== t.to || (a.start < t.endMin && a.start + a.dur > t.startMin)))) continue;
      iv = iv || staffIntervals(h, staffId, d);
      if (!within(iv, a.start, a.start + a.dur)) out.push(a);
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
}

export const archiveStaff = {
  run(s, input, ctx) {
    ctx.need('team');
    const st = getStaff(s, input.id);
    if (ctx.staff && ctx.staff.id === st.id) fail(409, 'self', 'Tu ne peux pas désactiver ton propre compte.');
    if (st.role === 'owner' && owners(s).length <= 1) fail(409, 'last_owner', 'Il faut au moins un gérant.');
    // his photo leaves with him (the removal redacts every copy from the store), and so do his linked phones and his
    // calendar feed: a later staff.restored brings back neither an old phone nor an old webcal address (TEAM-02)
    if (!input.restore) {
      if (s.staffPhotos && s.staffPhotos.has(st.id)) ctx.emit('staff.photo', { id: st.id, v: 0 });
      for (const d of s.devices.values()) if (d.personal && d.staffId === st.id && !d.revoked) ctx.emit('device.revoked', { id: d.id });
      if (s.prefs && prefsOf(s, st).cal) ctx.emit('prefs.set', { staffId: st.id, prefs: { cal: 0 } });
    }
    if (input.restore) {
      // back in the team: the absence his departure posted goes with it (one he asked for himself stays)
      for (const t of s.timeoff.values()) if (t.staffId === st.id && t.departure) ctx.emit('timeoff.removed', { id: t.id });
      ctx.emit('staff.restored', { id: st.id });
      return { ok: true };
    }
    if (!st.active) return { ok: true };
    // he leaves with clients still booked: nobody is orphaned in silence. His departure is posted as an absence that
    // covers them, so they show wherever clients wait to be replaced (Accueil, the agenda's banner, Équipe) and go
    // through the same plan as any absence: another barber, another time, or a call.
    const o = { now: ctx.now, local: ctx.local };
    const left = [...s.appts.values()].filter((a) => a.staffId === st.id && OPEN.has(a.status) && occupies(a, ctx.now, s) && (a.day > o.local.day || (a.day === o.local.day && a.start + a.dur > o.local.min)));
    let absence = null;
    if (left.length) {
      const to = left.reduce((m, a) => (a.day > m ? a.day : m), o.local.day);
      const posted = [...s.timeoff.values()].find((t) => t.staffId === st.id && t.departure);
      if (posted && posted.to >= to) absence = posted.id;
      else {
        if (posted) ctx.emit('timeoff.removed', { id: posted.id });
        absence = ctx.id('to');
        ctx.emit('timeoff.added', { id: absence, staffId: st.id, from: o.local.day, to, reason: DEPARTURE, departure: true });
      }
    }
    ctx.emit('staff.archived', { id: st.id });
    return { ok: true, absence, conflicts: left.length };
  }
};

/** Password and PIN arrive already hashed (scrypt runs outside the decision, see server/auth). */
const hashPattern = /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/;
export const setCredentials = {
  run(s, input, ctx) {
    // a prestataire's access (commands/support.js) never sets a password or a code, the owner's least of all
    if (ctx.actor.via) fail(403, 'support', 'Un accès prestataire ne touche ni aux mots de passe ni aux codes.');
    const st = getStaff(s, input.id);
    const self = ctx.staff && ctx.staff.id === st.id;
    if (!self && !ctx.can('team')) fail(403, 'forbidden', 'Seul le gérant peut changer les accès de l’équipe.');
    if (!self && st.role === 'owner' && ctx.staff?.role !== 'owner') fail(403, 'forbidden', 'Seul le gérant change ses propres accès.');
    const pii = {};
    if (input.pwdHash !== undefined) { if (input.pwdHash !== '' && !hashPattern.test(input.pwdHash)) fail(400, 'invalid', 'Mot de passe invalide.'); pii.pwd = input.pwdHash || ''; }
    if (input.pinHash !== undefined) { if (input.pinHash !== '' && !hashPattern.test(input.pinHash)) fail(400, 'invalid', 'Code invalide.'); pii.pin = input.pinHash || ''; }
    if (!Object.keys(pii).length) return { ok: true };
    // a new password signs out every session of that person, except on a PIN-only change
    ctx.emit('staff.credentials', { id: st.id, revoke: input.pwdHash !== undefined && !self }, pii);
    // set: from null to 'pin'; removed (an empty hash): from 'pin' to null
    for (const [k, w] of /** @type {const} */ ([['pwd', 'password'], ['pin', 'pin']])) if (pii[k] !== undefined) told(ctx, st, pii[k] ? { field: 'access', from: null, to: w } : { field: 'access', from: w, to: null });
    return { ok: true };
  }
};

export const revokeSessions = {
  run(s, input, ctx) {
    const st = getStaff(s, input.id);
    if (!(ctx.staff && ctx.staff.id === st.id) && !ctx.can('team')) fail(403, 'forbidden', 'Action réservée au gérant.');
    ctx.emit('staff.revoked', { id: st.id });
    return { ok: true };
  }
};

/* ---------------- time off: posted, asked for and approved, and the clients it moves ---------------- */

// publicNote: what the site may say while the barber is away ('JKut revient le 12 novembre'), read by routes-public (WP-06)
const timeoffSchema = obj({
  staffId: id(), from: day(), to: day(), startMin: opt(int({ min: 0, max: 1440 })), endMin: opt(int({ min: 0, max: 1440 })),
  reason: opt(str({ max: 60 })), publicNote: opt(str({ max: 80 }))
});
const TIMEOFF_FIELDS = /** @type {const} */ (['id', 'staffId', 'from', 'to', 'startMin', 'endMin', 'reason', 'publicNote']);
/** The time off itself, without what the projection adds (at, by, status). */
const timeoffOf = (t) => Object.fromEntries(TIMEOFF_FIELDS.filter((k) => t[k] !== undefined && t[k] !== '').map((k) => [k, t[k]]));

/** A valid absence (dates in order, hours on one day only), from a post or a preview. */
export function parseTimeOff(input) {
  const t = parse(timeoffSchema, input);
  if (t.to < t.from) fail(400, 'invalid', 'La date de fin doit suivre la date de début.');
  if (diffDays(t.from, t.to) > 366) fail(400, 'invalid', 'Une absence tient sur un an au plus.');
  if ((t.startMin == null) !== (t.endMin == null)) fail(400, 'invalid', 'Heure de début et de fin attendues.');
  if (t.startMin != null && (t.from !== t.to || /** @type {number} */ (t.endMin) <= t.startMin)) fail(400, 'invalid', 'Une absence de quelques heures tient sur une seule journée.');
  return t;
}

export const addTimeOff = {
  run(s, input, ctx) {
    const t = parseTimeOff(input);
    if (!getStaff(s, t.staffId).active) fail(404, 'not_found', 'Membre de l’équipe introuvable.');
    const self = ctx.staff && ctx.staff.id === t.staffId;
    if (!ctx.can('team') && !self) fail(403, 'forbidden', 'Seul le gérant pose les absences de l’équipe.');
    const tid = ctx.id('to');
    const x = timeoffOf({ ...t, id: tid, reason: t.reason || 'Absence' });
    // a barber's own absence waits for the owner when the salon asks for it: his slots stay open until then
    if (!ctx.can('team') && s.settings.team.timeoffApproval !== false) {
      ctx.emit('timeoff.requested', x);
      return { id: tid, requested: true };
    }
    ctx.emit('timeoff.added', x);
    return { id: tid };
  }
};
/** The owner says yes: the request becomes the absence (same id), and its slots close now. */
export const approveTimeOff = {
  run(s, input, ctx) {
    ctx.need('team');
    // a second tap, or a retried request: already approved
    if (s.timeoff.has(input.id)) return { id: input.id, ok: true };
    const q = s.timeoffRequests.get(input.id);
    if (!q) fail(404, 'not_found', 'Demande introuvable.');
    if (q.status !== 'pending') fail(409, 'decided', 'Cette demande a déjà été refusée.');
    ctx.emit('timeoff.added', { ...timeoffOf(q), request: { by: q.by, at: q.at } });
    return { id: q.id, ok: true };
  }
};
export const refuseTimeOff = {
  run(s, input, ctx) {
    ctx.need('team');
    const q = s.timeoffRequests.get(input.id);
    if (!q) { if (s.timeoff.has(input.id)) fail(409, 'decided', 'Cette absence a déjà été validée.'); fail(404, 'not_found', 'Demande introuvable.'); }
    if (q.status === 'refused') return { ok: true };
    ctx.emit('timeoff.refused', { id: q.id, staffId: q.staffId });
    return { ok: true };
  }
};
export const removeTimeOff = {
  run(s, input, ctx) {
    const t = s.timeoff.get(input.id);
    // a request is withdrawn by the barber who made it (or put away once refused), or dropped by the owner
    const q = t ? null : s.timeoffRequests.get(input.id);
    if (!t && !q) fail(404, 'not_found', 'Absence introuvable.');
    const staffId = (t || q).staffId;
    if (!ctx.can('team') && !(ctx.staff && ctx.staff.id === staffId)) fail(403, 'forbidden', 'Action réservée au gérant.');
    // the absence of someone who left is what keeps his clients in sight: it stays until each one is replaced
    if (t && t.departure && !(s.staff.get(staffId) || {}).active) {
      const n = timeoffConflicts(s, t, { now: ctx.now, local: ctx.local }).length;
      if (n) fail(409, 'has_appts', (n > 1 ? n + ' rendez-vous sont' : 'Un rendez-vous est') + ' encore à son nom : replace-les d’abord.', { count: n });
    }
    // a withdrawn request leaves the state: its event says whose it was and what it said, for the feed
    if (t) ctx.emit('timeoff.removed', { id: input.id });
    else ctx.emit('timeoff.withdrawn', { id: q.id, staffId, from: q.from, to: q.to, ...(q.startMin != null ? { startMin: q.startMin, endMin: q.endMin } : {}), was: q.status });
    return { ok: true };
  }
};

/** The state as if this absence were posted: a preview asks before it exists. */
function withAbsence(s, t) {
  if (s.timeoff.has(t.id)) return s;
  return { ...s, timeoff: new Map(s.timeoff).set(t.id || '_preview', { ...t, id: t.id || '_preview' }) };
}
/** "jeudi 29": the day in the texts and the feed. */
export function dayWords(day) { const p = dayParts(day); return DAYS_FR[p.wd] + ' ' + p.d; }
/** "jeudi 29", "du jeudi 29 au samedi 31", "jeudi 29 de 10 h à 12 h". */
export function rangeWords(t) {
  if (t.from !== t.to) return 'du ' + dayWords(t.from) + ' au ' + dayWords(t.to);
  return dayWords(t.from) + (t.startMin != null ? ' de ' + fmtTime(t.startMin) + ' à ' + fmtTime(t.endMin) : '');
}

/**
 * The appointments an absence lands on: the barber's, still to come, inside the days (and hours) he is away.
 * @param {any} s @param {{ staffId: string, from: string, to: string, startMin?: number, endMin?: number }} t
 * @param {{ now: number, local: { day: string, min: number } }} o
 */
export function timeoffConflicts(s, t, o) {
  const out = [];
  for (let d = t.from < o.local.day ? o.local.day : t.from; d <= t.to; d = addDays(d, 1)) {
    for (const id of s.apptsByDay.get(d) || []) {
      const a = s.appts.get(id);
      if (!a || a.staffId !== t.staffId || !OPEN.has(a.status) || !occupies(a, o.now, s)) continue;
      if (d === o.local.day && a.start + a.dur <= o.local.min) continue;
      if (t.startMin != null && !(a.start < /** @type {number} */ (t.endMin) && a.start + a.dur > t.startMin)) continue;
      out.push(a);
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
}

/** How far the nearest free time may be from the booked one and still be the default (texted without asking the client):
 *  beyond it, the time is only offered, and the default is to ask (or call) the client. To confirm with the owner. */
export const NEAREST_MAX_MIN = 90;

/**
 * The handover plan: for each appointment the absence lands on, the same time with another barber who does the
 * service and is free (least loaded first), the nearest free time that day (anyone, the absent barber outside his
 * hours off included), or nothing: ask the client (call him when it is too late for him to change online).
 * Defaults never overlap each other, and no alternative overlaps another row's default (two alternatives picked by
 * hand may: the sheet and applyHandover check that). Pure: state in, plan out.
 * @param {any} s @param {any} t the absence (posted, or about to be) @param {{ now: number, local: { day: string, min: number }, nearestMax?: number }} o
 *   nearestMax: how far the nearest time may be and still be the default (commands/report.js takes any time of the day)
 * @returns {{ a: any, same: { staffId: string, day: string, start: number } | null, nearest: { staffId: string, day: string, start: number } | null, choice: 'same'|'nearest'|'ask', online: boolean }[]}
 */
export function handoverPlan(s, t, o) {
  const h = withAbsence(s, t);
  /** @type {{ apptId: string, staffId: string, day: string, start: number, end: number }[]} */
  const claimed = [];
  const load = (sid, day) => bookedMinutes(h, sid, day, o.now) + claimed.filter((c) => c.staffId === sid && c.day === day).reduce((n, c) => n + c.end - c.start, 0);
  // free for this appointment, its own proposal aside (an alternative is what it gets instead of its default)
  const free = (a, sid, m) => isFree(h, sid, a.day, m, a.dur, { now: o.now, ignoreAppt: a.id }) && !claimed.some((c) => c.apptId !== a.id && c.staffId === sid && c.day === a.day && c.start < m + a.dur && m < c.end);
  const poolOf = (a) => eligibleStaff(h, a.services.map((x) => x.id)).map((st) => ({ st, load: load(st.id, a.day) })).sort((x, y) => x.load - y.load || (x.st.order ?? 99) - (y.st.order ?? 99));
  const nearestFor = (a) => {
    let nearest = null, best = Infinity;
    const earliest = a.day === o.local.day ? o.local.min : 0;
    for (const p of poolOf(a)) {
      for (const [w0, w1] of staffIntervals(h, p.st.id, a.day)) {
        for (let m = Math.ceil(Math.max(w0, earliest) / 15) * 15; m + a.dur <= w1; m += 15) {
          const dist = Math.abs(m - a.start);
          // the same time is the first proposal; pool is least loaded first, so a tie keeps the lighter chair
          if (m === a.start || dist >= best || !free(a, p.st.id, m)) continue;
          best = dist; nearest = { staffId: p.st.id, day: a.day, start: m };
        }
      }
    }
    return nearest;
  };
  const near = (a, x) => !!x && Math.abs(x.start - a.start) <= (o.nearestMax ?? NEAREST_MAX_MIN);
  // first pass, in time order: each default takes its chair
  const rows = timeoffConflicts(h, t, o).map((a) => {
    const other = poolOf(a).find((p) => p.st.id !== t.staffId && free(a, p.st.id, a.start));
    const same = other ? { staffId: other.st.id, day: a.day, start: a.start } : null;
    const nearest = same ? null : nearestFor(a);
    /** @type {'same'|'nearest'|'ask'} */
    const choice = same ? 'same' : near(a, nearest) ? 'nearest' : 'ask';
    const pick = choice === 'same' ? same : choice === 'nearest' ? nearest : null;
    if (pick) claimed.push({ apptId: a.id, staffId: pick.staffId, day: pick.day, start: pick.start, end: pick.start + a.dur });
    return { a, same, nearest, choice, online: clientMayChange(h, a, o.now) };
  });
  // second pass: an alternative is sought against every default, so picking it never takes a later row's chair
  for (const r of rows) if (r.choice !== 'nearest') r.nearest = nearestFor(r.a);
  return rows;
}

/** Can this appointment's client be told? As for a cancellation by the salon: the client takes texts (an appointment
 *  booked without its SMS confirmation still hears that its barber is away). */
export function textable(s, a) {
  const c = a.clientId ? s.clients.get(a.clientId) : null;
  return !!(c && !c.erased && c.phone && c.sms !== false);
}
const rescheduleKey = (a) => 'rs_' + a.id + '_' + a.day + '_' + a.start;
/** Was this client already asked to pick a new time for that slot? */
export const askedToReschedule = (s, a) => s.messages.has('msg_' + rescheduleKey(a));

/** The reassign text, after moveAppointment gave the client to another barber: {avant} the time he had booked, when
 *  it changed (reassignAt says so, or he may turn up at his old time). */
export const sendHandover = {
  run(s, input, ctx) {
    ctx.need('agenda.edit');
    const a = getAppt(s, input.apptId);
    const absent = getStaff(s, input.absentId);
    if (!textable(s, a)) return { queued: false };
    const c = s.clients.get(a.clientId);
    const moved = input.was != null && input.was !== a.start;
    const vars = { ...apptVars(s, a, ctx.meta.linkFor), absent: absent.name, date: dayWords(a.day), ...(moved ? { avant: fmtTime(input.was) } : {}) };
    // keyed by where the client now sits: a retried plan finds it queued, a later change texts again
    return { queued: !!queueMessage(s, ctx, { key: 'ra_' + a.id + '_' + a.staffId + '_' + a.day + '_' + a.start, template: moved ? 'reassignAt' : 'reassign', to: c.phone, cid: c.id, apptId: a.id, vars }) };
  }
};
/** 'Ask the client': the appointment stays where it is, the client gets a link to choose another time. Not when it
 *  is too late for him to change online (the link would refuse him): the salon calls him, and nothing is sent. */
export const askReschedule = {
  run(s, input, ctx) {
    ctx.need('agenda.edit');
    const a = getAppt(s, input.apptId);
    if (!OPEN.has(a.status)) fail(409, 'closed', 'Ce rendez-vous est clos.');
    if (!textable(s, a) || !clientMayChange(s, a, ctx.now)) return { queued: false };
    const c = s.clients.get(a.clientId);
    const vars = { ...apptVars(s, a, ctx.meta.linkFor), date: dayWords(a.day) };
    if (!vars.prenom) vars.prenom = 'Bonjour';
    return { queued: !!queueMessage(s, ctx, { key: rescheduleKey(a), template: 'reschedule', to: c.phone, cid: c.id, apptId: a.id, vars }) };
  }
};

const planSchema = obj({
  moves: opt(arr(obj({ apptId: id(), staffId: id(), start: int({ min: 0, max: 1439 }) }), { max: 300 })),
  ask: opt(arr(id(), { max: 300 })), cancel: opt(arr(id(), { max: 300 }))
});
/** Who the owner reads in a refusal: the first name and the time, never the phone. */
export const firstOf = (s, a) => { const c = a.clientId ? s.clients.get(a.clientId) : null; return (c && !c.erased && c.first) || (a.name || '').split(' ')[0] || 'Client'; };
export const whoAt = (s, a) => firstOf(s, a) + ' (' + dayWords(a.day) + ' ' + fmtTime(a.start) + ')';

/** Two moves of the plan on the same chair at the same time (two alternatives picked by hand): said before anything runs. */
function planClash(s, moves) {
  const iv = [];
  for (const m of moves) {
    const a = s.appts.get(m.apptId);
    if (!a) continue;
    const y = { m, a, end: m.start + a.dur };
    const x = iv.find((p) => p.m.staffId === m.staffId && p.a.day === a.day && p.m.start < y.end && m.start < p.end);
    if (x) {
      const st = s.staff.get(m.staffId);
      const at = x.m.start === m.start ? ' deux fois à ' + fmtTime(m.start) + ',' : ' à ' + fmtTime(x.m.start) + ' et ' + fmtTime(m.start);
      fail(409, 'clash', 'Ton plan donne ' + (st ? st.name : 'ce barbier') + at + ' à ' + firstOf(s, x.a) + ' et ' + firstOf(s, a) + '. Change l’un des deux.', { apptId: a.id, other: x.a.id });
    }
    iv.push(y);
  }
}

/**
 * Apply the owner's handover plan for an absence: the moves, the texts and the cancellations in one atomic append
 * (engine.batch), each step seeing the ones before it, so two clients are never given the same chair. Any step
 * refused (a slot taken since the preview) and nothing is written. A retried request finds its moves done and its
 * texts queued: it writes nothing twice.
 * @param {any} engine @param {any} t the absence @param {any} input @param {{ actor: any, staff?: any, caps?: Set<string>, meta?: any }} base
 */
export async function applyHandover(engine, t, input, base) {
  const x = parse(planSchema, input || {});
  const moves = x.moves || [], ask = x.ask || [], cancel = x.cancel || [];
  const all = [...moves.map((m) => m.apptId), ...ask, ...cancel];
  if (new Set(all).size !== all.length) fail(400, 'invalid', 'Chaque rendez-vous ne peut avoir qu’une solution.');
  planClash(engine.state, moves);
  for (let attempt = 0; attempt < 4; attempt++) {
    // toCall: 'ask' with no text sent (no SMS possible, or too late to change online): the salon phones them
    const res = { moved: 0, asked: 0, toCall: 0, cancelled: 0, texted: 0, deposits: /** @type {any[]} */ ([]) };
    let v0 = 0;
    const n = await engine.batch((step) => {
      const s = engine.state;
      v0 = s.version;
      const absent = getStaff(s, t.staffId);
      const mine = (aid) => {
        const a = getAppt(s, aid);
        if (a.staffId !== t.staffId) fail(409, 'moved', whoAt(s, a) + ' n’est plus chez ' + absent.name + '.', { apptId: a.id });
        return a;
      };
      for (const m of moves) {
        const a0 = getAppt(s, m.apptId);
        if (a0.staffId === m.staffId && a0.start === m.start) { res.moved++; continue; } // done by the first try
        const a = mine(m.apptId);
        const chair = m.staffId === a.staffId, was = a.start; // a is the state's own: the move changes it
        try { step(moveAppointment, { id: a.id, day: a.day, start: m.start, staffId: m.staffId, notify: chair }, base); }
        catch (e) {
          const st = s.staff.get(m.staffId);
          if (e && e.code === 'taken') fail(409, 'taken', fmtTime(m.start) + ' chez ' + (st ? st.name : 'ce barbier') + ' n’est plus libre pour ' + whoAt(s, a) + '.', { apptId: a.id });
          throw e;
        }
        res.moved++;
        // the same barber at another time gets the usual confirmation (moveAppointment); another barber, the reassign text
        if (!chair) step(sendHandover, { apptId: a.id, absentId: t.staffId, was }, base);
      }
      for (const aid of ask) {
        const a = mine(aid);
        const r = step(askReschedule, { apptId: a.id }, base);
        // a retried plan finds the text already queued: still asked
        if ((r && r.queued) || askedToReschedule(s, a)) res.asked++; else res.toCall++;
      }
      for (const aid of cancel) {
        const a0 = getAppt(s, aid);
        if (a0.status === 'cancelled') {
          res.cancelled++;
          // cancelled by a first try whose refund failed or never came back: the route tries it again
          if (a0.staffId === t.staffId && a0.deposit && a0.deposit.paid && a0.deposit.paymentId) res.deposits.push(a0.deposit);
          continue;
        }
        const a = mine(aid);
        const r = step(cancelAppointment, { id: a.id, reason: absent.name + ' absent', notify: true }, base);
        res.cancelled++;
        if (r && r.deposit && r.deposit.paymentId) res.deposits.push(r.deposit);
      }
    });
    if (n === -1) continue;
    // what really left: the texts this batch queued (a number abroad is recorded as not sent)
    const ev = engine.journal.filter((e) => e.v > v0 && e.v <= v0 + n);
    const skipped = new Set(ev.filter((e) => e.type === 'message.updated' && e.data.patch && e.data.patch.status === 'skipped').map((e) => e.data.id));
    res.texted = ev.filter((e) => e.type === 'message.queued' && e.data.channel === 'sms' && !skipped.has(e.data.id)).length;
    return res;
  }
  fail(503, 'busy', 'Le salon reçoit beaucoup de demandes en même temps. Réessaie dans un instant.');
}

export const enrollDevice = {
  run(s, input, ctx) {
    const name = parse(str({ min: 1, max: 40 }), input.name || 'Poste du salon');
    if (!/^[a-f0-9]{64}$/.test(input.tokenHash)) fail(400, 'invalid', 'Jeton invalide.');
    const did = ctx.id('dv');
    // a barber's own phone (TEAM-02): no `devices` right, the link he was given vouches for it, once, for 10 minutes
    if (input.personal) {
      const l = s.phoneLinks && s.phoneLinks.get(String(input.link || ''));
      if (!l || l.staffId !== input.staffId) fail(404, 'bad_link', 'Ce lien n’est pas valide. Demande-en un nouveau.');
      if (linkUsed(s, l.id)) fail(409, 'used', 'Ce lien a déjà servi. Demande-en un nouveau.');
      if (ctx.now > l.exp) fail(410, 'expired', 'Ce lien a expiré.');
      if (s.settings.team.personalPhones === false) fail(403, 'phones_off', 'Le salon n’autorise pas les téléphones personnels.');
      const st = getStaff(s, l.staffId);
      if (!st.active) fail(404, 'bad_link', 'Ce lien n’est pas valide. Demande-en un nouveau.');
      // the browser's previous linked phone (scanned again, or handed to a colleague): its cookie is about to be
      // replaced, so it could never be used again; it leaves the lists instead of staying as a ghost
      const old = input.replaces ? s.devices.get(String(input.replaces)) : null;
      if (old && old.personal && !old.revoked) ctx.emit('device.revoked', { id: old.id });
      ctx.emit('device.enrolled', { id: did, name, tokenHash: input.tokenHash, staffId: st.id, personal: true, link: l.id });
      return { id: did, staffId: st.id };
    }
    if (!input.demo) ctx.need('devices');
    ctx.emit('device.enrolled', { id: did, name, tokenHash: input.tokenHash });
    return { id: did };
  }
};
export const revokeDevice = {
  run(s, input, ctx) {
    const d = s.devices.get(input.id);
    // a linked phone is also its owner's to remove (lost, replaced), and the team manager's
    const mine = !!d && !!d.personal && !!ctx.staff && (d.staffId === ctx.staff.id || ctx.can('team'));
    if (!mine) ctx.need('devices');
    if (!d || d.revoked) fail(404, 'not_found', 'Appareil introuvable.');
    ctx.emit('device.revoked', { id: d.id });
    return { ok: true };
  }
};

/* ---------------- TEAM-02: my phone, my prefs, my photo ---------------- */

/**
 * A link that enrolls the person's own phone: 10 minutes, single use, for himself or by `team`, when the salon allows
 * linked phones. The route signs the token; the nonce here is what makes it single use (enrollDevice).
 */
export const issuePhoneLink = {
  run(s, input, ctx) {
    if (ctx.actor.via) fail(403, 'support', 'Un accès prestataire ne lie pas de téléphone.');
    const st = getStaff(s, input.staffId);
    if (!(ctx.staff && ctx.staff.id === st.id)) {
      if (!ctx.can('team')) fail(403, 'forbidden', 'Seul le gérant lie le téléphone d’un collègue.');
      // a phone bound to someone who manages the team or the devices carries those rights out of the salon: only a
      // holder of `devices` links it (a manager never links the owner's phone, nor another manager's)
      const theirs = capsOf(st, s.settings);
      if ((theirs.has('team') || theirs.has('devices')) && !ctx.can('devices')) fail(403, 'forbidden', 'Seul le gérant lie le téléphone d’un responsable : chacun peut lier le sien depuis Mon compte.');
    }
    if (s.settings.team.personalPhones === false) fail(403, 'phones_off', 'Le salon n’autorise pas les téléphones personnels (Réglages › Équipe et accès).');
    if (!st.active) fail(404, 'not_found', 'Membre introuvable.');
    if (!st.hasPin) fail(409, 'no_pin', st.id === ctx.staff?.id ? 'Choisis d’abord ton code (Mon compte › Code PIN).' : st.name + ' n’a pas encore de code : définis-le d’abord.');
    const nonce = ctx.id('pl');
    const exp = ctx.now + (input.send === true ? LINK_SENT_MS : LINK_MS);
    ctx.emit('phone.linkIssued', { id: nonce, staffId: st.id, exp });
    return { id: nonce, staffId: st.id, exp };
  },
  replay(events) {
    const e = events.find((x) => x.type === 'phone.linkIssued');
    return e ? { id: e.data.id, staffId: e.data.staffId, exp: e.data.exp } : {};
  }
};

/** Unknown keys are dropped (an older or newer screen); a list longer than 20 is refused. cal is set by the calendar route:
 *  'next' takes a generation above any given before, chosen here so a retry or a concurrent write never guesses it. */
const prefsSchema = obj({
  home: opt(oneOf(HOMES)), notify: opt(oneOf(NOTIFY)), buzz: opt(bool()), blur: opt(oneOf(BLUR)), calName: opt(bool()),
  cards: opt(arr(str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), { max: 20 })), hidden: opt(arr(str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), { max: 20 })),
  cal: opt(either([int({ min: 0 }), oneOf(['next'])])),
  // GUIDE-01a: his guided tour, written whole (the version offered, the step id he stopped on, finished or not)
  tour: opt(obj({ v: int({ min: 0, max: 1000 }), at: str({ max: 80, pattern: /^[A-Za-z0-9_.:-]*$/ }), done: bool() })),
  pings: opt(obj({ arrival: bool(), planning: bool(), brief: bool() })),
  // WP3 · the Accueil: the order he pinned and the cards he masked (same rules as cards/hidden), whose day it shows,
  // his three phone tabs after « Accueil », his saved lists (8 at most: a page, a name, the query string it reopens)
  homeCards: opt(arr(str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), { max: 20 })), homeHidden: opt(arr(str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), { max: 20 })),
  homeDay: opt(oneOf(HOME_DAYS)),
  // the Accueil's own blocks (Prochain, Fauteuils, Aujourd’hui), shown or not: they follow the person to another phone
  homeBlocks: opt(obj({ prochain: bool(), fauteuils: bool(), jour: bool() })),
  tabs: opt(arr(str({ min: 1, max: 40, pattern: /^[a-z0-9-]+$/ }), { max: 3 })),
  views: opt(arr(obj({ page: str({ min: 1, max: 40, pattern: /^[a-z0-9-]+$/ }), name: str({ min: 1, max: 30 }), query: str({ max: 200 }) }), { max: 8 }))
});
/** One's own Comptoir, nobody else's: home page, toasts, card order, amounts on the salon post, calendar feed, guided tour. */
export const setPrefs = {
  run(s, input, ctx) {
    const st = getStaff(s, input.staffId);
    if (!ctx.staff || ctx.staff.id !== st.id) fail(403, 'forbidden', 'Chacun règle son propre Comptoir.');
    const x = parse(prefsSchema, input.prefs || {});
    const cur = prefsOf(s, st);
    if (x.cal === 'next') x.cal = calTopOf(s, st.id) + 1;
    // a calendar link that was cut never comes back: off (0), the current one, or a generation never given before
    if (x.cal !== undefined && x.cal !== 0 && x.cal !== cur.cal && x.cal <= calTopOf(s, st.id)) fail(409, 'stale', 'Ce lien d’agenda a été remplacé.');
    const changed = Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== undefined && JSON.stringify(v) !== JSON.stringify(/** @type {any} */ (cur)[k])));
    if (Object.keys(changed).length) ctx.emit('prefs.set', { staffId: st.id, prefs: changed });
    return { prefs: { ...cur, ...changed } };
  },
  // a retried request: what was written (the calendar route builds its address from the stored generation)
  replay(events) {
    const e = events.find((x) => x.type === 'prefs.set');
    return { prefs: e ? e.data.prefs : {} };
  }
};

/**
 * A wrong code on a linked phone (TEAM-02). Counted in the journal, so a cold start or another instance never resets
 * it: PHONE_MISSES in a row and the phone is removed (it must be linked again with a fresh QR), the owner and the
 * person told in the feed. The in-memory limits of the PIN route slow the guessing; this ends it.
 */
export const missPhonePin = {
  run(s, input, ctx) {
    const d = s.devices.get(String(input.id || ''));
    if (!d || !d.personal || d.revoked) return { locked: false };
    const n = (s.phoneMisses.get(d.id) || 0) + 1;
    ctx.emit('phone.pinMissed', { id: d.id });
    if (n < PHONE_MISSES) return { locked: false, left: PHONE_MISSES - n };
    ctx.emit('phone.locked', { id: d.id, staffId: d.staffId, name: d.name });
    ctx.emit('device.revoked', { id: d.id });
    return { locked: true };
  }
};
/** The right code: the count starts again (written only when there was one). */
export const clearPhonePin = {
  run(s, input, ctx) {
    if (s.phoneMisses.get(String(input.id || ''))) ctx.emit('phone.pinCleared', { id: input.id });
    return { ok: true };
  }
};

/** at most 24 KB of image once decoded: the browser sends a 192 px JPEG, a few KB */
export const PHOTO_MAX = 24 * 1024;
const PHOTO_RE = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
/** Is it really what it says? JPEG starts FF D8 FF; WebP is a RIFF file of type WEBP. */
function photoKind(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return '';
}
/**
 * His own photo, or a colleague's by `team`. Empty data removes it. The bytes go in pii, never in the chain.
 * « Photo visible sur le site » (photoSite on the staff record) belongs to the photo: a new one set by the owner, or by
 * someone who manages the team for a colleague (the preset included), is shown on the site; one a barber sets himself is
 * not until he says so (setPhotoSite). `site: true` in the chain only when it is shown, so an old journal reads « no ».
 */
export const setPhoto = {
  run(s, input, ctx) {
    const st = getStaff(s, input.staffId);
    if (!(ctx.staff && ctx.staff.id === st.id) && !ctx.can('team')) fail(403, 'forbidden', 'Seul le gérant change la photo d’un collègue.');
    if (!st.active) fail(404, 'not_found', 'Membre introuvable.');
    const data = typeof input.data === 'string' ? input.data.trim() : '';
    const cur = s.staffPhotos.get(st.id);
    if (!data) {
      if (cur) ctx.emit('staff.photo', { id: st.id, v: 0 });
      return { photo: null };
    }
    const m = PHOTO_RE.exec(data);
    if (!m) fail(400, 'invalid', 'Photo JPEG ou WebP attendue.');
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length > PHOTO_MAX) fail(400, 'too_large', 'Photo trop lourde (24 Ko au plus).');
    if (photoKind(bytes) !== m[1]) fail(400, 'invalid', 'Ce fichier n’est pas une photo JPEG ou WebP.');
    // a retried upload of the same picture changes nothing
    if (cur && cur.data === data) return { photo: cur.v };
    const v = Math.max(ctx.now, (cur ? cur.v : 0) + 1);
    const site = !(ctx.staff && ctx.staff.id === st.id && ctx.staff.role !== 'owner');
    ctx.emit('staff.photo', { id: st.id, v, ...(site ? { site: true } : {}) }, { photo: data });
    return { photo: v, photoSite: site };
  }
};

/**
 * « Photo visible sur le site »: his own, or a colleague's by `team` (Équipe). Only with a photo: a newer photo carries
 * its own answer (setPhoto). The site reads it from /api/public/salon, and the photo's public route refuses it when off.
 */
export const setPhotoSite = {
  run(s, input, ctx) {
    const st = getStaff(s, input.staffId);
    if (!(ctx.staff && ctx.staff.id === st.id) && !ctx.can('team')) fail(403, 'forbidden', 'Seul le gérant règle la photo d’un collègue sur le site.');
    if (!st.active) fail(404, 'not_found', 'Membre introuvable.');
    if (!s.staffPhotos.has(st.id)) fail(409, 'no_photo', 'Pas de photo à montrer : ajoute-la d’abord.');
    const on = input.on === true;
    if (!!st.photoSite !== on) ctx.emit('staff.updated', { id: st.id, patch: { photoSite: on } });
    return { photoSite: on };
  }
};
