// @ts-check
// Turning notifications on and off. A client proves what he may follow with what he already holds: his session
// (/moi, every appointment of his file), or the signed link of a booking (that appointment only, so booking under
// someone else's number never shows you his). A team member signs in as usual. Turning off needs the browser's own
// address, which only that browser has.
import { HttpError, guard } from './kit.js';
import { checkLink } from '../auth/session.js';
import { readMe, isPersona } from './me-kit.js';
import { subscribePush, removePush } from '../commands/push.js';
import { pushTo } from './push-dispatch.js';
import { allowedEndpoint, validKeys } from '../push/webpush.js';
import { staffSubLive } from '../domain/push-due.js';
import { teamReady } from '../domain/push-team.js';
import { appManifest } from '../domain/team-app.js';

const HOUR = 3600000;
const PUSH = { actor: /** @type {const} */ ({ t: 'system', id: 'push', n: 'Notifications' }), caps: new Set() };
const str = (v, max = 1000) => (typeof v === 'string' && v.length <= max ? v : '');
const list = (v) => (Array.isArray(v) ? v.slice(0, 10).map((x) => str(x, 400)).filter(Boolean) : []);
const subOf = (body) => {
  const x = (body && body.sub) || {};
  const k = x.keys || {};
  return { endpoint: str(x.endpoint), p256dh: str(k.p256dh, 100), auth: str(k.auth, 40) };
};
const TEST = { ttl: 600, urgency: /** @type {const} */ ('high'), tag: 'essai' };

async function testSend(r, sub, url) {
  if (!sub) throw new HttpError(404, 'not_subscribed', 'Les notifications ne sont pas activées sur ce téléphone.');
  // the demo rings only the phone that asks, on this button
  const out = await pushTo(r.rt, sub, { ...TEST, title: 'Ça marche ✂', body: 'Les notifications de L’Architecte arrivent bien sur ce téléphone.', url });
  if (out === 'gone') await r.rt.engine.run(removePush, { ids: [sub.id] }, PUSH);
  if (out !== 'sent') throw new HttpError(502, 'push_failed', 'La notification n’est pas partie. Désactive puis réactive les notifications.');
  return { ok: true };
}

export function pushRoutes(app) {
  app.get('/api/public/push', async (r) => ({ key: (await r.rt.vapid()).publicKey }));

  app.post('/api/public/push/subscribe', async (r) => {
    guard('push|' + r.ip, 30, HOUR);
    const sub = subOf(r.body);
    const apptIds = [], waitIds = [];
    for (const t of list(r.body && r.body.tokens)) {
      const code = checkLink(r.rt.secret, 'appt', t) || checkLink(r.rt.secret, 'guest', t);
      const id = code ? r.s.apptByCode.get(code) : null;
      if (id) apptIds.push(id);
    }
    for (const t of list(r.body && r.body.waits)) {
      const id = checkLink(r.rt.secret, 'wait', t) || checkLink(r.rt.secret, 'offer', t);
      if (id && r.s.waitlist.has(id)) waitIds.push(id);
    }
    const me = readMe(r);
    const cid = me && !isPersona(me) ? me.cid : null;
    // nothing to follow yet: nothing is kept; the phone asks again at its first booking
    if (!cid && !apptIds.length && !waitIds.length) return { ok: true, follows: false };
    await r.rt.engine.run(subscribePush, { kind: 'client', ...sub, cid, apptIds, waitIds }, PUSH);
    return { ok: true, follows: true };
  });

  app.post('/api/public/push/unsubscribe', async (r) => {
    guard('pushoff|' + r.ip, 30, HOUR);
    await r.rt.engine.run(removePush, { endpoint: str(r.body && r.body.endpoint), kind: 'client' }, PUSH);
    return { ok: true };
  });

  app.post('/api/public/push/test', async (r) => {
    guard('pushtest|' + r.ip, 5, HOUR, 'Essai déjà envoyé. Réessaie un peu plus tard.');
    // the phone that asks, by what it holds: also before its first booking, when the salon keeps nothing of it yet
    const sub = subOf(r.body);
    if (!allowedEndpoint(sub.endpoint) || !validKeys(sub.p256dh, sub.auth)) throw new HttpError(400, 'invalid', 'Ce navigateur ne propose pas de notifications utilisables ici.');
    const kept = [...r.s.pushSubs.values()].find((x) => x.kind === 'client' && x.endpoint === sub.endpoint);
    return testSend(r, { ...sub, id: kept ? kept.id : '' }, '/app');
  });

  // a person's own app: his first name under an icon in his colour (nothing here but what the address says)
  app.get('/api/public/team.webmanifest', (r) => {
    const q = new URL(r.req.url).searchParams;
    return new Response(JSON.stringify(appManifest(q.get('n') || '', q.get('c') || '')), { headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  });
  // the gérant sees who is ready: a linked phone, alerts on
  app.get('/api/v1/push/team', (r) => ({ items: teamReady(r.s) }), { cap: 'team' });

  // the team: the session says who; what rings follows « Ce qui me prévient » (prefs.notify: mine, all, none)
  const mine = (r, endpoint) => [...r.s.pushSubs.values()].find((x) => x.kind === 'staff' && x.staffId === r.me.id && x.endpoint === endpoint && staffSubLive(r.s, x));

  app.post('/api/v1/push/subscribe', async (r) => {
    // a prestataire acting for the owner is not the owner's phone
    if (r.support) throw new HttpError(403, 'support', 'Un accès prestataire ne s’abonne pas aux notifications du salon.');
    await r.rt.engine.run(subscribePush, { kind: 'staff', staffId: r.me.id, deviceId: r.device ? r.device.id : null, ...subOf(r.body) }, PUSH);
    // what happened in the last minutes waits for the next booking or tick: nothing to send now
    return { ok: true };
  });

  app.post('/api/v1/push/unsubscribe', async (r) => {
    // also one whose access lapsed: the browser is being told to stop
    const endpoint = str(r.body && r.body.endpoint);
    const x = [...r.s.pushSubs.values()].find((s) => s.kind === 'staff' && s.staffId === r.me.id && s.endpoint === endpoint);
    if (x) await r.rt.engine.run(removePush, { ids: [x.id] }, PUSH);
    return { ok: true };
  });

  app.post('/api/v1/push/state', (r) => ({ on: !!mine(r, str(r.body && r.body.endpoint)) }));

  app.post('/api/v1/push/test', async (r) => {
    guard('pushtest|' + r.me.id, 10, HOUR, 'Essai déjà envoyé. Réessaie un peu plus tard.');
    return testSend(r, mine(r, str(r.body && r.body.endpoint)), '/comptoir');
  });
}
