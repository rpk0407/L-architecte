// @ts-check
// One JSON-lines file on disk: local development and a single small server. One process only.
import { readFileSync, appendFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { follows, clone, stripPii } from './memory.js';

/** @typedef {import('./memory.js').Store} Store */

/** @returns {Store} */
export function fileStore(path) {
  mkdirSync(dirname(path), { recursive: true });
  const secretsPath = path + '.secrets.json';
  const load = () => (existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  let events = load();
  let epoch = 'f' + (events[0] ? events[0].h.slice(0, 8) : 'empty');
  const rewrite = () => writeFileSync(path, events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : ''));
  return {
    kind: 'file',
    async read(after) { return { epoch, events: events.slice(after).map(clone) }; },
    async append(list, ep) {
      if (ep !== epoch) return { ok: false };
      if (!list.length) return { ok: true };
      if (!follows(list, events[events.length - 1])) return { ok: false };
      appendFileSync(path, list.map((e) => JSON.stringify(e)).join('\n') + '\n');
      events = events.concat(list.map(clone));
      return { ok: true };
    },
    async redact(match) {
      let n = 0;
      events = load().map((e) => { if (e.pii != null && match(e)) { n++; return stripPii(e); } return e; });
      if (n) rewrite();
      return n;
    },
    async reset() { events = []; rewrite(); epoch = 'f' + randomBytes(4).toString('hex'); return epoch; },
    async secret(name, make) {
      const all = existsSync(secretsPath) ? JSON.parse(readFileSync(secretsPath, 'utf8')) : {};
      if (!all[name]) { all[name] = make(); writeFileSync(secretsPath, JSON.stringify(all), { mode: 0o600 }); }
      return all[name];
    }
  };
}
