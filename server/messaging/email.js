// @ts-check
// E-mail delivery: client confirmations with the calendar file, cancellations, the owner's alerts and summaries.
// Two ways, chosen by the environment (http/runtime.js): the salon's own mailbox over SMTP (SMTP_HOST, SMTP_PORT,
// SMTP_USER, SMTP_PASS, EMAIL_FROM: no extra provider, messaging/smtp.js), or Brevo's transactional API (BREVO_API_KEY).
// Without either, or in demo mode, there is no provider: mail waits in the outbox (production) or is marked "simulé"
// (demo), like SMS.
import { buildMime, smtpSend } from './smtp.js';

/** @typedef {{ name: string, type: string, content: string }} MailAttachment content is the file's text (an .ics) */
/** The appointment at a glance, at the top of a client's mail (the confirmation, the reminder): its day in big, its time,
 *  then one row per detail. Every word is also in the text version: the card only lays them out.
 *  block: those words as the text version writes them (one paragraph): the card takes that paragraph's place.
 *  @typedef {{ title: string, time?: string, rows: [string, string][], link?: { label: string, url: string }, block?: string }} MailCard */
/** @typedef {{ to: string, subject: string, text: string, html?: string, cta?: { label: string, url: string }, links?: string[], card?: MailCard, attachments?: MailAttachment[], fromName?: string, tag?: string }} Mail */
/** @typedef {{ name: string, send: (mail: Mail) => Promise<{ ref: string }> }} EmailProvider */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** An address a mail may make clickable: https, or the salon's own server on this machine (a local test, http). */
const linkable = (u) => /^https:\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u);
/** Only the addresses the server wrote (links): one typed by a client, in a name or a reason, stays plain text. */
const linkify = (s, links) => s.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => (links.has(u) ? '<a href="' + u + '" style="color:#8a5a2b">' + u + '</a>' : u));

/** The card's HTML: a dark block (the salon's colours) with the day, the time and the details, under the greeting. */
function cardHtml(card) {
  if (!card || !card.title) return '';
  const rows = (card.rows || []).filter((r) => r && r[0] && r[1]).map((r) => '<tr><td style="padding:9px 0;border-top:1px solid #3a352f;color:#a89c8c;font-size:13px;width:34%;vertical-align:top">' + esc(r[0]) + '</td><td style="padding:9px 0;border-top:1px solid #3a352f;color:#f4f1ec;font-size:15px;font-weight:600;vertical-align:top">' + esc(r[1]) + '</td></tr>').join('');
  const link = card.link && /^https:\/\//.test(card.link.url) ? '<p style="margin:14px 0 0"><a href="' + esc(card.link.url) + '" style="color:#f08a7e;font-weight:600;text-decoration:none">' + esc(card.link.label) + ' →</a></p>' : '';
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;background:#1c1a17;border-radius:14px"><tr><td style="padding:22px 22px 18px">'
    + '<p style="margin:0;font:400 28px/1.1 Georgia,\'Times New Roman\',serif;color:#f4f1ec">' + esc(card.title) + '</p>'
    + (card.time ? '<p style="margin:6px 0 14px;font:600 22px/1.2 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#eb4639">' + esc(card.time) + '</p>' : '<p style="margin:0 0 14px"></p>')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + rows + '</table>' + link + '</td></tr></table>';
}

/**
 * The HTML version, built from the text one when the message carries none: the text stays the reference
 * (what the outbox shows, what a text-only client reads), the HTML only lays it out, with the button, and the card
 * (the appointment at a glance) under the greeting.
 * @param {string} text @param {{ cta?: { label: string, url: string }, links?: string[], brand?: string, card?: MailCard }} [o]
 */
export function mailHtml(text, o = {}) {
  const cta = o.cta && linkable(o.cta.url) ? o.cta : null;
  // compared once escaped, as they then stand in the text
  const links = new Set((o.links || []).filter(linkable).map(esc));
  // the button replaces the line that spells its address out
  const lines = String(text).split('\n').filter((l) => !(cta && l.includes(cta.url)));
  const raw = lines.join('\n').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  // the card stands where the text spells the appointment out (its block), else under the greeting
  const card = o.card ? cardHtml(o.card) : '';
  const at = card ? raw.findIndex((p) => !!o.card && !!o.card.block && p === o.card.block.trim()) : -1;
  const paras = raw.map((p, i) => (i === at ? card : '<p style="margin:0 0 14px">' + linkify(esc(p), links).replace(/\n/g, '<br>') + '</p>'));
  if (card && at < 0) paras.splice(Math.min(1, paras.length), 0, card);
  const button = cta ? '<p style="margin:22px 0 8px"><a href="' + esc(cta.url) + '" style="display:inline-block;background:#1c1a17;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">' + esc(cta.label) + '</a></p>' : '';
  const brand = o.brand ? '<p style="margin:0 0 18px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#8a7f72">' + esc(o.brand) + '</p>' : '';
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>'
    + '<body style="margin:0;background:#f4f1ec"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px"><tr><td style="padding:28px 26px 18px;font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1a17">'
    + brand + paras.join('') + button + '</td></tr></table></td></tr></table></body></html>';
}

/** "Salon L'Architecte <rdv@barberlarchitecte.com>" or a bare address → { email, name }. */
export function parseFrom(v) {
  const m = /^\s*(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>\s*$/.exec(String(v || ''));
  if (m) return { email: m[2].toLowerCase(), name: (m[1] || '').trim() };
  const bare = String(v || '').trim().toLowerCase();
  return /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/.test(bare) ? { email: bare, name: '' } : null;
}

/** @returns {EmailProvider} */
export function brevoEmail({ apiKey, from, fromName = '', replyTo = '', fetchImpl = fetch }) {
  return {
    name: 'brevo',
    async send(mail) {
      const name = fromName || mail.fromName || '';
      const payload = {
        sender: { email: from, ...(name ? { name } : {}) },
        to: [{ email: mail.to }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject: mail.subject,
        textContent: mail.text,
        htmlContent: mail.html || mailHtml(mail.text, { cta: mail.cta, links: mail.links, card: mail.card, brand: name }),
        // Brevo takes the files in base64 and reads their type from the name (.ics → text/calendar)
        ...(mail.attachments && mail.attachments.length ? { attachment: mail.attachments.map((x) => ({ name: x.name, content: Buffer.from(x.content, 'utf8').toString('base64') })) } : {}),
        ...(mail.tag ? { tags: [mail.tag] } : {})
      };
      const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000)
      });
      const j = await res.json().catch(() => ({}));
      // the owner reads it in the outbox: the usual misconfigurations in French, else Brevo's own words
      if (res.status === 401) throw new Error('Clé Brevo refusée : vérifie BREVO_API_KEY');
      if (!res.ok) throw new Error(/sender/i.test(j.message || '') ? 'Expéditeur refusé par Brevo : valide EMAIL_FROM dans Brevo (' + j.message + ')' : 'Brevo : ' + (j.message || 'erreur ' + res.status));
      return { ref: String(j.messageId || '') };
    }
  };
}

/**
 * The salon's own mailbox, over SMTP: one authenticated, encrypted session per message (messaging/smtp.js). The reference
 * kept is the Message-ID. `from` must be an address of that mailbox's domain (IONOS refuses any other since 2024).
 * @param {{ host: string, port?: number, user: string, pass: string, from: string, fromName?: string, replyTo?: string,
 *   secure?: boolean, timeoutMs?: number, tlsOptions?: import('node:tls').ConnectionOptions, send?: typeof smtpSend }} o
 * @returns {EmailProvider}
 */
export function smtpEmail({ host, port = 465, user, pass, from, fromName = '', replyTo = '', secure, timeoutMs, tlsOptions, send = smtpSend }) {
  return {
    name: 'smtp',
    async send(mail) {
      const name = fromName || mail.fromName || '';
      const m = buildMime({
        from, fromName: name, to: mail.to, replyTo, subject: mail.subject, text: mail.text,
        html: mail.html || mailHtml(mail.text, { cta: mail.cta, links: mail.links, card: mail.card, brand: name }),
        attachments: mail.attachments, tag: mail.tag
      });
      await send({ host, port, user, pass, secure, timeoutMs, tlsOptions }, { from, to: mail.to, data: m.data });
      return { ref: m.id };
    }
  };
}
