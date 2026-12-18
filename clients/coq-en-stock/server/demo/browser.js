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
/** The browser's storage when it allows it; otherwise (embedded page, private window, storage full) the same thing kept
 *  in memory for this page: the demonstration still runs, it just starts again on the next page. */
function storageOr(kind) {
  const mem = new Map(); let real = null;
  try { real = globalThis[kind]; real.setItem('coq:essai', '1'); real.removeItem('coq:essai'); } catch { real = null; }
  return {
    getItem(k) { if (mem.has(k)) return mem.get(k); try { return real ? real.getItem(k) : null; } catch { return null; } },
    setItem(k, v) { v = String(v); if (real) { try { real.setItem(k, v); mem.delete(k); return; } catch { /* full: keep it here */ } } mem.set(k, v); },
    removeItem(k) { mem.delete(k); try { if (real) real.removeItem(k); } catch { /* nothing to remove */ } }
  };
}
const local = storageOr('localStorage'), session = storageOr('sessionStorage');
let rtP = null;

/** @param {{ origin: string, offset?: number }} o offset: milliseconds added to the clock (?heure=11:40) */
export function start(o) {
  if (!rtP) {
    rtP = (async () => {
      const clock = () => Date.now() + (o.offset || 0), store = browserStore(KEY, /** @type {any} */ (local)), today = localParts(clock()).day;
      // a new day starts a new demonstration: yesterday's "day in progress" would be stale
      if (local.getItem(KEY + ':day') !== today) { await store.reset(); local.setItem(KEY + ':day', today); }
      const rt = await buildRuntime({ store, mode: 'demo', secrets, origin: o.origin, clock, secureCookies: false, inPage: true });
      setInterval(() => { rt.kick(); }, 30000);
      return rt;
    })();
  }
  return rtP;
}
const jarKey = KEY + ':jar';
function jar() { try { return JSON.parse(session.getItem(jarKey) || '{}'); } catch { return {}; } }

/** One API call, answered in the page. Same shape as fetch's: { status, headers, body }. */
export async function request(method, path, body, headers = {}) {
  const rt = await rtP, cookies = jar();
  const req = new Request('http://coq.demo/api' + path, { method, headers: { 'content-type': 'application/json', 'x-cookie': Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...headers }, body: body == null || method === 'GET' ? undefined : JSON.stringify(body) });
  const res = await rt.app.handle(req);
  const set = res.headers.get('x-set-cookie');
  if (set) { const [pair, ...attrs] = set.split('; '), i = pair.indexOf('='); if (attrs.includes('Max-Age=0') || !pair.slice(i + 1)) delete cookies[pair.slice(0, i)]; else cookies[pair.slice(0, i)] = pair.slice(i + 1); session.setItem(jarKey, JSON.stringify(cookies)); }
  return res;
}
export async function reset() { const rt = await rtP; await rt.reseed(); session.removeItem(jarKey); }
