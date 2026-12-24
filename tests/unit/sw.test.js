// public/sw.js run for real against a stand-in worker scope: what a tap on an alert opens, and what the cache keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ORIGIN = 'https://salon.test';
const code = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

function worker({ windows = [], cached = [] } = {}) {
  const on = {}, opened = [], shown = [], keys = cached.map((p) => ({ url: ORIGIN + p })), deleted = [];
  const cache = { keys: async () => [...keys], put: async (r) => { keys.push({ url: ORIGIN + new URL(r.url || r, ORIGIN).pathname }); }, delete: async (r) => { deleted.push(new URL(r.url).pathname); keys.splice(keys.indexOf(r), 1); } };
  const self = {
    location: { origin: ORIGIN }, addEventListener: (k, fn) => { on[k] = fn; },
    clients: { matchAll: async () => windows, openWindow: async (u) => { opened.push(u); }, claim: async () => {} },
    registration: { showNotification: async (title, o) => { shown.push({ title, ...o }); } }, skipWaiting: async () => {}
  };
  runInNewContext(code, { self, URL, Response, Promise, MessageChannel, setTimeout, clearTimeout, caches: { open: async () => cache, match: async () => undefined, keys: async () => [] }, fetch: async () => new Response('x', { status: 200 }) });
  const fire = async (kind, e) => { let wait; on[kind]({ ...e, waitUntil: (p) => { wait = p; }, respondWith: (p) => { wait = p; } }); return wait; };
  const tap = (url) => fire('notificationclick', { notification: { close() {}, data: { url } } });
  return { fire, tap, opened, shown, keys, deleted };
}
/** A window of the site; `answers`: it is the Comptoir signed in, which takes the address itself. */
function win(path, answers = false) {
  const w = { url: ORIGIN + path, got: [], went: [], focus: async () => w, navigate: async (u) => { w.went.push(u); return w; }, postMessage: (m, [port]) => { w.got.push(m.url); if (answers) port.postMessage('ok'); } };
  return w;
}

test('a push shows its words; a push without words still shows something', async () => {
  const w = worker();
  await w.fire('push', { data: { json: () => ({ title: 'Demain à 10:00', body: 'Coupe', tag: 'rdv-1', url: '/r/abc' }) } });
  await w.fire('push', { data: null });
  assert.deepEqual(w.shown.map((n) => [n.title, n.data.url]), [['Demain à 10:00', '/r/abc'], ['L’Architecte', '/app']]);
});

test('a client’s alert never takes over the Comptoir, nor the reverse', async () => {
  const till = win('/comptoir/caisse', true), site = win('/app');
  const w = worker({ windows: [till, site] });
  await w.tap('/r/abc');
  assert.deepEqual([site.went, till.went, till.got], [[ORIGIN + '/r/abc'], [], []]);
  await w.tap('/comptoir/agenda?day=2026-11-05&rdv=ap_1');
  assert.deepEqual(till.got, ['/comptoir/agenda?day=2026-11-05&rdv=ap_1'], 'the open Comptoir is asked');
  assert.deepEqual(till.went, [], 'and is not reloaded');
  assert.equal(w.opened.length, 0);
});

test('a Comptoir that does not answer is sent there; with no window of that side one is opened', async () => {
  const locked = win('/comptoir', false);
  const w = worker({ windows: [locked] });
  await w.tap('/comptoir/agenda?day=2026-11-05');
  assert.deepEqual(locked.went, [ORIGIN + '/comptoir/agenda?day=2026-11-05']);
  await w.tap('https://elsewhere.example/r/abc');
  assert.deepEqual(w.opened, [ORIGIN + '/r/abc'], 'only ever the salon’s own site');
});

test('tidying the cache drops old hashed files, never what the offline page needs', async () => {
  const cached = ['/offline.html', '/app-icon-192.png', '/fonts/a.woff2', ...Array.from({ length: 90 }, (_, i) => '/assets/' + i + '.js')];
  const w = worker({ cached });
  await w.fire('fetch', { request: { method: 'GET', url: ORIGIN + '/assets/new.js', mode: 'cors' } });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(w.deleted, ['/assets/0.js']);
});
