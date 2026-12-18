// @ts-check
// In-process store: tests and throwaway runs. Same contract as the file, Postgres and browser stores.
import { GENESIS } from '../core/journal.js';

/** @typedef {import('../core/journal.js').JEvent} JEvent */
/**
 * The storage contract. A store knows nothing about the shop: it keeps an ordered list of events and refuses an append
 * that does not follow the last stored event (its version, and its hash as the first appended event's `p`). That refusal
 * is what makes two phones taking the last chicken at the same second impossible. `epoch` changes when the journal is
 * wiped (demonstration reset), so other instances start over.
 *
 * @typedef {Object} Store
 * @property {string} kind
 * @property {(after: number) => Promise<{ epoch: string, events: JEvent[] }>} read
 * @property {(events: JEvent[], epoch: string) => Promise<{ ok: boolean }>} append
 * @property {(match: (e: JEvent) => boolean) => Promise<number>} redact  drop the personal data of matching events
 * @property {() => Promise<string>} reset                              wipe everything, returns the new epoch
 * @property {(name: string, make: () => string) => Promise<string>} secret read a server secret, creating it once
 * @property {() => Promise<void>} [close]
 */

/** Whether `list` may follow `last` (the last event stored, if any). */
export function follows(list, last) {
  return list[0].v === (last ? last.v : 0) + 1 && list[0].p === (last ? last.h : GENESIS);
}
export const clone = (e) => JSON.parse(JSON.stringify(e));
export const stripPii = (e) => { const { pii, ...rest } = e; return rest; };

/** @returns {Store} */
export function memoryStore() {
  /** @type {JEvent[]} */
  let events = [];
  let epoch = 'm' + Date.now().toString(36);
  const secrets = new Map();
  return {
    kind: 'memory',
    async read(after) { return { epoch, events: events.slice(after).map(clone) }; },
    async append(list, ep) {
      if (ep !== epoch) return { ok: false };
      if (!list.length) return { ok: true };
      if (!follows(list, events[events.length - 1])) return { ok: false };
      events = events.concat(list.map(clone));
      return { ok: true };
    },
    async redact(match) {
      let n = 0;
      events = events.map((e) => { if (e.pii != null && match(e)) { n++; return stripPii(e); } return e; });
      return n;
    },
    async reset() { events = []; epoch = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); return epoch; },
    async secret(name, make) { if (!secrets.has(name)) secrets.set(name, make()); return secrets.get(name); }
  };
}
