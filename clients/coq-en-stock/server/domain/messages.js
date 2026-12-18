// @ts-check
// The words sent to clients and to the managers. One place, so the tone stays the house's: short, polite, no jargon.
import { hm, euro, isMobile, isEmail, hmac, plural, chickens, chickenWord } from '../lib/util.js';
import { dayWord, dayLabel, tsOf, localParts } from '../lib/time.js';

/** The signed code a client's link carries: "CQ-7K2P.3fa9…". Only the server can make it. */
export const orderToken = (secret, o) => o.code + '.' + hmac(secret, 'order:' + o.id).slice(0, 20);
export const orderLink = (ctx, o) => (ctx.origin || '') + '/commande.html?c=' + orderToken(ctx.secret, o);

const sign = (s) => s.settings.shop.name;
const where = (s) => s.settings.shop.address.split(',')[0];

/** @type {Record<string, (s: any, o: any, x: any) => string>} */
const SMS = {
  confirm: (s, o, x) => `${sign(s)} : c’est noté ${o.name}. Retrait ${x.when} à ${hm(o.slot)}, ${where(s)}. Code ${o.code}. Modifier ou annuler : ${x.link}`,
  pending: (s, o, x) => `${sign(s)} : bien reçu ${o.name}. Pour une commande de cette taille, on vous confirme très vite par SMS. Code ${o.code}.`,
  accepted: (s, o, x) => `${sign(s)} : c’est confirmé ${o.name}. Retrait ${x.when} à ${hm(o.slot)}, ${where(s)}. Code ${o.code}. ${x.link}`,
  refused: (s, o, x) => `${sign(s)} : désolés ${o.name}, on ne peut pas honorer votre commande ${x.when} à ${hm(o.slot)}${x.why ? ' (' + x.why + ')' : ''}. Appelez-nous, on trouve une solution.`,
  ready: (s, o) => `${sign(s)} : votre commande est prête ${o.name}. On vous attend au comptoir. Code ${o.code}.`,
  reminder: (s, o, x) => `${sign(s)} : à tout à l’heure ${o.name}. Votre commande vous attend à ${hm(o.slot)}, ${where(s)}. Un empêchement ? ${x.link}`,
  moved: (s, o, x) => `${sign(s)} : votre retrait est déplacé ${x.when} à ${hm(o.slot)}. Code ${o.code}. ${x.link}`,
  cancelled: (s, o, x) => `${sign(s)} : votre commande ${x.when} à ${hm(o.slot)} est annulée${x.why ? ' (' + x.why + ')' : ''}. Toutes nos excuses. Une question ? Appelez-nous.`,
  cancelledByClient: (s, o, x) => `${sign(s)} : votre commande ${x.when} à ${hm(o.slot)} est bien annulée. À bientôt.`,
  delay: (s, o, x) => `${sign(s)} : on a ${x.minutes} minutes de retard sur la broche. Votre commande sera prête vers ${hm(o.slot + x.minutes)}. Merci de votre patience.`,
  inquiry: (s, q) => `${sign(s)} : bien reçu ${q.name}. On regarde votre demande et on vous rappelle sous 24 h ouvrées. Référence ${q.code}.`,
  quote: (s, q, x) => `${sign(s)} : votre devis ${q.code} est prêt : ${euro(x.amount)}${x.deposit ? ', acompte ' + euro(x.deposit) : ''}. ${x.text || ''}`.trim(),
  inquiryDeclined: (s, q, x) => `${sign(s)} : désolés ${q.name}, on ne peut pas prendre votre demande ${q.code}${x.why ? ' (' + x.why + ')' : ''}.`
};
export const KINDS = Object.keys(SMS);

/** The settings switch that governs each kind (the others always go). */
const SWITCH = { confirm: 'confirm', pending: 'confirm', ready: 'ready', reminder: 'reminder' };

/**
 * The message to queue for a client, or null when there is nothing to send (messages off, no number a text can reach
 * and no e-mail). Night hours hold back what the client did not just ask for.
 */
export function clientMessage(s, ctx, kind, target, x = {}) {
  const m = s.settings.messages;
  if (!m.on || (SWITCH[kind] && !m[SWITCH[kind]])) return null;
  const channel = isMobile(target.phone) ? 'sms' : isEmail(target.email) ? 'email' : '';
  if (!channel) return null;
  const vars = { ...x, when: target.day ? dayWord(target.day, ctx.local.day) : '', link: target.code && target.slot != null ? orderLink(ctx, target) : '' };
  const text = SMS[kind](s, target, vars);
  const asked = ['confirm', 'pending', 'cancelledByClient', 'inquiry'].includes(kind);
  return { kind, channel, to: channel === 'sms' ? target.phone : target.email, subject: sign(s) + ' · ' + (target.code || ''), text, due: asked ? ctx.now : afterQuiet(s, ctx.now) };
}
/** The next moment a text may leave: now, or the end of the quiet hours. */
export function afterQuiet(s, now) {
  const { quietFrom, quietTo } = s.settings.messages, t = localParts(now);
  if (quietFrom === quietTo) return now;
  const quiet = quietFrom > quietTo ? t.min >= quietFrom || t.min < quietTo : t.min >= quietFrom && t.min < quietTo;
  if (!quiet) return now;
  const today = tsOf(t.day, quietTo);
  return today > now ? today : today + 86400000;
}

/** The managers' morning summary. */
export function digestText(s, day, f) {
  const lines = [`Bonjour, voici ${dayLabel(day)} chez ${sign(s)}.`, ''];
  lines.push(`Commandes déjà prises pour aujourd’hui : ${f.orders} (${euro(f.expected)}).`);
  lines.push(`Poulets réservés : ${chickens(f.reservedAll)} sur ${chickens(f.planned)} prévus à la broche.`);
  if (f.unmet) lines.push(`Attention : il manque ${chickenWord(f.unmet)} pour honorer les commandes. Ajoutez une fournée.`);
  if (f.pending) lines.push(`${plural(f.pending, 'commande')} en attente de votre confirmation.`);
  if (f.inquiries) lines.push(`${plural(f.inquiries, 'demande')} de réception à traiter.`);
  if (f.events.length) lines.push('', 'Réceptions à venir :', ...f.events.map((e) => `· ${e}`));
  if (f.yesterday) lines.push('', `Hier : ${euro(f.yesterday.revenue)} sur ${plural(f.yesterday.done, 'commande')} remise${f.yesterday.done > 1 ? 's' : ''}, ${chickens(f.yesterday.sold)} poulets vendus, ${chickens(f.yesterday.waste)} restant(s).`);
  lines.push('', 'Bonne journée.');
  return lines.join('\n');
}
