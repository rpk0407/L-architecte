// A shop for one test: in memory, with a clock the test moves. Every call goes through the real HTTP app.
import { memoryStore } from '../server/store/memory.js';
import { buildRuntime } from '../server/http/runtime.js';
import { sha256 } from '../server/lib/util.js';
import { tsOf } from '../server/lib/time.js';

export const secrets = {
  hash: async (p) => 'test$' + sha256(p), verify: async (p, stored) => !!stored && stored === 'test$' + sha256(p),
  passwordProblem: (p) => (String(p).length < 10 ? 'Au moins 10 caractères.' : null), pinProblem: (p) => (/^\d{4,6}$/.test(String(p)) ? null : 'Le code fait 4 à 6 chiffres.')
};
export const OWNER = { email: 'alex@test.fr', password: 'un-mot-de-passe-long' };
let n = 0;

/** A browser: its own cookies and address. */
export function browser(rt, ip = '10.' + ((++n >> 16) & 255) + '.' + ((n >> 8) & 255) + '.' + (n & 255)) {
  let jar = {};
  const call = async (method, path, body, headers = {}) => {
    const res = await rt.app.handle(new Request('http://coq.test/api' + path, { method, headers: { 'content-type': 'application/json', 'x-real-ip': ip, cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '), ...headers }, body: body == null ? undefined : JSON.stringify(body) }));
    for (const c of res.headers.getSetCookie()) { const [pair, ...attrs] = c.split('; '), i = pair.indexOf('='); if (attrs.includes('Max-Age=0')) delete jar[pair.slice(0, i)]; else jar[pair.slice(0, i)] = pair.slice(i + 1); }
    const text = await res.text(); let j; try { j = JSON.parse(text); } catch { j = text; }
    return { status: res.status, j, error: j && j.error ? j.error : null };
  };
  return { call, get: (p) => call('GET', p), post: (p, b = {}, h) => call('POST', p, b, h), del: (p) => call('DELETE', p), jar: () => jar, forget: () => { jar = {}; } };
}

/** An installed shop, Tuesday 15 December 2026 at 10h, with its owner signed in. `settings`: a patch applied at once. */
export async function shop({ day = '2026-12-15', min = 600, settings = null, store = memoryStore() } = {}) {
  const clock = { now: tsOf(day, min) };
  const rt = await buildRuntime({ store, mode: 'production', secrets, setupKey: 'clef-installation', cronSecret: 'cron', clock: () => clock.now, secureCookies: false, origin: 'https://coq.test' });
  // the background steps run only when a test asks: nothing moves behind its back
  const kick = rt.kick, flush = rt.flush; rt.kick = (force) => (force ? kick(true) : null); rt.flush = () => null;
  const owner = browser(rt);
  const r = await owner.post('/auth/setup', { key: 'clef-installation', name: 'alex', ...OWNER });
  if (r.status !== 200) throw new Error('setup failed: ' + JSON.stringify(r.j));
  if (settings) { const s = await owner.post('/v1/settings', settings); if (s.status !== 200) throw new Error('settings failed: ' + JSON.stringify(s.j)); }
  const site = browser(rt);
  return {
    rt, store, owner, site, clock, s: () => rt.engine.state,
    at(d, m) { clock.now = tsOf(d, m); }, plus(minutes) { clock.now += minutes * 60000; },
    tick: () => rt.kick(true),
    /** Let confirmations leave with the answer, as on a real server (off by default: tests read the queue). */
    live() { rt.flush = flush; },
    /** Place an order from the site; returns the raw answer. */
    order: (o = {}, who = browser(rt)) => who.post('/public/orders', { lines: [{ k: 'entier', q: 1 }], day, slot: 735, name: 'Camille', phone: '06 12 34 56 78', ...o, rid: undefined }, { 'x-request-id': o.rid || 'r' + Math.random().toString(36).slice(2) }),
    browser: (ip) => browser(rt, ip)
  };
}
/** The messages to clients, oldest first (the managers' morning summary aside). */
export const sms = (t) => [...t.s().outbox.values()].filter((m) => m.kind !== 'digest');
export const digests = (t) => [...t.s().outbox.values()].filter((m) => m.kind === 'digest');
