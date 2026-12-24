// @ts-check
// A browser asks to be notified, or stops. The routes (http/routes-push.js) prove who it is (a client's session, a
// booking's signed link, a signed-in team member); nothing here trusts an id that came from a request body.
import { fail } from '../core/engine.js';
import { allowedEndpoint, validKeys } from '../push/webpush.js';
import { staffSubLive } from '../domain/push-due.js';

/** A person has a phone or two, not dozens; past this the oldest is dropped. */
const PER_OWNER = 6;
/** Far above a salon's clientele: a ceiling against a script filling the journal. */
const MAX_SUBS = 5000;
const KEEP_APPTS = 10;

const find = (s, endpoint, kind) => [...s.pushSubs.values()].find((x) => x.endpoint === endpoint && x.kind === kind) || null;
const owner = (x) => (x.kind === 'staff' ? 's:' + x.staffId : x.cid ? 'c:' + x.cid : '');
const merge = (a, b) => [...new Set([...(a || []), ...(b || [])])].slice(-KEEP_APPTS);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** input: { kind, endpoint, p256dh, auth, cid?, staffId?, deviceId?, apptIds?, waitIds? } → { id, changed } */
export const subscribePush = {
  run(s, input, ctx) {
    const { kind, endpoint, p256dh, auth } = input;
    if (kind !== 'client' && kind !== 'staff') fail(400, 'invalid', 'Abonnement invalide.');
    if (!allowedEndpoint(endpoint) || !validKeys(p256dh, auth)) fail(400, 'invalid', 'Ce navigateur ne propose pas de notifications utilisables ici.');
    let old = find(s, endpoint, kind);
    // a team subscription whose access was since withdrawn is replaced, so it dates from this sign-in
    if (old && kind === 'staff' && !staffSubLive(s, old)) { ctx.emit('push.removed', { id: old.id }); old = null; }
    // the same browser now signed in as someone else starts over: it never keeps the other person's appointments
    const other = old && ((old.cid && input.cid && old.cid !== input.cid) || (old.staffId && old.staffId !== input.staffId));
    const keep = old && !other ? old : null;
    const next = {
      id: old ? old.id : ctx.id('ps'), kind,
      cid: kind === 'client' ? input.cid || (keep && keep.cid) || null : null,
      staffId: kind === 'staff' ? input.staffId : null, deviceId: (kind === 'staff' && input.deviceId) || null,
      apptIds: merge(keep && keep.apptIds, input.apptIds), waitIds: merge(keep && keep.waitIds, input.waitIds)
    };
    if (old && !other && old.cid === next.cid && old.p256dh === p256dh && old.auth === auth && old.deviceId === next.deviceId && same(old.apptIds, next.apptIds) && same(old.waitIds, next.waitIds)) return { id: old.id, changed: false };
    if (!old) {
      if (s.pushSubs.size >= MAX_SUBS) fail(429, 'full', 'Les notifications sont momentanément indisponibles.');
      const mine = owner(next) ? [...s.pushSubs.values()].filter((x) => owner(x) === owner(next)).sort((a, b) => a.at - b.at) : [];
      for (const x of mine.slice(0, Math.max(0, mine.length - PER_OWNER + 1))) ctx.emit('push.removed', { id: x.id });
    }
    ctx.emit('push.subscribed', { id: next.id, kind, cid: next.cid || undefined, staffId: next.staffId || undefined, deviceId: next.deviceId || undefined, apptIds: next.apptIds, waitIds: next.waitIds }, { endpoint, p256dh, auth });
    return { id: next.id, changed: true };
  }
};

/** input: { endpoint, kind } or { ids } */
export const removePush = {
  run(s, input, ctx) {
    const ids = input.ids || [...s.pushSubs.values()].filter((x) => x.endpoint === input.endpoint && x.kind === input.kind).map((x) => x.id);
    let n = 0;
    for (const id of ids) if (s.pushSubs.has(id)) { ctx.emit('push.removed', { id }); n++; }
    return { removed: n };
  }
};

/** input: { keys } → { keys: those nobody had claimed } */
export const claimPush = {
  run(s, input, ctx) {
    const keys = [...new Set(input.keys)].filter((k) => !s.pushSent.has(k));
    if (keys.length) ctx.emit('push.sent', { keys });
    return { keys };
  }
};

/** input: { keys }: the push service was unavailable */
export const releasePush = {
  run(s, input, ctx) {
    if (input.keys.length) ctx.emit('push.unsent', { keys: input.keys });
    return { ok: true };
  }
};
