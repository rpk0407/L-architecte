import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../server/store/memory.js';
import { buildRuntime } from '../server/http/runtime.js';
import { hashSecret, verifySecret, passwordProblem, pinProblem } from '../server/auth/password.js';
import { shop, browser, secrets, OWNER } from './helper.js';

const D = '2026-12-15';

test('before the installation nothing answers but the installation, and only with its key', async () => {
  const rt = await buildRuntime({ store: memoryStore(), mode: 'production', secrets, setupKey: 'clef', secureCookies: false }), b = browser(rt);
  assert.deepEqual((await b.get('/public/ping')).j, { coq: 1, mode: 'production', ready: false });
  assert.equal((await b.get('/public/vitrine')).status, 503); assert.equal((await b.get('/auth/who')).j.setup, true);
  assert.equal((await b.post('/auth/setup', { key: 'faux', name: 'A', ...OWNER })).error.code, 'key');
  assert.equal((await b.post('/auth/setup', { key: 'clef', name: 'A', email: OWNER.email, password: 'court' })).error.code, 'password');
  assert.equal((await b.post('/auth/setup', { key: 'clef', name: 'A', ...OWNER })).status, 200);
  assert.equal((await b.get('/v1/bootstrap')).j.me.role, 'gerant');
  assert.equal((await browser(rt).post('/auth/setup', { key: 'clef', name: 'B', email: 'b@test.fr', password: OWNER.password })).error.code, 'done');
});
test('signing in: wrong password, eight tries, then the door stays shut for that address', async () => {
  const t = await shop(), b = t.browser();
  assert.equal((await b.get('/v1/board')).status, 401);
  assert.equal((await b.post('/auth/login', { email: 'inconnu@test.fr', password: 'x' })).status, 401);
  for (let i = 0; i < 8; i++) assert.equal((await b.post('/auth/login', { email: OWNER.email, password: 'faux' + i })).status, 401);
  assert.equal((await b.post('/auth/login', OWNER)).status, 429);
  const c = t.browser(); assert.equal((await c.post('/auth/login', { email: 'ALEX@test.fr', password: OWNER.password })).status, 200);
  assert.equal((await c.get('/v1/board')).status, 200);
  assert.equal((await c.post('/auth/logout')).status, 200); assert.equal((await c.get('/v1/board')).status, 401);
});
test('a session cookie cannot be forged or kept past a password change', async () => {
  const t = await shop(), b = t.browser(); await b.post('/auth/login', OWNER);
  const good = b.jar().coq_s, [payload, sig] = good.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), uid: 'someone' })).toString('base64url') + '.' + sig;
  b.jar().coq_s = forged; assert.equal((await b.get('/v1/board')).status, 401);
  b.jar().coq_s = good; assert.equal((await b.get('/v1/board')).status, 200);
  const me = (await t.owner.get('/v1/bootstrap')).j.me.id;
  assert.equal((await t.owner.post('/v1/team/' + me + '/password', { current: 'faux', next: 'un-autre-mot-de-passe' })).status, 401);
  assert.equal((await t.owner.post('/v1/team/' + me + '/password', { current: OWNER.password, next: 'court' })).status, 400);
  t.plus(1); assert.equal((await t.owner.post('/v1/team/' + me + '/password', { current: OWNER.password, next: 'un-autre-mot-de-passe' })).status, 200);
  assert.equal((await b.get('/v1/board')).status, 401, 'the other device is out'); assert.equal((await t.owner.get('/v1/board')).status, 200, 'the one that changed it stays in');
  assert.equal((await t.browser().post('/auth/login', OWNER)).status, 401);
  t.plus(31 * 24 * 60); assert.equal((await t.owner.get('/v1/board')).status, 401, '30 days');
});
test('the team signs in with a PIN, only on a device of the shop, and does only what its role opens', async () => {
  const t = await shop(), tablet = t.browser();
  const lea = (await t.owner.post('/v1/team', { name: 'léa', role: 'equipe', pin: '2580' })).j.id;
  assert.equal((await t.owner.post('/v1/team', { name: 'Zoé', role: 'equipe', pin: '12' })).error.code, 'pin');
  assert.equal((await t.owner.post('/v1/team', { name: 'Zoé', role: 'responsable' })).error.code, 'email');
  assert.equal((await t.owner.post('/v1/team', { name: 'Zoé', role: 'responsable', email: OWNER.email })).error.code, 'email');
  assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '2580' })).error.code, 'device');
  assert.deepEqual((await tablet.get('/auth/who')).j.people, []);
  // the owner signs in on the tablet once and makes it a device of the shop
  await tablet.post('/auth/login', OWNER); const dev = await tablet.post('/v1/devices', { label: 'Tablette du comptoir' }); await tablet.post('/auth/logout');
  const who = (await tablet.get('/auth/who')).j; assert.deepEqual([who.device.label, who.people], ['Tablette du comptoir', [{ id: lea, name: 'Léa' }]]);
  assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '0000' })).status, 401);
  assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '2580' })).status, 200);
  const boot = (await tablet.get('/v1/bootstrap')).j; assert.deepEqual([boot.me.name, boot.me.role, boot.team.length, boot.settings.messages], ['Léa', 'equipe', 0, undefined]);
  const id = (await t.order()).j.id;
  assert.equal((await tablet.post('/v1/orders/' + id + '/ready')).status, 200); assert.equal((await tablet.post('/v1/broche/counter', { q: 4 })).status, 200);
  assert.equal((await tablet.get('/v1/board')).j.figures, null);
  for (const [m, p, body] of [['post', '/v1/settings', { orders: { perSlot: 50 } }], ['get', '/v1/report'], ['post', '/v1/team', { name: 'X', role: 'gerant', email: 'x@test.fr', password: 'un-mot-de-passe-long' }], ['post', '/v1/exceptions', { day: D, closed: true }],
    ['post', '/v1/items', { id: 'entier', price: 1 }], ['get', '/v1/journal/export'], ['get', '/v1/messages'], ['post', '/v1/team/' + lea, { role: 'gerant' }], ['post', '/v1/devices', {}]]) {
    const r = await tablet.call(m.toUpperCase(), p, body); assert.equal(r.status, 403, p + ' → ' + JSON.stringify(r.j));
  }
  assert.equal((await tablet.del('/v1/clients/' + [...t.s().clients.keys()][0])).status, 403);
  assert.equal((await tablet.post('/v1/team/' + lea + '/pin', { pin: '1379' })).status, 200, 'her own PIN');
  // the PIN session lives on that tablet only, for one working day, and dies with the device or the person
  const phone = t.browser(); phone.jar().coq_s = tablet.jar().coq_s; assert.equal((await phone.get('/v1/board')).status, 401);
  t.plus(15 * 60); assert.equal((await tablet.get('/v1/board')).status, 401); assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '1379' })).status, 200);
  assert.equal((await t.owner.del('/v1/devices/' + dev.j.id)).status, 200); assert.equal((await tablet.get('/v1/board')).status, 401);
  assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '1379' })).error.code, 'device');
});
test('five wrong PINs lock that person on that device for five minutes', async () => {
  const t = await shop(), tablet = t.browser();
  const lea = (await t.owner.post('/v1/team', { name: 'Léa', role: 'equipe', pin: '2580' })).j.id;
  await tablet.post('/auth/login', OWNER); await tablet.post('/v1/devices', {}); await tablet.post('/auth/logout');
  for (let i = 0; i < 5; i++) assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '111' + i })).status, 401);
  assert.equal((await tablet.post('/auth/pin', { id: lea, pin: '2580' })).status, 429);
});
test('someone who leaves is out at once; the shop always keeps a manager', async () => {
  const t = await shop(), q = t.browser();
  const quentin = (await t.owner.post('/v1/team', { name: 'Quentin', role: 'responsable', email: 'quentin@test.fr', password: 'un-mot-de-passe-long' })).j.id;
  assert.equal((await q.post('/auth/login', { email: 'quentin@test.fr', password: 'un-mot-de-passe-long' })).status, 200);
  assert.equal((await q.get('/v1/report')).status, 200); assert.equal((await q.post('/v1/settings', { orders: { perSlot: 9 } })).status, 403);
  const me = (await t.owner.get('/v1/bootstrap')).j.me.id;
  assert.equal((await t.owner.post('/v1/team/' + me, { role: 'equipe' })).error.code, 'last'); assert.equal((await t.owner.post('/v1/team/' + me, { active: false })).error.code, 'last');
  assert.equal((await t.owner.post('/v1/team/' + quentin, { active: false })).status, 200);
  assert.equal((await q.get('/v1/board')).status, 401); assert.equal((await q.post('/auth/login', { email: 'quentin@test.fr', password: 'un-mot-de-passe-long' })).status, 401);
});
test('a write from another site is refused; a price sent by the page is ignored; oversize bodies are refused', async () => {
  const t = await shop();
  const post = (headers, body = '{}') => t.rt.app.handle(new Request('http://coq.test/api/public/slots', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body }));
  assert.equal((await post({ origin: 'https://ailleurs.example' })).status, 403); assert.equal((await post({ 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await post({ origin: 'http://coq.test' }, JSON.stringify({ lines: [{ k: 'entier', q: 1 }] }))).status, 200);
  assert.equal((await post({}, JSON.stringify({ lines: [{ k: 'entier', q: 'deux' }] }))).status, 400);
  assert.equal((await post({}, '{"lines":')).status, 400); assert.equal((await post({ 'content-type': 'text/plain' }, 'x')).status, 415);
  assert.equal((await post({}, JSON.stringify({ lines: [], pad: 'x'.repeat(70000) }))).status, 413);
  assert.equal((await t.site.get('/public/rien')).status, 404); assert.equal((await t.site.call('PUT', '/public/slots', {})).status, 405);
  const o = await t.site.post('/public/orders', { lines: [{ k: 'entier', q: 1 }], day: D, slot: 735, name: 'Camille', phone: '0612345678', source: 'comptoir', force: true, total: 1 });
  assert.deepEqual([o.status, o.j.total, t.s().orders.get(o.j.id).source], [200, 1890, 'site'], 'the price is the server’s');
});
test('the site cannot pass for the counter: source and force are dropped', async () => {
  const t = await shop({ settings: { broche: { plan: { 2: [[585, 1]] } } } });
  await t.order();
  const r = await t.site.post('/public/orders', { lines: [{ k: 'entier', q: 1 }], day: D, slot: 735, name: 'Rusé', phone: '0711111111', source: 'comptoir', force: true });
  assert.equal(r.error.code, 'stock');
});
test('the cron door needs its secret; the journal exports without a secret in it', async () => {
  const t = await shop();
  assert.equal((await t.site.get('/cron/tick')).status, 401);
  assert.equal((await t.site.call('GET', '/cron/tick', null, { authorization: 'Bearer cron' })).status, 200);
  await t.order();
  const v = (await t.owner.get('/v1/journal/verify')).j; assert.deepEqual([v.ok, v.store], [true, 'memory']);
  const x = (await t.owner.get('/v1/journal/export')).j; assert.equal(typeof x, 'string');
  assert.equal(x.includes('test$'), false, 'no password hash leaves'); assert.match(x, /order\.placed/);
});
test('real passwords: scrypt, never the same hash twice, weak ones refused', async () => {
  const h = await hashSecret('un-mot-de-passe-long'), h2 = await hashSecret('un-mot-de-passe-long');
  assert.match(h, /^scrypt\$/); assert.notEqual(h, h2);
  assert.equal(await verifySecret('un-mot-de-passe-long', h), true); assert.equal(await verifySecret('un-mot-de-passe-lonG', h), false); assert.equal(await verifySecret('x', ''), false);
  assert.ok(passwordProblem('court')); assert.equal(passwordProblem('un-mot-de-passe-long'), null); assert.ok(pinProblem('1234')); assert.ok(pinProblem('12a4')); assert.equal(pinProblem('2580'), null);
});
