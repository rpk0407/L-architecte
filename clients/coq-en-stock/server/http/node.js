// @ts-check
// The Node side: configuration from the environment, the store, and a small server for local runs
// (`npm start`: the site, the Comptoir and the API on one port).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryStore } from '../store/memory.js';
import { fileStore } from '../store/file.js';
import { buildRuntime } from './runtime.js';
import { hashSecret, verifySecret, verifyDummy, passwordProblem, pinProblem } from '../auth/password.js';
import { brevoSms, brevoMail } from '../messaging/providers.js';

const secrets = { hash: hashSecret, verify: (plain, stored) => (stored ? verifySecret(plain, stored) : verifyDummy(plain)), passwordProblem, pinProblem };

/** Everything configurable, read from the environment once (docs/exploitation.md lists every variable). */
export function readConfig(env = process.env) {
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL || '';
  return {
    mode: env.COQ_MODE === 'production' ? 'production' : 'demo',
    origin: (env.PUBLIC_URL || (vercel ? 'https://' + vercel : '')).replace(/\/+$/, ''),
    db: env.DATABASE_URL || env.POSTGRES_URL || '', dataFile: env.COQ_DATA_FILE || '',
    sessionSecret: env.SESSION_SECRET || '', setupKey: env.COQ_SETUP_KEY || '', cronSecret: env.CRON_SECRET || '',
    brevoKey: env.BREVO_API_KEY || '', smsSender: env.SMS_SENDER || 'CoqEnStock', mailFrom: env.EMAIL_FROM || '',
    secureCookies: env.COQ_INSECURE_COOKIES !== '1', fakeNow: env.COQ_MODE === 'production' ? '' : env.COQ_FAKE_NOW || ''
  };
}

let building = null;
/** The runtime of this instance, built on the first request. */
export function runtime(env = process.env) {
  if (!building) {
    building = (async () => {
      const cfg = readConfig(env);
      // production never runs on a store that forgets: no database, no file → it refuses to start rather than lose orders
      if (cfg.mode === 'production' && !cfg.db && !cfg.dataFile) throw new Error('COQ_MODE=production needs DATABASE_URL (or COQ_DATA_FILE on a single server).');
      const store = cfg.db ? (await import('../store/postgres.js')).postgresStore({ url: cfg.db }) : cfg.dataFile ? fileStore(cfg.dataFile) : memoryStore();
      const from = /^(.*)<([^>]+)>$/.exec(cfg.mailFrom);
      const offset = cfg.fakeNow ? Date.parse(cfg.fakeNow) - Date.now() : 0;
      return buildRuntime({
        store, mode: /** @type {any} */ (cfg.mode), secrets, origin: cfg.origin, sessionSecret: cfg.sessionSecret, setupKey: cfg.setupKey, cronSecret: cfg.cronSecret, secureCookies: cfg.secureCookies,
        clock: offset ? () => Date.now() + offset : undefined,
        sms: cfg.mode === 'production' && cfg.brevoKey ? brevoSms({ apiKey: cfg.brevoKey, sender: cfg.smsSender }) : undefined,
        mail: cfg.mode === 'production' && cfg.brevoKey && from ? brevoMail({ apiKey: cfg.brevoKey, from: { name: from[1].trim(), email: from[2].trim() } }) : undefined
      });
    })().catch((e) => { building = null; throw e; });
  }
  return building;
}
/** @param {Request} req */
export async function handle(req) {
  try { return (await runtime()).app.handle(req); }
  catch (e) { console.error('[coq] runtime failed:', e && e.message ? e.message : e); return new Response(JSON.stringify({ error: { code: 'server', message: 'Le service démarre mal. Réessayez dans un instant.' } }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' } }); }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

/** Local server: /api/* to the app, everything else from site/. */
export function serve(port = Number(process.env.PORT) || 3000) {
  const root = resolve(fileURLToPath(new URL('../../site', import.meta.url)));
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://' + (req.headers.host || 'localhost'));
    if (url.pathname.startsWith('/api/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      const out = await handle(new Request(url, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks) }));
      /** @type {Record<string, any>} */ const h = {}; out.headers.forEach((v, k) => { h[k] = v; });
      const sc = out.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
      res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (!p || p.endsWith('/') || p.endsWith('\\')) p += 'index.html';
    let file = join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
    try {
      let data;
      try { data = await readFile(file); } catch { file = join(root, p, 'index.html'); data = await readFile(file); }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(data);
    } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Introuvable'); }
  });
  // the server's own minute: reminders and releases happen even when no page is open
  const timer = setInterval(() => { runtime().then((rt) => rt.kick()).catch(() => {}); }, 60000); timer.unref();
  return new Promise((ok) => server.listen(port, () => ok(server)));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  serve().then((s) => console.log('[coq] http://localhost:' + /** @type {any} */ (s.address()).port + '  mode ' + readConfig().mode));
}
