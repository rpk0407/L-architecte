// @ts-check
// The team's side of the notifications: whose phones are live, and what rings them beside the bookings of « Me
// prévenir » (domain/push-due.js): « ton client est là », someone waiting without a booking, absences to decide and
// answers, hours changed by someone else, and the morning's summary of the day. Each person chooses (prefs.pings).
import { dayShort, fmtTime, instantOf } from '../../shared/dates.js';
import { prefsOf, PINGS } from '../projections/staffprefs.js';
import { capsOf } from './permissions.js';
import { staffIntervals } from './availability.js';
import { rangeWords } from '../commands/team.js';
import { cap, clientName, staffName, what } from './push-words.js';

const HOUR = 3600000;
const NEWS = 12 * HOUR;
/** someone at the salon is news for this long, then he has been seen */
const ARRIVED = 20 * 60000;
/** the summary leaves this long before the first client, never before 7 h 30 */
const BRIEF_LEAD = 60;
const BRIEF_FROM = 7 * 60 + 30;
const HERE = new Set(['booked', 'arrived', 'in_chair']);

/**
 * A team member's phone rings only while the access it was turned on with still holds: not after he is archived or
 * signed out of everywhere (password, code), nor once that phone or post is unlinked. Turning them on again renews it.
 */
export function staffSubLive(s, sub) {
  const st = s.staff.get(sub.staffId);
  if (!st || !st.active || (st.revokedAt && sub.at <= st.revokedAt)) return false;
  return !(sub.deviceId && s.devices.get(sub.deviceId)?.revoked);
}

/** Every live phone of the team, with what its owner wants to hear. */
export function teamPhones(s) {
  return [...s.pushSubs.values()].filter((x) => x.kind === 'staff' && staffSubLive(s, x)).map((sub) => {
    const st = s.staff.get(sub.staffId), prefs = prefsOf(s, st);
    return { sub, st, notify: prefs.notify, pings: { ...PINGS, ...prefs.pings } };
  });
}

/** Who is ready: linked phones and phones that ring, per member (never an address). */
export function teamReady(s) {
  const live = teamPhones(s);
  return [...s.staff.values()].filter((st) => st.active).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((st) => ({
    id: st.id, name: st.name, initials: st.initials, color: st.color, photo: st.photoV || null,
    phones: [...s.devices.values()].filter((d) => d.personal && d.staffId === st.id && !d.revoked).length,
    alerts: live.filter((m) => m.sub.staffId === st.id).length
  }));
}

/** What one appointment says to the team beyond its booking: its client has arrived. */
export function teamAppts(s, a, team, { local, add, fresh }) {
  if (a.status !== 'arrived' || a.day !== local.day) return;
  for (const m of team) {
    if (!m.pings.arrival || a.staffId !== m.sub.staffId || a.arrivedBy === m.sub.staffId || !fresh(m.sub, a.statusAt?.arrived, ARRIVED)) continue;
    add(m.sub, 'st-in:' + a.id, { title: clientName(s, a) + ' est arrivé', body: what(a) + ' · prévu à ' + fmtTime(a.start) + '.', url: '/comptoir/espace', tag: 'eq-' + a.id, ttl: ARRIVED / 1000, urgency: 'high' });
  }
}

/** Everything else: the walk-in, absences, hours, the morning. */
export function teamDue(s, team, { now, local, add, fresh }) {
  if (!team.length) return;
  const name = (id) => staffName(s, id);

  for (const q of s.queue.values()) {
    if (q.status !== 'waiting') continue;
    for (const m of team) {
      // « premier disponible » rings the chairs that are working right now
      const his = q.staffId === 'any' ? staffIntervals(s, m.sub.staffId, local.day).some(([a, b]) => local.min >= a && local.min < b) : q.staffId === m.sub.staffId;
      if (!m.pings.arrival || !his || q.by === m.sub.staffId || !fresh(m.sub, q.at, ARRIVED)) continue;
      const sv = s.services.get(q.serviceId);
      add(m.sub, 'st-wq:' + q.id, { title: q.staffId === 'any' ? 'Un passage attend' : 'Un passage t’attend', body: clientName(s, { clientId: q.clientId, name: q.name }) + (sv ? ' · ' + sv.name : ''), url: '/comptoir/espace', tag: 'wq-' + q.id, ttl: ARRIVED / 1000, urgency: 'high' });
    }
  }

  const planning = team.filter((m) => m.pings.planning);
  if (planning.length) {
    const decides = (m) => capsOf(m.st, s.settings).has('team');
    const note = (m, key, title, body, url) => add(m.sub, key, { title, body, url, tag: key, ttl: NEWS / 1000 });
    const mine = '/comptoir/reglages/compte?absences=1';
    for (const q of s.timeoffRequests.values()) {
      if (q.to < local.day) continue;
      for (const m of planning) {
        const own = m.sub.staffId === q.staffId;
        if (q.status === 'pending' && !own && m.sub.staffId !== q.by && decides(m) && fresh(m.sub, q.at, NEWS)) note(m, 'st-abq:' + q.id, name(q.staffId) + ' demande une absence', cap(rangeWords(q)) + '. Touche pour répondre.', '/comptoir/equipe');
        if (q.status === 'refused' && own && q.decidedBy !== q.staffId && fresh(m.sub, q.decidedAt, NEWS)) note(m, 'st-abx:' + q.id, 'Absence refusée', cap(rangeWords(q)) + '.', mine);
      }
    }
    for (const t of s.timeoff.values()) {
      // a team member's own act only: an import or a departure rings nobody
      if (t.departure || t.to < local.day || !s.staff.has(t.by)) continue;
      for (const m of planning) {
        if (!fresh(m.sub, t.at, NEWS) || t.by === m.sub.staffId) continue;
        if (m.sub.staffId === t.staffId) note(m, 'st-abok:' + t.id, t.request ? 'Absence acceptée' : 'Une absence est posée pour toi', cap(rangeWords(t)) + '.', mine);
        // taken without asking (the salon does not require it): those who run the team still know
        else if (!t.request && t.by === t.staffId && decides(m)) note(m, 'st-abn:' + t.id, name(t.staffId) + ' sera absent', cap(rangeWords(t)) + '.', '/comptoir/equipe');
      }
    }
    // taken back by someone else: he must not turn up, or stay away, on the old word
    for (const g of s.takenBack.values()) {
      if (g.to < local.day) continue;
      for (const m of planning) {
        if (m.sub.staffId !== g.staffId || g.by === m.sub.staffId || !fresh(m.sub, g.at, NEWS)) continue;
        if (g.what === 'absence') note(m, 'st-off:' + g.id, 'Absence annulée', cap(rangeWords(g)) + ' : tu es de nouveau attendu au salon.', mine);
        else note(m, 'st-usual:' + g.id, 'Tes horaires habituels reviennent', cap(rangeWords(g)) + '.', '/comptoir/espace?vue=planning');
      }
    }
    for (const m of planning) {
      for (const o of m.st.special || []) {
        if (o.to < local.day || o.by === m.sub.staffId || !fresh(m.sub, o.at, NEWS)) continue;
        note(m, 'st-sh:' + o.id, 'Tes horaires changent', cap(rangeWords(o)) + ' : ' + fmtTime(o.startMin) + ' – ' + fmtTime(o.endMin) + '.', '/comptoir/espace?vue=planning');
      }
    }
  }

  // the morning's summary keeps its own hour: the quiet hours of Réglages › Messages are for texts to clients
  const early = team.filter((m) => m.pings.brief);
  if (!early.length) return;
  const day = [...(s.apptsByDay.get(local.day) || [])].map((id) => s.appts.get(id)).filter((a) => a && !a.demo && HERE.has(a.status)).sort((a, b) => a.start - b.start);
  for (const m of early) {
    // his own chair's day; someone without a chair runs the salon's
    const list = m.st.chair ? day.filter((a) => a.staffId === m.sub.staffId) : day;
    if (!list.length) continue;
    const first = list[0], last = list[list.length - 1];
    const at = Math.max(first.start - BRIEF_LEAD, BRIEF_FROM);
    // turned on after the hour: tomorrow's is the first
    if (local.min < at || local.min >= first.start || m.sub.at > instantOf(local.day, at)) continue;
    add(m.sub, 'st-day:' + local.day, {
      title: (m.st.chair ? 'Ta journée : ' : 'Aujourd’hui : ') + list.length + ' rendez-vous',
      body: 'Premier à ' + fmtTime(first.start) + ' (' + clientName(s, first) + ')' + (list.length > 1 ? ', dernier à ' + fmtTime(last.start) : '') + '.',
      url: m.st.chair ? '/comptoir/espace' : '/comptoir/accueil', tag: 'jour', ttl: (first.start - local.min) * 60
    });
  }
}
