// @ts-check
// The journal: every change to the shop (an order, a batch on the spit, a price, a closure) is an event that is never
// edited, chained to the one before by a SHA-256 hash. Changing or removing any past event breaks every hash after it,
// and `verifyChain` says where.
//
// Personal data (a first name, a phone number, a note) travels next to the event in `pii`. The chain covers only a
// salted hash of it (`ph`), so a client can be erased (GDPR) without breaking the proof that nothing else was touched.
import { canonical, sha256, rand62 } from '../lib/util.js';

export const GENESIS = '0'.repeat(64);
/** The key of the salt inside a pii object. */
export const NONCE = '_n';

/**
 * @typedef {{ t: 'staff'|'client'|'system', id: string, n?: string }} Actor
 * @typedef {{ v: number, id: string, at: number, type: string, actor: Actor, data: any, pii?: any, ph?: string|null, p: string, h: string }} JEvent
 * @typedef {{ id?: string, type: string, data: any, pii?: any }} Draft
 */

export const piiHash = (pii) => (pii == null ? null : sha256(canonical(pii)));
const bodyOf = (e) => canonical({ v: e.v, id: e.id, at: e.at, type: e.type, actor: e.actor, data: e.data, ph: e.ph ?? null });

/**
 * Turn drafts into chained events that follow `head`.
 * @param {Draft[]} drafts @param {{ version: number, hash: string }} head
 * @param {{ at: number, actor: Actor, id: (i: number) => string, nonce?: (i: number) => string }} meta
 * @returns {JEvent[]}
 */
export function seal(drafts, head, meta) {
  const out = [];
  let prev = head.hash, v = head.version;
  drafts.forEach((d, i) => {
    v += 1;
    /** @type {JEvent} */
    const e = { v, id: d.id || meta.id(i), at: meta.at, type: d.type, actor: meta.actor, data: d.data ?? {}, p: prev, h: '' };
    if (d.pii != null) { e.pii = { ...d.pii, [NONCE]: meta.nonce ? meta.nonce(i) : rand62(16) }; e.ph = piiHash(e.pii); } else e.ph = null;
    e.h = sha256(prev + '\n' + bodyOf(e));
    prev = e.h;
    out.push(e);
  });
  return out;
}

/** Re-compute every hash. An event whose personal data was erased still verifies: only the pii's hash is chained. */
export function verifyChain(events) {
  let prev = GENESIS;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.v !== i + 1) return { ok: false, count: events.length, brokenAt: i + 1, reason: 'Numérotation interrompue' };
    if (e.p !== prev) return { ok: false, count: events.length, brokenAt: e.v, reason: 'Lien rompu avec l’entrée précédente' };
    if (e.pii != null && piiHash(e.pii) !== e.ph) return { ok: false, count: events.length, brokenAt: e.v, reason: 'Données personnelles modifiées' };
    if (sha256(prev + '\n' + bodyOf(e)) !== e.h) return { ok: false, count: events.length, brokenAt: e.v, reason: 'Contenu modifié' };
    prev = e.h;
  }
  return { ok: true, count: events.length, head: prev };
}

/** The pii as the reducers read it: the salt is not data. */
export function piiOf(pii) {
  if (!pii) return {};
  const { [NONCE]: _n, ...rest } = pii;
  return rest;
}
/** An event as it may leave the server in an export: no personal data. */
/** An event as the export shows it: no personal data, and no secret (a password or PIN hash, a device key). */
export function publicEvent(e) {
  const { pii, ...rest } = e;
  return rest.data && typeof rest.data.hash === 'string' ? { ...rest, data: { ...rest.data, hash: '[secret]' } } : rest;
}
