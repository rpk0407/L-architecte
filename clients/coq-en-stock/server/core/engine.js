// @ts-check
// The engine keeps one projection in memory, in step with the store.
//
// A write is: decide on the current state → seal the resulting events → append them if, and only if, nobody appended
// since (compare-and-swap on the version and the last hash). On a conflict the engine catches up and decides again.
// Two phones taking the last chicken at the same second: exactly one wins, the other is told and shown what is left.
//
// The writes asked of one instance go one after the other (an in-process queue); the store's refusal is the only guard
// between instances.
import { seal, verifyChain } from './journal.js';
import { emptyState, evolve } from './state.js';
import { localParts } from '../lib/time.js';
import { newId, newToken, humanCode } from '../lib/util.js';

/** @typedef {import('./journal.js').JEvent} JEvent */
/** @typedef {import('./state.js').State} State */

export class DomainError extends Error {
  /** @param {number} status @param {string} code @param {string} message @param {any} [extra] */
  constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra; }
}
/** @returns {never} */
export function fail(status, code, message, extra) { throw new DomainError(status, code, message, extra); }

export const STORE_DOWN = 'La base de données ne répond pas : rien n’est enregistré. Notez la commande sur papier.';

/**
 * What a command receives besides the state and its input.
 * @typedef {Object} Ctx
 * @property {number} now
 * @property {ReturnType<typeof localParts>} local  today and the time of day, in Paris
 * @property {import('./journal.js').Actor} actor
 * @property {any} staff                            the signed-in person, or null
 * @property {Set<string>} caps
 * @property {string} origin                        the site's address, for the links in messages
 * @property {string} secret                        signs the links handed to clients
 * @property {string} [rid]                         the request's id: a retry after a lost answer is the same request
 * @property {(type: string, data: any, pii?: any) => void} emit
 * @property {(prefix: string) => string} id
 * @property {() => string} token
 * @property {() => string} code
 * @property {(cap: string) => boolean} can
 * @property {(cap: string) => void} need
 * @typedef {{ name?: string, run: (s: State, input: any, ctx: Ctx) => any }} Handler
 */

/** The events a client's erasure blanks: everything that carries their id. */
function erasedMatch(id) { return (x) => !!x.data && (x.data.cid === id || (x.type.startsWith('client.') && x.data.id === id)); }

/** @param {import('../store/memory.js').Store} store @param {{ clock?: () => number, syncEveryMs?: number }} [opts] */
export function createEngine(store, opts = {}) {
  const clock = opts.clock || Date.now;
  const syncEvery = opts.syncEveryMs ?? 1500;
  let state = emptyState();
  /** @type {JEvent[]} */
  let journal = [];
  let epoch = '', lastSync = 0;
  /** recent answers by request id: a retried request gets the first answer, not a second order */
  const results = new Map();
  let writing = Promise.resolve();
  const queued = (fn) => { const p = writing.then(fn); writing = p.then(() => {}, () => {}); return p; };

  function apply(list) {
    for (const e of list) {
      if (e.v !== state.version + 1) throw new Error('journal gap at ' + e.v);
      evolve(state, e); journal.push(e);
      if (e.type === 'client.erased') { const m = erasedMatch(e.data.id); for (const x of journal) if (x.pii != null && m(x)) delete x.pii; }
    }
  }
  async function pull() {
    const r = await store.read(state.version);
    if (r.epoch !== epoch) {
      state = emptyState(); journal = []; epoch = r.epoch;
      apply(r.events[0] && r.events[0].v === 1 ? r.events : (await store.read(0)).events);
    } else {
      const fresh = r.events.filter((e) => e.v > state.version);
      apply(fresh);
    }
    lastSync = Date.now();
  }
  /** Catch up with the store (at most every `syncEveryMs` unless forced). */
  async function sync(force = false) {
    if (!force && lastSync && Date.now() - lastSync < syncEvery) return;
    try { await pull(); }
    catch (e) {
      if (String(e && e.message).startsWith('journal gap')) { state = emptyState(); journal = []; epoch = ''; await pull(); return; }
      throw new DomainError(503, 'store_down', STORE_DOWN);
    }
  }

  /**
   * Run a command.
   * @param {Handler} handler @param {any} input
   * @param {{ actor: import('./journal.js').Actor, staff?: any, caps?: Set<string>, origin?: string, secret?: string, rid?: string, at?: number }} meta
   */
  function run(handler, input, meta) {
    const key = meta.rid ? (handler.name || '') + ':' + meta.rid : '';
    if (key && results.has(key)) return Promise.resolve(results.get(key));
    return queued(async () => {
      if (key && results.has(key)) return results.get(key);
      for (let attempt = 0; attempt < 6; attempt++) {
        await sync(true);
        const now = meta.at ?? clock();
        /** @type {{ type: string, data: any, pii?: any }[]} */
        const drafts = [];
        const caps = meta.caps || new Set();
        /** @type {Ctx} */
        const ctx = {
          now, local: localParts(now), actor: meta.actor, staff: meta.staff || null, caps, origin: meta.origin || '', secret: meta.secret || '', rid: meta.rid,
          emit: (type, data, pii) => { drafts.push(pii == null ? { type, data } : { type, data, pii }); },
          id: (prefix) => newId(prefix, now), token: newToken, code: humanCode,
          can: (cap) => caps.has('*') || caps.has(cap),
          need: (cap) => { if (!(caps.has('*') || caps.has(cap))) fail(403, 'forbidden', 'Ce geste n’est pas ouvert à votre compte.'); }
        };
        const result = await handler.run(state, input, ctx);
        if (!drafts.length) { if (key) remember(key, result); return result; }
        const events = seal(drafts, { version: state.version, hash: state.head }, { at: now, actor: meta.actor, id: () => newId('e', now) });
        let ok;
        try { ok = (await store.append(events, epoch)).ok; } catch { throw new DomainError(503, 'store_down', STORE_DOWN); }
        if (!ok) { lastSync = 0; continue; }
        apply(events);
        for (const e of events) if (e.type === 'client.erased') await store.redact(erasedMatch(e.data.id)).catch(() => {});
        if (key) remember(key, result);
        return result;
      }
      throw new DomainError(409, 'busy', 'Beaucoup de monde en même temps. Réessayez dans un instant.');
    });
  }
  function remember(key, result) {
    results.set(key, result);
    if (results.size > 500) results.delete(results.keys().next().value);
  }

  return {
    sync, run,
    get state() { return state; },
    get version() { return state.version; },
    journal: () => journal,
    verify: () => verifyChain(journal),
    now: clock,
    /** Wipe everything (demonstration only). */
    async reset() { epoch = await store.reset(); state = emptyState(); journal = []; results.clear(); lastSync = 0; }
  };
}
