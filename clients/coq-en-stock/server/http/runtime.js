// @ts-check
// One runtime per server instance: the store, the engine, the providers, the secrets. Nothing here imports Node:
// http/node.js builds it for a server, demo/browser.js builds it inside the page.
import { createEngine } from '../core/engine.js';
import { newToken } from '../lib/util.js';
import { simulated } from '../messaging/providers.js';
import { makeKick } from './scheduler.js';
import { createApp } from './app.js';
import { seedDemo, DEMO_HINTS } from '../domain/seed.js';

/**
 * @param {{ store: import('../store/memory.js').Store, mode: 'demo'|'production', secrets: any, origin?: string, sessionSecret?: string, setupKey?: string,
 *   cronSecret?: string, sms?: any, mail?: any, clock?: () => number, secureCookies?: boolean, inPage?: boolean }} o
 */
export async function buildRuntime(o) {
  const engine = createEngine(o.store, { clock: o.clock, syncEveryMs: o.store.kind === 'browser' ? 0 : 1500 });
  /** @type {any} */
  const rt = {
    engine, store: o.store, mode: o.mode, origin: (o.origin || '').replace(/\/+$/, ''), secrets: o.secrets, setupKey: o.setupKey || '', cronSecret: o.cronSecret || '',
    sms: o.sms || simulated(), mail: o.mail || simulated(), secureCookies: o.secureCookies, inPage: !!o.inPage,
    linkSecret: await o.store.secret('link', newToken), sessionSecret: o.sessionSecret || (await o.store.secret('session', newToken))
  };
  await engine.sync(true);
  if (o.mode === 'demo') {
    rt.demoHints = DEMO_HINTS;
    rt.reseed = async () => { await engine.reset(); await seedDemo(rt); };
    if (!engine.state.settings) await seedDemo(rt);
  }
  rt.kick = makeKick(rt);
  rt.flush = rt.kick.flush;
  rt.app = createApp(rt);
  return rt;
}
