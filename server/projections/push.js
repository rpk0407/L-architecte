// Who asked to be notified on which phone, and what was already sent (server/domain/push-due.js decides what is due).
// - push.subscribed { id, kind: 'client'|'staff', cid?, staffId?, deviceId?, apptIds?, waitIds? } pii { endpoint, p256dh, auth }:
//   one browser. Written again when what it follows changes (same id); `at` stays the first time it asked.
// - push.removed { id }: turned off, signed out, or the browser dropped it.
// - push.sent { keys } / push.unsent { keys }: a notification is claimed before it leaves, so two servers never send it
//   twice; unsent gives it back when the push service was unavailable (three tries, then it stays claimed).
// The address and keys of a browser are personal data: in pii, and gone with the client's erasure.
// Registered in core/extensions.js. No import of the engine or the state here.

export const PUSH_TRIES = 3;
/** A claim matters for days at most (nothing older than 12 h is ever sent): older ones leave memory. */
const KEEP_SENT = 30 * 86400000;

function dropClient(s, list) {
  const ids = new Set(list);
  for (const [id, x] of s.pushSubs) if (x.cid && ids.has(x.cid)) s.pushSubs.delete(id);
}

export const pushExtension = {
  init(s) {
    /** id → subscription */
    s.pushSubs = new Map();
    /** keys already sent (or being sent) → when */
    s.pushSent = new Map();
    s.pushTries = new Map();
  },
  on: {
    'push.subscribed': (s, e, d, p) => {
      if (!p.endpoint) return; // erased
      const old = s.pushSubs.get(d.id);
      s.pushSubs.set(d.id, { id: d.id, kind: d.kind, cid: d.cid || null, staffId: d.staffId || null, deviceId: d.deviceId || null, apptIds: d.apptIds || [], waitIds: d.waitIds || [], endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth, at: old ? old.at : e.at });
    },
    'push.removed': (s, e, d) => { s.pushSubs.delete(d.id); },
    'push.sent': (s, e, d) => {
      for (const k of d.keys) { s.pushSent.set(k, e.at); s.pushTries.set(k, (s.pushTries.get(k) || 0) + 1); }
      if (s.pushSent.size > 2000) for (const [k, at] of s.pushSent) if (e.at - at > KEEP_SENT) { s.pushSent.delete(k); s.pushTries.delete(k); }
    },
    'push.unsent': (s, e, d) => { for (const k of d.keys) if ((s.pushTries.get(k) || 0) < PUSH_TRIES) s.pushSent.delete(k); },
    // the client space closed, or every phone signed out (also a number detached from the file): nothing about it rings on
    'account.revoked': (s, e, d) => dropClient(s, [d.cid]),
    'account.closed': (s, e, d) => dropClient(s, [d.cid]),
    'client.erased': (s, e, d) => {
      dropClient(s, d.ids || [d.id]);
      // those following one of their appointments by its link (commands/clients.js names them)
      for (const id of d.drop || []) s.pushSubs.delete(id);
    }
  }
};
