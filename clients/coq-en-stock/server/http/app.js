// @ts-check
// The whole API, on the Web standard Request/Response: the same code answers on a Node server, in a Vercel Function,
// and inside the page for the demonstration.
//
//   /api/public/*   the site and the client's own page: no account
//   /api/auth/*     signing in: a manager's e-mail and password, or a PIN on a device of the shop
//   /api/v1/*       the Comptoir: every route names the cap it needs, checked here whatever the screen shows
//   /api/cron/tick  the background steps, for the hours when nobody has a page open
import { router, json, errorResponse, readJson, parseCookies, cookie, clientIp, sameOrigin, guard, failureGuard, HttpError } from './kit.js';
import { fail } from '../core/engine.js';
import * as V from '../lib/validate.js';
import { safeEqual, sha256, fold, fmtPhone } from '../lib/util.js';
import { localParts, addDays } from '../lib/time.js';
import { capsOf, can } from '../domain/permissions.js';
import { defaultSettings, defaultCatalog, PAYMENTS, CATEGORIES } from '../domain/defaults.js';
import * as VW from '../domain/views.js';
import { report, reportCsv } from '../domain/report.js';
import { publicEvent } from '../core/journal.js';
import * as O from '../commands/orders.js';
import * as B from '../commands/broche.js';
import * as SH from '../commands/shop.js';
import * as T from '../commands/team.js';
import * as P from '../commands/people.js';
import { SESSION_COOKIE, DEVICE_COOKIE, PWD_LIFE, PIN_LIFE, signSession, readSession, liveSession, deviceOf } from '../auth/session.js';

const { str, int, bool, oneOf, day, id, arr, opt, map, obj, minute, ranges } = V;
const lines = arr(obj({ k: id(), q: int({ min: 1, max: 99 }) }), { min: 1, max: 30 });
const person = { name: str({ min: 1, max: 60 }), phone: opt(str({ max: 30 })), email: opt(str({ max: 190, lower: true })) };
const S = {
  slots: obj({ lines, exclude: opt(id()) }),
  order: obj({ lines, day: day(), slot: minute(), name: opt(str({ max: 60 })), phone: opt(str({ max: 30 })), email: opt(str({ max: 190, lower: true })), note: opt(str({ max: 300 })), cut: opt(oneOf(['entier', 'decoupe'])), source: opt(oneOf(['tel', 'comptoir'])), force: opt(bool()), tell: opt(bool()) }),
  move: obj({ day: day(), slot: minute() }),
  edit: obj({ day: opt(day()), slot: opt(minute()), lines: opt(lines), cut: opt(oneOf(['entier', 'decoupe'])), note: opt(str({ max: 300 })), staffNote: opt(str({ max: 300 })), force: opt(bool()), tell: opt(bool()) }),
  done: obj({ pay: opt(oneOf(PAYMENTS)) }),
  cancel: obj({ why: opt(str({ max: 140 })), tell: opt(bool()) }),
  revert: obj({ force: opt(bool()) }),
  seen: obj({ ids: arr(id(), { max: 200 }) }),
  delay: obj({ minutes: int({ min: 5, max: 90 }), within: int({ min: 15, max: 240 }) }),
  inquiry: obj({ ...person, kind: opt(str({ max: 20 })), date: opt(day()), guests: opt(int({ min: 1, max: 2000 })), budget: opt(int({ min: 0, max: 100000000 })), message: opt(str({ max: 1500 })),
    lines: opt(arr(obj({ k: id(), q: int({ min: 1, max: 500 }) }), { max: 120 })), time: opt(minute()), address: opt(str({ max: 200 })),
    trays: opt(arr(obj({ e: str({ min: 1, max: 80 }), p: str({ min: 1, max: 80 }), d: str({ min: 1, max: 80 }), b: str({ min: 1, max: 80 }), q: int({ min: 1, max: 500 }) }), { max: 60 })) }),
  inquiryStatus: obj({ status: oneOf(['new', 'quoted', 'accepted', 'deposit', 'done', 'declined', 'cancelled']), amount: opt(int({ min: 1, max: 100000000 })), deposit: opt(int({ min: 0, max: 100000000 })), text: opt(str({ max: 600 })), why: opt(str({ max: 140 })), date: opt(day()), guests: opt(int({ min: 1, max: 2000 })), tell: opt(bool()) }),
  note: obj({ note: str({ min: 1, max: 600 }) }),
  batch: obj({ day: opt(day()), start: opt(minute()), n: opt(int({ min: 1, max: 60 })) }),
  batchChange: obj({ day: opt(day()), start: opt(minute()), n: opt(int({ min: 1, max: 60 })), temp: opt(int({ min: 40, max: 110 })) }),
  counter: obj({ q: oneOf([-4, -2, -1, 1, 2, 4]) }),
  loss: obj({ q: int({ min: 1, max: 240 }), why: opt(str({ max: 140 })) }),
  carte: obj({ day: opt(day()), items: map(obj({ on: opt(bool()), price: opt(int({ min: 0, max: 100000 })), left: opt(int({ min: 0, max: 999 })) })) }),
  left: obj({ id: id(), left: int({ min: 0, max: 999 }) }),
  avail: obj({ on: bool(), day: opt(day()) }),
  item: obj({ id: opt(id()), name: opt(str({ min: 1, max: 80 })), price: opt(int({ min: 0, max: 100000 })), cat: opt(oneOf(CATEGORIES)), unit: opt(str({ max: 20 })), fixed: opt(bool()), orderable: opt(bool()), quarters: opt(int({ min: 0, max: 40 })),
    allergens: opt(arr(str({ max: 30 }), { max: 14 })), active: opt(bool()), order: opt(int({ min: 0, max: 999 })), from: V.clearable(day()), until: V.clearable(day()), notice: opt(int({ min: 0, max: 720 })),
    menu: opt(oneOf(['evenement'])), group: opt(str({ max: 60 })) }),
  pause: obj({ minutes: int({ min: 0, max: 1440 }), why: opt(str({ max: 80 })) }),
  exception: obj({ day: day(), closed: opt(bool()), hours: opt(ranges()), label: opt(str({ max: 60 })) }),
  settings: obj({
    shop: opt(obj({ name: opt(str({ min: 1, max: 60 })), address: opt(str({ max: 160 })), phone: opt(str({ max: 30 })), email: opt(str({ max: 190, lower: true })), url: opt(str({ max: 120, pattern: /^https?:\/\/[^\s]+$/ })) })),
    hours: opt(obj({ 0: opt(ranges()), 1: opt(ranges()), 2: opt(ranges()), 3: opt(ranges()), 4: opt(ranges()), 5: opt(ranges()), 6: opt(ranges()) })),
    holidays: opt(oneOf(['closed', 'open'])),
    orders: opt(obj({ online: opt(bool()), step: opt(oneOf([5, 10, 15, 20, 30])), firstAfterOpen: opt(int({ min: 0, max: 120 })), lastBeforeClose: opt(int({ min: 0, max: 120 })), lead: opt(int({ min: 0, max: 240 })), perSlot: opt(int({ min: 1, max: 50 })),
      daysAhead: opt(int({ min: 0, max: 30 })), maxPerLine: opt(int({ min: 1, max: 50 })), maxQuarters: opt(int({ min: 4, max: 400 })), confirmQuarters: opt(int({ min: 1, max: 400 })), confirmTotal: opt(int({ min: 100, max: 10000000 })),
      cancelUntil: opt(int({ min: 0, max: 1440 })), lateAfter: opt(int({ min: 5, max: 240 })), releaseAfter: opt(int({ min: 10, max: 600 })), blockAfterNoShows: opt(int({ min: 0, max: 20 })) })),
    broche: opt(obj({ cook: opt(int({ min: 20, max: 240 })), auto: opt(bool()), keep: opt(int({ min: 0, max: 720 })), walkin: opt(int({ min: 0, max: 30 })), batch: opt(int({ min: 1, max: 60 })), low: opt(int({ min: 0, max: 30 })),
      plan: opt(map(arr(arr(int({ min: 0, max: 1439 }), { min: 2, max: 2 }), { max: 12 }), { max: 7 })) })),
    carte: opt(obj({ remindAt: opt(minute()), usual: opt(map(arr(id(), { max: 40 }), { max: 7 })) })),
    messages: opt(obj({ on: opt(bool()), confirm: opt(bool()), ready: opt(bool()), reminder: opt(bool()), reminderAt: opt(minute()), quietFrom: opt(minute()), quietTo: opt(minute()), digest: opt(bool()), digestAt: opt(minute()) })),
    data: opt(obj({ keepMonths: opt(int({ min: 0, max: 120 })) })),
    traiteur: opt(obj({ on: opt(bool()), notice: opt(int({ min: 0, max: 336 })), delivery: opt(bool()),
      plateau: opt(obj({ on: opt(bool()), price: opt(int({ min: 100, max: 100000 })), includes: opt(str({ max: 120 })), entrees: opt(arr(str({ min: 1, max: 80 }), { max: 30 })), plats: opt(arr(str({ min: 1, max: 80 }), { max: 30 })),
        desserts: opt(arr(str({ min: 1, max: 80 }), { max: 30 })), boissons: opt(arr(str({ min: 1, max: 80 }), { max: 30 })) })) }))
  }),
  staff: obj({ ...person, role: oneOf(['gerant', 'responsable', 'equipe']), pin: opt(str({ max: 6 })), password: opt(str({ max: 200 })) }),
  staffChange: obj({ name: opt(str({ min: 1, max: 60 })), phone: opt(str({ max: 30 })), email: opt(str({ max: 190, lower: true })), role: opt(oneOf(['gerant', 'responsable', 'equipe'])), active: opt(bool()) }),
  login: obj({ email: str({ min: 3, max: 190, lower: true }), password: str({ min: 1, max: 200 }) }),
  pin: obj({ id: id(), pin: str({ min: 4, max: 6, pattern: /^\d+$/ }) }),
  setup: obj({ key: str({ min: 1, max: 200 }), name: str({ min: 1, max: 60 }), email: str({ min: 3, max: 190, lower: true }), password: str({ min: 1, max: 200 }), phone: opt(str({ max: 30 })) }),
  password: obj({ current: opt(str({ max: 200 })), next: str({ min: 1, max: 200 }) }),
  clientNote: obj({ note: V.clearable(str({ max: 600 })), name: opt(str({ max: 60 })), email: opt(str({ max: 190, lower: true })) }),
  clientFlag: obj({ blocked: opt(bool()), optin: opt(bool()), forgive: opt(bool()) }),
  dismiss: obj({ key: str({ min: 1, max: 80 }) }),
  device: obj({ label: opt(str({ max: 40 })) })
};

/** @param {any} rt the runtime (http/runtime.js) */
export function createApp(rt) {
  const r = router();
  const secure = rt.secureCookies !== false;
  const setCookie = (name, value, maxAge) => cookie(name, value, { maxAge, secure, sameSite: 'Lax' });
  /** The header that sets a cookie (and its copy a page can read, for the demonstration that runs inside one). */
  const withCookie = (name, value, maxAge) => { const v = setCookie(name, value, maxAge); return rt.inPage ? { 'set-cookie': v, 'x-set-cookie': v } : { 'set-cookie': v }; };
  const meFor = (c) => VW.bootstrap(c.s, c.staff, c.caps, c.now);

  /* ---------------- public: the site ---------------- */
  r.get('/public/ping', (c) => ({ coq: 1, mode: rt.mode, ready: !!c.s.settings }), { open: true });
  r.get('/public/vitrine', (c) => json(VW.vitrine(c.s, c.now), 200, { 'cache-control': 'public, max-age=0, s-maxage=5' }));
  r.post('/public/slots', (c) => { guard('slots:' + c.ip, 90, 60000); return { days: VW.slotsView(c.s, c.now, S.slots.parse(c.body).lines) }; });
  r.post('/public/orders', (c) => {
    guard('order:' + c.ip, 8, 600000, 'Beaucoup de commandes depuis cette connexion. Appelez-nous, on s’en occupe.');
    return c.run(O.place, S.order.parse({ ...c.body, source: undefined, force: undefined }), { client: true });
  });
  r.get('/public/orders/:token', (c) => { guard('look:' + c.ip, 60, 600000); const o = O.orderByToken(c.s, rt.linkSecret, c.params.token); return { order: VW.orderPublic(c.s, o, c.now), days: VW.slotsView(c.s, c.now, o.lines.map((l) => ({ k: l.k, q: l.q })), { exclude: o.id }) }; });
  r.post('/public/orders/:token/cancel', (c) => { guard('change:' + c.ip, 20, 600000); return c.run(O.clientCancel, { token: c.params.token }, { client: true }); });
  r.post('/public/orders/:token/move', (c) => { guard('change:' + c.ip, 20, 600000); return c.run(O.clientMove, { token: c.params.token, ...S.move.parse(c.body) }, { client: true }); });
  r.get('/public/traiteur', (c) => json(VW.traiteurView(c.s, c.now), 200, { 'cache-control': 'public, max-age=0, s-maxage=30' }));
  r.post('/public/inquiries', (c) => { guard('inquiry:' + c.ip, 4, 3600000, 'Vous nous avez déjà écrit. On vous répond très vite.'); return c.run(P.submitInquiry, S.inquiry.parse(c.body), { client: true }); });

  /* ---------------- signing in ---------------- */
  r.get('/auth/who', (c) => {
    const d = c.s.settings ? deviceOf(c.s, c.cookies[DEVICE_COOKIE]) : null;
    return { setup: !c.s.settings, mode: rt.mode, shop: c.s.settings ? c.s.settings.shop.name : 'Coq en Stock', signedIn: !!c.staff, device: d ? { id: d.id, label: d.label } : null,
      people: d ? [...c.s.staff.values()].filter((p) => p.active && p.pin).map((p) => ({ id: p.id, name: p.name })) : [], demo: rt.mode === 'demo' ? rt.demoHints || null : null };
  }, { open: true });
  r.post('/auth/setup', async (c) => {
    guard('setup:' + c.ip, 6, 600000);
    const i = S.setup.parse(c.body);
    if (!rt.setupKey || !safeEqual(sha256(i.key), sha256(rt.setupKey))) fail(403, 'key', 'Clé d’installation incorrecte.');
    const bad = rt.secrets.passwordProblem(i.password); if (bad) fail(400, 'password', bad);
    const out = await c.run(T.setup, { name: i.name, email: i.email, phone: i.phone, pwd: await rt.secrets.hash(i.password), settings: defaultSettings(), catalog: defaultCatalog() }, { system: true });
    return json({ ok: true }, 200, withCookie(SESSION_COOKIE, signSession(rt.sessionSecret, { uid: out.id, kind: 'pwd', iat: c.now, exp: c.now + PWD_LIFE }), PWD_LIFE / 1000));
  }, { open: true });
  r.post('/auth/login', async (c) => {
    const i = S.login.parse(c.body), g = failureGuard('login:' + c.ip + ':' + i.email, 8, 600000, 'Trop d’essais. Réessayez dans dix minutes.');
    const p = c.s.staff.get(c.s.byEmail.get(i.email));
    const ok = p && p.active && p.pwd ? await rt.secrets.verify(i.password, p.pwd) : await rt.secrets.verify(i.password, '');
    if (!ok) { g.fail(); fail(401, 'login', 'E-mail ou mot de passe incorrect.'); }
    g.done();
    return json({ ok: true }, 200, withCookie(SESSION_COOKIE, signSession(rt.sessionSecret, { uid: p.id, kind: 'pwd', iat: c.now, exp: c.now + PWD_LIFE }), PWD_LIFE / 1000));
  });
  r.post('/auth/pin', async (c) => {
    const i = S.pin.parse(c.body), d = deviceOf(c.s, c.cookies[DEVICE_COOKIE]);
    if (!d) fail(403, 'device', 'Le code se tape sur un poste de la boutique. Un gérant peut en ajouter un dans Réglages.');
    const g = failureGuard('pin:' + d.id + ':' + i.id, 5, 300000, 'Trop d’essais. Réessayez dans cinq minutes, ou demandez à un gérant.');
    const p = c.s.staff.get(i.id);
    const ok = p && p.active && p.pin ? await rt.secrets.verify(i.pin, p.pin) : false;
    if (!ok) { g.fail(); fail(401, 'pin', 'Code incorrect.'); }
    g.done();
    return json({ ok: true }, 200, withCookie(SESSION_COOKIE, signSession(rt.sessionSecret, { uid: p.id, did: d.id, kind: 'pin', iat: c.now, exp: c.now + PIN_LIFE }), PIN_LIFE / 1000));
  });
  r.post('/auth/logout', () => json({ ok: true }, 200, withCookie(SESSION_COOKIE, '', 0)), { open: true });

  /* ---------------- the Comptoir ---------------- */
  const v1 = (method, path, cap, fn) => r[method]('/v1' + path, fn, { cap });
  v1('get', '/bootstrap', 'board.read', meFor);
  v1('get', '/pulse', 'board.read', (c) => ({ v: c.s.version }));
  v1('get', '/board', 'board.read', (c) => VW.board(c.s, V.opt(day()).parse(c.q.get('day'), 'day') || localParts(c.now).day, c.now, c.caps));
  v1('post', '/slots', 'orders.write', (c) => { const i = S.slots.parse(c.body); return { days: VW.slotsView(c.s, c.now, i.lines, { staff: true, exclude: i.exclude || null }) }; });
  v1('post', '/orders', 'orders.write', (c) => c.run(O.place, S.order.parse(c.body)));
  v1('get', '/orders/search', 'board.read', (c) => {
    const q = fold(c.q.get('q') || ''), digits = q.replace(/\D/g, '').replace(/^0/, '');
    if (q.length < 2) return { orders: [] };
    const hit = [...c.s.orders.values()].filter((o) => fold(o.name).includes(q) || fold(o.code).includes(q) || (digits.length >= 4 && o.phone.includes(digits))).sort((a, b) => b.at - a.at).slice(0, 30);
    return { orders: hit.map((o) => ({ id: o.id, code: o.code, day: o.day, slot: o.slot, name: o.name, phone: fmtPhone(o.phone), total: o.total, status: o.status })) };
  });
  v1('post', '/orders/seen', 'orders.write', (c) => c.run(O.seen, S.seen.parse(c.body)));
  v1('post', '/orders/delay', 'orders.write', (c) => c.run(O.delay, S.delay.parse(c.body)));
  v1('post', '/orders/:id/accept', 'orders.cancel', (c) => c.run(O.accept, { id: c.params.id }));
  v1('post', '/orders/:id/ready', 'orders.write', (c) => c.run(O.ready, { id: c.params.id }));
  v1('post', '/orders/:id/done', 'orders.write', (c) => c.run(O.done, { id: c.params.id, ...S.done.parse(c.body) }));
  v1('post', '/orders/:id/revert', 'orders.write', (c) => c.run(O.revert, { id: c.params.id, ...S.revert.parse(c.body) }));
  v1('post', '/orders/:id/cancel', 'orders.cancel', (c) => c.run(O.cancel, { id: c.params.id, ...S.cancel.parse(c.body) }));
  v1('post', '/orders/:id/noshow', 'orders.cancel', (c) => c.run(O.noshow, { id: c.params.id }));
  v1('post', '/orders/:id/edit', 'orders.write', (c) => c.run(O.edit, { id: c.params.id, ...S.edit.parse(c.body) }));

  v1('post', '/broche/batches', 'broche.write', (c) => c.run(B.add, S.batch.parse(c.body)));
  v1('post', '/broche/batches/:id/start', 'broche.write', (c) => c.run(B.start, { id: c.params.id }));
  v1('post', '/broche/batches/:id/out', 'broche.write', (c) => c.run(B.out, { id: c.params.id, temp: S.batchChange.parse(c.body).temp }));
  v1('post', '/broche/batches/:id/cancel', 'broche.write', (c) => c.run(B.cancel, { id: c.params.id, day: S.batchChange.parse(c.body).day }));
  v1('post', '/broche/batches/:id/change', 'broche.write', (c) => c.run(B.change, { id: c.params.id, ...S.batchChange.parse(c.body) }));
  v1('post', '/broche/counter', 'broche.write', (c) => c.run(B.counter, S.counter.parse(c.body)));
  v1('post', '/broche/loss', 'broche.write', (c) => c.run(B.loss, S.loss.parse(c.body)));

  v1('post', '/carte/publish', 'carte.write', (c) => c.run(SH.publishCarte, S.carte.parse(c.body)));
  v1('post', '/carte/left', 'carte.write', (c) => c.run(SH.setLeft, S.left.parse(c.body)));
  v1('post', '/items/:id/availability', 'carte.write', (c) => c.run(SH.availability, { id: c.params.id, ...S.avail.parse(c.body) }));
  v1('get', '/items', 'board.read', (c) => ({ items: [...c.s.items.values()].sort((a, b) => (a.order || 50) - (b.order || 50)) }));
  v1('post', '/items', 'catalog.write', (c) => c.run(SH.saveItem, S.item.parse(c.body)));

  v1('post', '/pause', 'orders.pause', (c) => c.run(SH.pause, S.pause.parse(c.body)));
  v1('post', '/exceptions', 'hours.write', (c) => c.run(SH.setException, S.exception.parse(c.body)));
  v1('del', '/exceptions/:day', 'hours.write', (c) => c.run(SH.removeException, { day: day().parse(c.params.day, 'day') }));
  v1('post', '/settings', 'settings.write', (c) => c.run(SH.changeSettings, { patch: S.settings.parse(c.body) }));
  v1('post', '/tasks/dismiss', 'board.read', (c) => c.run(SH.dismiss, S.dismiss.parse(c.body)));

  v1('get', '/clients', 'clients.read', (c) => ({ clients: VW.searchClients(c.s, c.q.get('q') || '') }));
  v1('get', '/clients/:id', 'clients.read', (c) => { const x = c.s.clients.get(c.params.id); if (!x) fail(404, 'not_found', 'Fiche introuvable.'); return { client: VW.clientView(c.s, x, true) }; });
  v1('post', '/clients/:id/note', 'clients.write', (c) => c.run(P.noteClient, { id: c.params.id, ...S.clientNote.parse(c.body) }));
  v1('post', '/clients/:id/flag', 'clients.write', (c) => c.run(P.flagClient, { id: c.params.id, ...S.clientFlag.parse(c.body) }));
  v1('del', '/clients/:id', 'clients.erase', (c) => c.run(P.eraseClient, { id: c.params.id }));

  v1('get', '/inquiries', 'inquiries.read', (c) => ({ inquiries: [...c.s.inquiries.values()].sort((a, b) => b.at - a.at).slice(0, 200).map(VW.inquiryView) }));
  v1('post', '/inquiries', 'inquiries.write', (c) => c.run(P.submitInquiry, S.inquiry.parse(c.body)));
  v1('post', '/inquiries/:id/status', 'inquiries.write', (c) => c.run(P.inquiryStatus, { id: c.params.id, ...S.inquiryStatus.parse(c.body) }));
  v1('post', '/inquiries/:id/note', 'inquiries.write', (c) => c.run(P.noteInquiry, { id: c.params.id, ...S.note.parse(c.body) }));

  const range = (c) => { const today = localParts(c.now).day, from = V.opt(day()).parse(c.q.get('from'), 'from') || addDays(today, -27), to = V.opt(day()).parse(c.q.get('to'), 'to') || today; if (from > to || addDays(from, 800) < to) fail(400, 'range', 'Période invalide.'); return [from, to]; };
  v1('get', '/report', 'figures.read', (c) => { const [from, to] = range(c); return report(c.s, from, to, { day: localParts(c.now).day, min: localParts(c.now).min }); });
  v1('get', '/report.csv', 'figures.read', (c) => { const [from, to] = range(c); const t = localParts(c.now); return new Response(reportCsv(report(c.s, from, to, { day: t.day, min: t.min })), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="coq-en-stock-${from}-${to}.csv"`, 'cache-control': 'no-store' } }); });
  v1('get', '/messages', 'messages.read', (c) => ({ provider: { sms: rt.sms.name, mail: rt.mail.name }, messages: [...c.s.outbox.values()].sort((a, b) => b.at - a.at).slice(0, 120).map(VW.messageView) }));

  v1('post', '/team', 'team.write', async (c) => {
    const i = S.staff.parse(c.body);
    if (i.pin) { const bad = rt.secrets.pinProblem(i.pin); if (bad) fail(400, 'pin', bad); }
    if (i.password) { const bad = rt.secrets.passwordProblem(i.password); if (bad) fail(400, 'password', bad); }
    return c.run(T.addStaff, { name: i.name, role: i.role, email: i.email, phone: i.phone, pin: i.pin ? await rt.secrets.hash(i.pin) : '', pwd: i.password ? await rt.secrets.hash(i.password) : '' });
  });
  v1('post', '/team/:id', 'board.read', (c) => c.run(T.changeStaff, { id: c.params.id, ...S.staffChange.parse(c.body) }));
  v1('post', '/team/:id/pin', 'board.read', async (c) => { const pin = str({ min: 4, max: 6 }).parse(c.body.pin, 'pin'), bad = rt.secrets.pinProblem(pin); if (bad) fail(400, 'pin', bad); return c.run(T.setSecret, { id: c.params.id, kind: 'pin', hash: await rt.secrets.hash(pin) }); });
  v1('post', '/team/:id/password', 'board.read', async (c) => {
    const i = S.password.parse(c.body), p = c.s.staff.get(c.params.id), self = p && p.id === c.staff.id;
    if (!p) fail(404, 'not_found', 'Personne introuvable.');
    if (self && p.pwd && !(await rt.secrets.verify(i.current || '', p.pwd))) fail(401, 'password', 'Mot de passe actuel incorrect.');
    const bad = rt.secrets.passwordProblem(i.next); if (bad) fail(400, 'password', bad);
    await c.run(T.setSecret, { id: p.id, kind: 'pwd', hash: await rt.secrets.hash(i.next) });
    // the change signs that person out everywhere; whoever made it for themselves stays in on this device
    return self ? json({ ok: true }, 200, withCookie(SESSION_COOKIE, signSession(rt.sessionSecret, { uid: p.id, kind: 'pwd', iat: rt.engine.now() + 1, exp: c.now + PWD_LIFE }), PWD_LIFE / 1000)) : { ok: true };
  });
  v1('post', '/team/:id/signout', 'board.read', (c) => c.run(T.signOutEverywhere, { id: c.params.id }));
  v1('post', '/devices', 'team.write', async (c) => { const out = await c.run(T.addDevice, S.device.parse(c.body)); return json({ ok: true, id: out.id }, 200, withCookie(DEVICE_COOKIE, out.token, 400 * 86400)); });
  v1('del', '/devices/:id', 'team.write', (c) => c.run(T.revokeDevice, { id: c.params.id }));

  v1('get', '/journal/verify', 'data.read', () => ({ ...rt.engine.verify(), store: rt.store.kind }));
  v1('get', '/journal/export', 'data.read', () => new Response(rt.engine.journal().map((e) => JSON.stringify(publicEvent(e))).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'content-disposition': 'attachment; filename="coq-en-stock-journal.ndjson"', 'cache-control': 'no-store' } }));

  /* ---------------- background ---------------- */
  const cron = async (c) => {
    if (rt.mode !== 'demo' && !(rt.cronSecret && safeEqual(c.req.headers.get('authorization') || '', 'Bearer ' + rt.cronSecret))) fail(401, 'cron', 'Non autorisé.');
    return (await rt.kick(true)) || { busy: true };
  };
  r.get('/cron/tick', cron, { open: true }); r.post('/cron/tick', cron, { open: true });
  r.post('/demo/reset', async () => { if (rt.mode !== 'demo' || !rt.reseed) fail(404, 'not_found', 'Introuvable.'); await rt.reseed(); return { ok: true }; }, { open: true });

  /** @param {Request} req */
  async function handle(req) {
    try {
      const url = new URL(req.url);
      const path = url.searchParams.get('route') != null && url.pathname.endsWith('/api/main') ? '/' + url.searchParams.get('route') : url.pathname.replace(/^\/api/, '');
      const m = r.match(req.method, path);
      if (!m) throw new HttpError(404, 'not_found', 'Introuvable.');
      if ('allowed' in m) throw new HttpError(405, 'method', 'Méthode non permise.');
      const write = req.method !== 'GET' && req.method !== 'HEAD';
      if (write && !sameOrigin(req, url)) throw new HttpError(403, 'origin', 'Requête refusée.');
      const body = await readJson(req);
      await rt.engine.sync();
      const s = rt.engine.state, now = rt.engine.now(), opt = m.route.opt || {};
      if (!s.settings && !opt.open) throw new HttpError(503, 'setup', 'La boutique n’est pas encore installée.');
      const cookies = parseCookies(req, !!rt.inPage);
      const sess = s.settings ? readSession(rt.sessionSecret, cookies[SESSION_COOKIE], now) : null;
      const staff = sess ? liveSession(s, sess, cookies[DEVICE_COOKIE]) : null;
      const caps = capsOf(staff);
      if (opt.cap) {
        if (!staff) throw new HttpError(401, 'signin', 'Connectez-vous.');
        if (!can(caps, opt.cap)) throw new HttpError(403, 'forbidden', 'Ce geste n’est pas ouvert à votre compte.');
      }
      const rid = (req.headers.get('x-request-id') || '').slice(0, 80).replace(/[^\w-]/g, '');
      const origin = rt.origin || (s.settings && s.settings.shop.url) || url.origin;
      const run = (handler, input, o = {}) => rt.engine.run(handler, input, {
        actor: o.system ? { t: 'system', id: 'setup' } : o.client || !staff ? { t: 'client', id: 'site' } : { t: 'staff', id: staff.id, n: staff.name },
        staff: o.client ? null : staff, caps: o.client ? new Set() : caps, origin, secret: rt.linkSecret, rid: rid || undefined
      });
      const out = await m.route.fn({ req, url, q: url.searchParams, params: m.params, body, s, now, staff, caps, cookies, ip: clientIp(req), run });
      if (write) {
        // a confirmation leaves with the answer, not a minute later; a slow provider never holds the page more than 2.5 s
        const leaving = rt.flush && rt.flush();
        if (leaving) await Promise.race([leaving, new Promise((ok) => setTimeout(ok, 2500))]);
      }
      if (write || path === '/v1/pulse' || path === '/public/vitrine') rt.kick();
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) { return errorResponse(e); }
  }
  return { handle, routes: r };
}
