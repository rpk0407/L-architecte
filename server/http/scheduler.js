// @ts-check
// The salon's background work, carried by regular traffic (the Comptoir polls every few seconds while
// the shop is open) and by /api/cron/tick when a platform cron is available. At most once a minute.
// It also writes the nightly encrypted backup (core/backup.js), after 03:00 Paris, and delivers SMS, WhatsApp and e-mail.
import { tick } from '../commands/system.js';
import { dispatchPush } from './push-dispatch.js';
import { offerWaitlist } from '../commands/waitlist.js';
import { claimMessage, messageResult } from '../commands/messages.js';
import { demoTick } from '../domain/seed.js';
import { startsAt } from '../domain/policy.js';
import { nightlyBackup, backupsOf, backupState, backupOff, ownBackups, salonOf, keyProblem } from '../core/backup.js';
import { webhookUrl, gatewayStop } from '../messaging/sms.js';
import { fillBody, attachmentsOf } from '../domain/messages.js';
import { byHand, byMail, handEligible, handStale, waTemplateOf } from '../messaging/hand.js';
import { mailOfText } from '../messaging/bymail.js';
import { maskEmail } from '../lib/util.js';
import { TEMPLATE_FLAGS, classOf } from '../core/templates.js';
import { digestDue } from '../commands/steps/digest.js';
import { localParts } from '../../shared/dates.js';
import { SOFTWARE } from '../version.js';
import { cutoverHold, heldByCutover } from '../projections/bascule.js';

const SYSTEM = { actor: /** @type {const} */ ({ t: 'system', id: 'scheduler', n: 'Automatique' }), caps: new Set() };

export function maybeTick(rt, meta, { force = false } = {}) {
  const now = Date.now();
  if (rt.ticking) return rt.ticking;
  if (!force && now - rt.lastTick < 55000) return null;
  rt.lastTick = now;
  rt.ticking = (async () => {
    const e = rt.engine;
    if (!e.state.version) return;
    try {
      const full = await tickMeta(rt, meta);
      await e.run(tick, {}, { ...SYSTEM, meta: full });
      if (e.state.mode === 'demo') await demoTick(e, meta);
      await dispatch(rt);
      // reminders on the phones, and whatever a request could not push itself
      await dispatchPush(rt, full);
    } finally {
      // last, so a slow Blob never holds back reminders; but a failing step before it never skips the backup
      await nightlyBackup(rt);
    }
  })().catch((err) => console.error('[lx] tick', err && err.stack ? err.stack : err)).finally(() => { rt.ticking = null; });
  return rt.ticking;
}

const LOOKUP_MS = 2000;
/** A promise that gives up after ms: the tick never waits on a slow Blob. */
function within(p, ms) {
  let timer;
  return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(timer));
}

/**
 * What the tick's steps cannot see in the state: which providers are there and, when the owner's evening summary is due,
 * the last backup (looked up in Blob at most once a day per instance, within 2 s, so the tick stays cheap).
 */
async function tickMeta(rt, meta) {
  const e = rt.engine;
  // a text that waits for a person (the Messages screen, messaging/hand.js) is not a scheduler that stopped, nor a text
  // waiting for a provider: the evening summary counts it apart (commands/steps/digest.js)
  const hand = (m) => byHand(e.state, rt, m);
  const out = { ...meta, providers: { sms: !!rt.sms, email: !!rt.email, hand } };
  // CPT-01a: the closures' signing key and the version the technical log records (commands/steps/fiscal.js)
  Object.assign(out, { signer: rt.signer, software: SOFTWARE });
  // the owner's alerts of the day (commands/steps/alerts.js): which channels can send, and the last backup this instance
  // knows of once it has looked tonight (nightlyBackup lists the store again while that one is old): no lookup here
  const known = backupState(rt);
  const watched = !backupOff(rt) && !!backupsOf(rt) && !keyProblem(rt.cfg.backupKey) && !!known.tried;
  Object.assign(out, { health: { providers: { sms: !!rt.sms || !!rt.whatsapp, email: !!rt.email, byHand: hand }, backup: watched && known.last ? { at: known.last.at, off: '', error: known.error || '' } : null } });
  const local = localParts(e.clock());
  if (!digestDue(e.state, local)) return out;
  const off = backupOff(rt), blob = off ? null : backupsOf(rt), st = backupState(rt);
  let unknown = false;
  if (blob && !st.last && rt.digestLookup !== local.day) {
    rt.digestLookup = local.day;
    // a lookup that fails says "état inconnu", never "aucune"
    try { st.last = ownBackups(await within(blob.listBackups(), LOOKUP_MS), salonOf(e.journal))[0] || null; } catch { unknown = true; }
  }
  return { ...out, backup: { at: st.last ? st.last.at : 0, off, unknown } };
}

const STALE_MS = 6 * 3600000;
/** Worth sending however late: the month's files for the accountant (commands/steps/compta-pack.js). */
const LATE_OK = new Set(['compta_pack']);

/**
 * A message that waited too long (no provider yet, a long outage) is no longer worth sending:
 * due more than 6 h ago, or about an appointment that has already started.
 * @returns {string} why, or '' when it may still leave
 */
export function staleReason(s, m, now) {
  // a contract's acknowledgement is owed whatever the delay (legal, core/templates.js)
  if ((TEMPLATE_FLAGS[m.template] || {}).legal || LATE_OK.has(m.template)) return '';
  if (now - m.dueAt > STALE_MS) return 'Trop tard : en attente depuis plus de 6 h';
  const a = m.apptId ? s.appts.get(m.apptId) : null;
  // queued before the appointment (confirmation, reminder), not after it (thanks and review)
  if (a && m.at < startsAt(a) && startsAt(a) <= now) return 'Trop tard : le rendez-vous est passé';
  return '';
}

/**
 * MSG-02 · The WhatsApp template a text goes by, or null for SMS: WhatsApp on, the template mapped, and the variables
 * kept with the text (queued while it was on, and not the salon's own words). Read again as it leaves: switching
 * WhatsApp off sends the waiting ones by SMS.
 */
export function waRoute(s, m) {
  return waTemplateOf(s, m);
}

/** Before each text to a phone that throttles (the salon's own, paceMs): wait until paceMs since the last one. */
function pacer(rt) {
  let last = 0;
  const sleep = rt.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  return async () => {
    const pace = (rt.sms && rt.sms.paceMs) || 0;
    if (!pace) return;
    const wait = last ? last + pace - Date.now() : 0;
    if (wait > 0) await sleep(wait);
    last = Date.now();
  };
}

/**
 * The order texts leave in (FID-01): what the client is waiting for with his phone in hand first (a code, a link he
 * asked for), then the acknowledgements of a contract and the service texts, then the relation ones, then the offers;
 * the oldest first within each. So a relance of 200 texts never holds back a sign-in code.
 */
export function sendRank(m) {
  const f = TEMPLATE_FLAGS[m.template] || {};
  if (f.requested) return 0;
  const c = m.marketing ? 'marketing' : classOf(m.template);
  return c === 'service' ? 1 : c === 'relation' ? 2 : 3;
}
// within the service texts a contract's acknowledgement goes first (PAY-04: « Envoi en cours » must not wait for a backlog)
const legal = (m) => ((TEMPLATE_FLAGS[m.template] || {}).legal ? 1 : 0);
const byRank = (a, b) => sendRank(a) - sendRank(b) || legal(b) - legal(a) || a.dueAt - b.dueAt;

/** The address could not be reached at all: nothing left, unlike a timeout (its cloud may have taken the text already). */
const UNREACHED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH']);
/** The salon's phone surely did not take the text: its gateway answered with a refusal, or could not be reached. */
function refused(err) {
  if (!err || err.name === 'TimeoutError' || err.name === 'AbortError') return false;
  if (Number.isInteger(err.status)) return true;
  const code = err.cause && (err.cause.code || (err.cause.cause && err.cause.cause.code));
  return UNREACHED.has(code);
}
/** A contract's acknowledgement that failed is tried again, a little later each time (at most every 6 h). */
const retryAt = (m, now) => now + Math.min(6 * 3600000, 5 * 60000 * 2 ** Math.min(6, m.tries || 0));

/**
 * One text: by WhatsApp when it has a template there, else (or when WhatsApp refuses it) by SMS, in this same dispatch
 * and only once. A service text the salon's phone refuses goes once more through Brevo SMS when Brevo is configured too
 * (rt.smsFallback, via 'fallback'). The outcome says how it left (via) and why the first way did not take it (fallback).
 */
async function sendText(rt, s, m, beforeSms) {
  const t = waRoute(s, m);
  let fallback = '';
  if (t && rt.whatsapp) {
    // Meta refuses a template with an empty variable: such a text goes by SMS rather than fail
    const missing = t.params.find((k) => !m.wa[k]);
    if (missing) fallback = 'WhatsApp : {' + missing + '} manque pour ce message';
    else {
      try {
        const r = await rt.whatsapp.send(m.to, { name: t.name, lang: t.lang, params: t.params.map((k) => [k, m.wa[k]]) });
        return { status: 'sent', providerRef: r.ref, via: 'whatsapp' };
      } catch (err) { fallback = String(err && err.message || err); }
    }
    // no SMS route behind WhatsApp: a text a person can send goes back to the queue for the Messages screen (mode
    // téléphone), with Meta's reason; anything else fails with it
    if (!rt.sms) return handEligible(m) ? { status: 'queued', manual: true, fallback, via: 'whatsapp' } : { status: 'failed', error: fallback, via: 'whatsapp' };
  }
  if (!rt.sms) return { status: 'failed', error: 'Aucun fournisseur SMS', via: 'sms', fallback };
  await beforeSms();
  const text = fillBody(m, rt);
  // from the salon's own number, the STOP mention names that number (Brevo's 36173 would not reach the salon)
  const body = rt.sms.name === 'gateway' && m.marketing ? gatewayStop(text, s.settings.messages.stopSuffix) : text;
  const opts = { marketing: !!m.marketing, webhookUrl: webhookUrl(rt.origin, rt.cfg.cronSecret) };
  const keep = fallback ? { fallback } : {};
  try {
    // marketing: Brevo's promotional type; the webhook brings STOP replies back to the client file
    const r = await rt.sms.send(m.to, body, opts);
    return { status: 'sent', providerRef: r.ref, via: 'sms', ...keep };
  } catch (err) {
    const why = String(err && err.message || err);
    // the salon's phone off, out of credit, or its app logged out: the service texts still reach the client, once, by Brevo.
    // Not after a timeout: the gateway may have taken it, and the client would get it twice
    if (rt.sms.name === 'gateway' && !refused(err)) return { status: 'failed', error: 'Téléphone du salon : pas de réponse à temps (le SMS est peut-être parti : pas de second envoi)', via: 'sms', ...keep };
    if (rt.sms.name === 'gateway' && rt.smsFallback && classOf(m.template) === 'service' && !m.marketing) {
      try {
        const r = await rt.smsFallback.send(m.to, text, { marketing: false, webhookUrl: opts.webhookUrl });
        return { status: 'sent', providerRef: r.ref, via: 'fallback', fallback: why };
      } catch (err2) { return { status: 'failed', error: String(err2 && err2.message || err2), via: 'fallback', fallback: why }; }
    }
    return { status: 'failed', error: why, via: 'sms', ...keep };
  }
}

/**
 * A text no SMS can carry, to the client's e-mail (messaging/hand.js byMail says when): the same words, laid out as a
 * mail (messaging/bymail.js). The outcome says so (via 'email') and where it went, masked.
 */
async function sendByMail(rt, s, m, to) {
  const mail = mailOfText(s, m, fillBody(m, rt));
  try {
    const r = await rt.email.send({ to, ...mail, fromName: s.settings.shop.name, tag: m.template });
    return { status: 'sent', providerRef: r.ref, via: 'email', toMasked: maskEmail(to, { domain: true }) };
  } catch (err) { return { status: 'failed', error: String(err && err.message || err), via: 'email' }; }
}

/**
 * Deliver queued messages: claim them in one write, send each by its channel, record the outcomes in one write.
 * They leave in sendRank order. `only`: these messages and nothing else (dispatchNow).
 * @param {any} rt @param {number} [limit] @param {{ only?: Set<string> }} [o]
 */
export async function dispatch(rt, limit = 10, o = {}) {
  const e = rt.engine;
  const demo = e.state.mode === 'demo';
  const wa = rt.whatsapp || null;
  // production without a provider for a channel: its messages are not claimed, they wait in the outbox for one.
  // Before the switch (WP-10) a text to a client waits too, whatever provider an early variable plugged in: WordPress
  // still sends its own reminders, and the links would open a site that is not live. Every channel goes through here
  const hold = cutoverHold(e.state);
  // a text that waits for a person (mode téléphone, messaging/hand.js) is never taken here, in demo either
  const live = (m) => !byHand(e.state, rt, m) && (demo || ((m.channel === 'email' ? !!rt.email : !!rt.sms || (!!wa && !!waRoute(e.state, m)) || !!byMail(e.state, rt, m)) && !(hold && heldByCutover(m))));
  const now = e.clock();
  await expireHand(rt, now, hold);
  if (!demo && !rt.sms && !rt.email && !wa) return 0;
  const only = o.only || null;
  // outcomes an earlier dispatch could not write (the store refused every try): written first, and their messages are
  // not taken again meanwhile, even once the tick has released their claim: the provider already has them
  const unsaved = await saveOutcomes(rt, []);
  const queued = [...e.state.messages.values()].filter((m) => m.status === 'queued' && m.dueAt <= now && (!only || only.has(m.id)) && live(m) && !unsaved.has(m.id)).sort(byRank);
  // the stale ones go first and cost nothing to close, so a backlog never holds the fresh ones back
  const stale = demo ? [] : queued.filter((m) => staleReason(e.state, m, now)).slice(0, 100);
  const isStale = new Set(stale);
  // the salon's phone takes a few texts per dispatch (perRun), one every paceMs: the next tick takes the rest. What
  // leaves by WhatsApp does not go through the phone; what was asked for now (dispatchNow) is not held to it
  const cap = !demo && !only && rt.sms && rt.sms.perRun ? rt.sms.perRun : Infinity;
  const fresh = [];
  let texts = 0;
  for (const m of queued) {
    if (fresh.length >= limit) break;
    if (isStale.has(m)) continue;
    if (m.channel !== 'email' && !(wa && waRoute(e.state, m)) && texts++ >= cap) continue;
    fresh.push(m);
  }
  const due = [...stale, ...fresh];
  if (!due.length) return 0;
  /** @type {string[]} */
  const claimed = [];
  // the claim is ours only once it is written: when another instance wins the write (batch answers -1 and re-reads the
  // store) the messages it claimed read 'claimed' here too, and sending them would send them twice (F5 of the audit)
  const wrote = await e.batch((step) => { claimed.length = 0; for (const m of due) { const r = step(claimMessage, { id: m.id }, SYSTEM); if (r.ok) claimed.push(m.id); } });
  if (wrote < 0) return 0;
  const outcomes = [];
  const beforeSms = pacer(rt);
  for (const id of claimed) {
    const m = e.state.messages.get(id);
    if (!m || m.status !== 'claimed') continue;
    const email = m.channel === 'email';
    // the demo sends nothing; its outbox still says which way each text would have gone
    // read again once claimed: the address may have left the file meanwhile
    const mailTo = email || demo ? '' : byMail(e.state, rt, m);
    if (demo || (email ? !rt.email : !rt.sms && !wa && !mailTo)) { outcomes.push({ id, status: 'simulated', ...(email ? {} : { via: waRoute(e.state, m) ? 'whatsapp' : 'sms' }) }); continue; }
    const late = staleReason(e.state, m, now);
    if (late) { outcomes.push({ id, status: 'expired', error: late }); continue; }
    if (!m.to) { outcomes.push({ id, status: 'skipped', error: email ? 'Adresse effacée' : 'Numéro effacé' }); continue; }
    let out;
    if (mailTo) out = await sendByMail(rt, e.state, m, mailTo);
    else if (!email) out = await sendText(rt, e.state, m, beforeSms);
    else {
      try {
        const mail = m.mail || {};
        const r = await rt.email.send({ to: m.to, subject: mail.subject || '', text: fillBody(m, rt), html: mail.html, cta: mail.cta, links: mail.links, card: mail.card, attachments: attachmentsOf(m, rt), fromName: e.state.settings.shop.name, tag: m.template });
        out = { status: 'sent', providerRef: r.ref };
      } catch (err) { out = { status: 'failed', error: String(err && err.message || err) }; }
    }
    // a sign-in code's error and fallback are masked by messageResult, whatever the status (core/templates.js SECRET_TEMPLATES)
    // legal: back in the queue for a later try, never given up (its error stays on the row meanwhile)
    if (out.status === 'failed' && (TEMPLATE_FLAGS[m.template] || {}).legal) out = { ...out, status: 'queued', retryAt: retryAt(m, now) };
    outcomes.push({ id, ...out });
  }
  await saveOutcomes(rt, outcomes);
  return outcomes.length;
}

/**
 * The texts that waited for a person and are no longer worth sending (the appointment has started, or was cancelled):
 * closed here, so the Messages screen and the outbox agree. Not while the switch from WordPress holds them: the bascule
 * counts those itself.
 */
async function expireHand(rt, now, hold) {
  const e = rt.engine;
  const gone = [];
  for (const m of e.state.messages.values()) {
    if (m.status !== 'queued' || !byHand(e.state, rt, m) || (hold && heldByCutover(m))) continue;
    const why = handStale(e.state, m, now);
    if (why) gone.push({ id: m.id, status: 'expired', error: why });
    if (gone.length >= 100) break;
  }
  if (!gone.length) return;
  try { await e.batch((step) => { for (const x of gone) step(messageResult, x, SYSTEM); }); } catch (err) { console.error('[lx] dispatch hand', err && err.message ? err.message : err); }
}

const SAVE_TRIES = 5;
/**
 * Write what became of the messages just handed to the providers. A write that loses a race (batch answers -1) or a
 * store that fails is tried again: an outcome lost here would leave the message 'claimed', released five minutes later
 * and sent a second time (F5). What still cannot be written stays in this instance's memory (rt.unsavedOutcomes) for
 * the next dispatch, which writes it first.
 * @param {any} rt @param {any[]} outcomes @returns {Promise<Set<string>>} the ids whose outcome is still not written
 */
async function saveOutcomes(rt, outcomes) {
  const e = rt.engine;
  const all = [...(rt.unsavedOutcomes || []), ...outcomes];
  rt.unsavedOutcomes = [];
  if (!all.length) return new Set();
  for (let i = 0; i < SAVE_TRIES; i++) {
    try {
      const n = await e.batch((step) => { for (const x of all) step(messageResult, x, SYSTEM); });
      if (n >= 0) return new Set();
    } catch (err) { console.error('[lx] dispatch outcomes', err && err.message ? err.message : err); }
  }
  rt.unsavedOutcomes = all;
  return new Set(all.map((x) => x.id));
}

/**
 * FID-01 · Send these messages now, not at the next tick: a code or a link the client is waiting for, phone in hand
 * (AC-01). The same claim and result commands as every dispatch, so a tick running at the same time never sends one twice.
 * @param {any} rt @param {string[]} ids
 */
export function dispatchNow(rt, ids) {
  const set = new Set((ids || []).filter(Boolean));
  return set.size ? dispatch(rt, set.size, { only: set }) : Promise.resolve(0);
}

/**
 * A place freed by a person (a cancellation, a move, a block taken off): the waiting list hears of it now, not at the
 * next tick (commands/waitlist.js). Its mails leave at once. Never throws: the request that freed it is already answered.
 * @param {any} rt @param {any} meta
 */
export async function wakeWaitlist(rt, meta) {
  try {
    const res = await rt.engine.run(offerWaitlist, {}, { ...SYSTEM, meta });
    if (res && res.ids && res.ids.length) await dispatchNow(rt, res.ids);
  } catch (err) { console.error('[lx] waitlist', err && err.message ? err.message : err); }
}
