// @ts-check
// "À traiter": what the Comptoir puts in front of the team, most urgent first. Nothing here is stored: it is read from
// the state each time, so a task disappears the moment its cause does.
import { hm, plural, chickens } from '../lib/util.js';
import { addDays, dayLabel, dayWord, holidays, tsOf } from '../lib/time.js';
import { dayHours, openingOf, rangeAt, isOpenDay } from './hours.js';
import { stock, batchesOf, timeline } from './broche.js';
import { can } from './permissions.js';

const HOUR = 3600000;

/** @returns {{ key: string, level: 'alert'|'todo'|'info', title: string, detail: string, go: string, ids?: string[], act?: any }[]} */
export function tasks(s, now, clock, caps) {
  const out = [], cfg = s.settings, today = clock.day;
  const add = (level, key, title, detail, go, extra = {}) => { if (s.dismissed.get(key) !== today) out.push({ key, level, title, detail, go, ...extra }); };
  const orders = (s.byDay.get(today) || []).map((id) => s.orders.get(id)).filter(Boolean);
  const names = (list) => list.slice(0, 4).map((o) => (o.name || 'Sans nom') + ' ' + hm(o.slot)).join(', ') + (list.length > 4 ? '…' : '');

  // orders waiting for a yes, on any day
  const pending = [...s.orders.values()].filter((o) => o.status === 'pending' && o.day >= today).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
  if (pending.length) add('alert', 'pending', `${plural(pending.length, 'grosse commande', 'grosses commandes')} à confirmer`, pending.slice(0, 3).map((o) => `${o.name}, ${dayWord(o.day, today)} ${hm(o.slot)}, ${chickens(o.quarters)} poulet(s)`).join(' · '), 'commandes', { ids: pending.map((o) => o.id) });

  const st = stock(s, today, clock);
  if (st.unmet > 0) add('alert', 'short:' + today, `Il manque ${chickens(st.unmet)} poulet(s) pour les commandes d’aujourd’hui`, 'Dès ' + hm(Math.min(...st.short.map((x) => x.t))) + '. Lancez une fournée ou prévenez les clients.', 'broche', { ids: st.short.map((x) => x.id) });

  const late = orders.filter((o) => ['todo', 'ready'].includes(o.status) && o.slot + cfg.orders.lateAfter <= clock.min);
  if (late.length) add('alert', 'late', `${plural(late.length, 'client')} pas encore venu${late.length > 1 ? 's' : ''}`, names(late) + `. Remis en vente ${cfg.orders.releaseAfter} min après l’heure.`, 'commandes', { ids: late.map((o) => o.id) });

  const fresh = [...s.orders.values()].filter((o) => !o.seen && o.day >= today && o.status !== 'pending');
  const gone = fresh.filter((o) => o.status === 'cancelled'), news = fresh.filter((o) => o.status !== 'cancelled');
  if (news.length) add('todo', 'new', `${plural(news.length, 'nouvelle commande', 'nouvelles commandes')} du site`, news.slice(0, 4).map((o) => `${o.name}, ${dayWord(o.day, today)} ${hm(o.slot)}`).join(' · '), 'commandes', { ids: news.map((o) => o.id) });
  if (gone.length) add('todo', 'gone', `${plural(gone.length, 'commande annulée', 'commandes annulées')} par le client`, gone.slice(0, 4).map((o) => `${o.name}, ${dayWord(o.day, today)} ${hm(o.slot)}`).join(' · '), 'commandes', { ids: gone.map((o) => o.id) });

  const soon = orders.filter((o) => o.status === 'todo' && o.slot <= clock.min + 45 && o.slot + cfg.orders.lateAfter > clock.min);
  if (soon.length) add('todo', 'soon', `${plural(soon.length, 'commande')} à préparer avant ${hm(Math.max(...soon.map((o) => o.slot)))}`, names(soon), 'commandes', { ids: soon.map((o) => o.id) });

  // the spit
  const open = !!rangeAt(s, today, clock.min);
  const lines = batchesOf(s, today).map((b) => timeline(s, b, clock));
  for (const b of lines.filter((b) => b.late)) add('alert', 'launch:' + b.id, `La fournée de ${hm(lines.find((x) => x.id === b.id).start)} n’est pas lancée`, `${b.n} poulets prévus. Chaque minute décale les commandes qui en dépendent.`, 'broche', { act: { do: 'batch.start', id: b.id } });
  if (!cfg.broche.auto) for (const b of lines.filter((b) => b.st === 'planned' && !b.late && b.start - clock.min <= 10)) add('todo', 'launch:' + b.id, `Fournée de ${b.n} poulets à lancer à ${hm(b.start)}`, 'Sortie prévue à ' + hm(b.out) + '.', 'broche', { act: { do: 'batch.start', id: b.id } });
  if (open && st.free <= cfg.broche.low * 4 && !st.turning && lines.some((b) => b.st === 'out')) add('todo', 'low', st.free > 0 ? `Plus que ${chickens(st.free)} poulet(s) libre(s)` : 'Plus aucun poulet libre', 'Aucune fournée ne tourne en ce moment.', 'broche');
  if (st.stale > 0) add('info', 'stale', `${chickens(st.stale)} poulet(s) sortis depuis plus de ${Math.round(cfg.broche.keep / 60)} h`, 'Ils ne sont plus proposés aux commandes. Déclarez-les en perte ou vendez-les au comptoir.', 'broche');

  // tomorrow and after: orders the plan cannot serve
  for (let i = 1; i <= 3; i++) {
    const day = addDays(today, i);
    if (!isOpenDay(s, day)) continue;
    const t = stock(s, day, clock);
    if (t.unmet > 0) add('todo', 'short:' + day, `${dayLabel(day)} : ${chickens(t.reservedAll)} poulets réservés pour ${chickens(t.planned)} prévus`, 'Ajoutez une fournée ce jour-là.', 'broche', { day });
  }

  // the carte
  const h = dayHours(s, today);
  if (h.ranges.length && !s.cartes.has(today) && clock.min >= Math.min(cfg.carte.remindAt, openingOf(s, today)) && [...s.items.values()].some((it) => !it.fixed && !it.menu && it.active))
    add('todo', 'carte', 'La carte du jour n’est pas publiée', 'Le site montre la vitrine habituelle, sans les plats ni les prix d’aujourd’hui.', 'carte');

  // closures and holidays
  if (can(caps, 'hours.write')) {
    const hol = { ...holidays(+today.slice(0, 4)), ...holidays(+today.slice(0, 4) + 1) };
    for (const day of Object.keys(hol).sort()) {
      if (day < today || day > addDays(today, 21)) continue;
      const d = dayHours(s, day);
      if (d.undecided) add('todo', 'holiday:' + day, `${dayLabel(day)} est férié (${hol[day]})`, 'Ouvert ou fermé ? Tant que ce n’est pas dit, le site ne prend pas de commande ce jour-là.', 'reglages', { day });
    }
  }
  for (const [day] of s.exceptions) {
    if (day < today) continue;
    const ranges = dayHours(s, day).ranges;
    const hit = (s.byDay.get(day) || []).map((id) => s.orders.get(id)).filter((o) => o && ['pending', 'todo', 'ready'].includes(o.status) && !ranges.some(([a, b]) => o.slot >= a && o.slot < b));
    if (hit.length) add('alert', 'closed:' + day, `${plural(hit.length, 'commande')} sur un jour ou une heure de fermeture`, `${dayLabel(day)} : ${names(hit)}. Déplacez-les ou annulez-les (le client est prévenu).`, 'commandes', { ids: hit.map((o) => o.id), day });
  }

  // receptions
  const inq = [...s.inquiries.values()];
  const fresh2 = inq.filter((q) => q.status === 'new');
  if (fresh2.length) add(fresh2.some((q) => now - q.at > 24 * HOUR) ? 'alert' : 'todo', 'inquiries', `${plural(fresh2.length, 'demande')} de réception sans réponse`, fresh2.slice(0, 3).map((q) => `${q.name}${q.date ? ', ' + dayLabel(q.date) : ''}${q.guests ? ', ' + q.guests + ' pers.' : ''}`).join(' · '), 'receptions', { ids: fresh2.map((q) => q.id) });
  const waiting = inq.filter((q) => q.status === 'quoted' && now - q.touched > 72 * HOUR && (!q.date || q.date >= today));
  if (waiting.length) add('todo', 'quotes', `${plural(waiting.length, 'devis')} sans nouvelle depuis 3 jours`, waiting.slice(0, 3).map((q) => q.name + ' (' + q.code + ')').join(' · ') + '. Un rappel ?', 'receptions', { ids: waiting.map((q) => q.id) });
  const coming = inq.filter((q) => ['accepted', 'deposit'].includes(q.status) && q.date && q.date >= today && q.date <= addDays(today, 3));
  for (const q of coming) add('info', 'event:' + q.id, `Réception ${dayWord(q.date, today)} : ${q.name}`, `${q.guests ? q.guests + ' personnes. ' : ''}${q.status === 'accepted' && q.quote && q.quote.deposit ? 'Acompte pas encore reçu.' : 'Tout est confirmé.'}`, 'receptions', { ids: [q.id] });

  // messages that did not leave
  const failed = [...s.outbox.values()].filter((m) => m.status === 'failed' && now - m.at < 24 * HOUR);
  if (failed.length && can(caps, 'messages.read')) add('alert', 'msgs', `${plural(failed.length, 'message')} non parti${failed.length > 1 ? 's' : ''}`, 'Le client n’a pas été prévenu. Appelez-le si c’était important.', 'messages');

  if (s.pause.until > now) add('info', 'pause', 'Commandes en ligne en pause', `Jusqu’à ${hm(clockMin(s.pause.until, today))}${s.pause.why ? ' · ' + s.pause.why : ''}. Elles reprennent toutes seules.`, 'accueil', { act: { do: 'orders.pause', minutes: 0 } });
  if (!cfg.orders.online) add('info', 'offline', 'Les commandes en ligne sont fermées', 'Le site dit d’appeler. À rouvrir dans Réglages.', 'reglages');

  const rank = { alert: 0, todo: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
function clockMin(ts, today) { return Math.round((ts - tsOf(today, 0)) / 60000); }
