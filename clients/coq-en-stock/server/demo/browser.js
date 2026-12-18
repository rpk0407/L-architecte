// @ts-check
// The demonstration: the real engine, the real rules and the real API, running inside the page with the journal kept in
// the browser. Nothing leaves the device and nothing is sent. The site and the Comptoir opened in two tabs share it.
// Built into site/js/moteur-demo.js by scripts/build-demo.mjs.
import { browserStore } from '../store/browser.js';
import { buildRuntime } from '../http/runtime.js';
import { sha256 } from '../lib/util.js';
import { localParts } from '../lib/time.js';

// the demonstration's codes are printed on its own sign-in screen: hashing them at full cost would protect nothing
const secrets = {
  hash: async (plain) => 'demo$' + sha256('coq:' + plain), verify: async (plain, stored) => !!stored && stored === 'demo$' + sha256('coq:' + plain),
  passwordProblem: (p) => (String(p).length < 8 ? 'Au moins 8 caractères.' : null), pinProblem: (p) => (/^\d{4,6}$/.test(String(p)) ? null : 'Le code fait 4 à 6 chiffres.')
};
// the key carries the shape of the shop: a browser that kept an older demonstration starts a fresh one
const KEY = 'coq-demo-2';
let rtP = null;

/** @param {{ origin: string, offset?: number }} o offset: milliseconds added to the clock (?heure=11:40) */
export function start(o) {
  if (!rtP) {
    rtP = (async () => {
      const clock = () => Date.now() + (o.offset || 0), store = browserStore(KEY), today = localParts(clock()).day;
      // a new day starts a new demonstration: yesterday's "day in progress" would be stale
      if (localStorage.getItem(KEY + ':day') !== today) { await store.reset(); localStorage.setItem(KEY + ':day', today); }
      const rt = await buildRuntime({ store, mode: 'demo', secrets, origin: o.origin, clock, secureCookies: false, inPage: true });
      setInterval(() => { rt.kick(); }, 30000);
      return rt;
    })();
  }
  return rtP;
}
const jarKey = KEY + ':jar';
function jar() { try { return JSON.parse(sessionStorage.getItem(jarKey) || '{}'); } catch { return {}; } }

/** One API call, answered in the page. Same shape as fetch's: { status, headers, body }. */
export async function request(method, path, body, headers = {}) {
  const rt = await rtP, cookies = jar();
  const req = new Request('http://coq.demo/api' + path, { method, headers: { 'content-type': 'application/json', 'x-cookie': Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...headers }, body: body == null || method === 'GET' ? undefined : JSON.stringify(body) });
  const res = await rt.app.handle(req);
  const set = res.headers.get('x-set-cookie');
  if (set) { const [pair, ...attrs] = set.split('; '), i = pair.indexOf('='); if (attrs.includes('Max-Age=0') || !pair.slice(i + 1)) delete cookies[pair.slice(0, i)]; else cookies[pair.slice(0, i)] = pair.slice(i + 1); sessionStorage.setItem(jarKey, JSON.stringify(cookies)); }
  return res;
}
export async function reset() { const rt = await rtP; await rt.reseed(); sessionStorage.removeItem(jarKey); }
