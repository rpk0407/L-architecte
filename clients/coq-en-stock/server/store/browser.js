// @ts-check
// The demonstration's store: the journal lives in the browser's localStorage, so the site and the Comptoir opened in
// two tabs of the same browser share it, with the same contract (and the same refusal of a late append) as the others.
import { follows, clone, stripPii } from './memory.js';

/** @typedef {import('./memory.js').Store} Store */

/** @param {string} key @param {Storage} [storage] @returns {Store} */
export function browserStore(key, storage = globalThis.localStorage) {
  // the head (epoch and version) is kept beside the journal: a read that finds it unchanged does not parse the journal again
  let cache = null, cacheHead = '';
  const load = () => {
    const head = storage.getItem(key + ':head') || '';
    if (cache && head && head === cacheHead) return cache;
    try { const j = JSON.parse(storage.getItem(key) || 'null'); cache = j && Array.isArray(j.events) ? j : { epoch: 'b0', events: [] }; } catch { cache = { epoch: 'b0', events: [] }; }
    cacheHead = head; return cache;
  };
  const save = (j) => { cache = j; cacheHead = j.epoch + ':' + j.events.length; storage.setItem(key, JSON.stringify(j)); storage.setItem(key + ':head', cacheHead); };
  return {
    kind: 'browser',
    async read(after) { const j = load(); return { epoch: j.epoch, events: j.events.slice(after).map(clone) }; },
    async append(list, ep) {
      const j = load();
      if (ep !== j.epoch) return { ok: false };
      if (!list.length) return { ok: true };
      if (!follows(list, j.events[j.events.length - 1])) return { ok: false };
      j.events = j.events.concat(list.map(clone)); save(j);
      return { ok: true };
    },
    async redact(match) {
      const j = load(); let n = 0;
      j.events = j.events.map((e) => { if (e.pii != null && match(e)) { n++; return stripPii(e); } return e; });
      if (n) save(j);
      return n;
    },
    async reset() { const epoch = 'b' + Date.now().toString(36); save({ epoch, events: [] }); return epoch; },
    async secret(name, make) { const k = key + ':secret:' + name; let v = storage.getItem(k); if (!v) { v = make(); storage.setItem(k, v); } return v; }
  };
}
