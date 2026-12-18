import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256, hmac, normPhone, canonical } from '../server/lib/util.js';
import { tsOf, localParts, holidays, addDays, isDay } from '../server/lib/time.js';
import { seal, verifyChain, GENESIS } from '../server/core/journal.js';
import { memoryStore } from '../server/store/memory.js';
import { fileStore } from '../server/store/file.js';
import { browserStore } from '../server/store/browser.js';
import { shop } from './helper.js';

test('sha256 and hmac agree with node:crypto on every block boundary', () => {
  for (let n = 0; n < 200; n++) {
    const t = 'é'.repeat(n % 5) + 'x'.repeat(n);
    assert.equal(sha256(t), createHash('sha256').update(t).digest('hex'));
    assert.equal(hmac('clé'.repeat(1 + (n % 40)), t), createHmac('sha256', 'clé'.repeat(1 + (n % 40))).update(t).digest('hex'));
  }
});
test('Paris time: both sides of the clock changes, and the holidays of a year', () => {
  assert.equal(tsOf('2026-07-01', 600), Date.UTC(2026, 6, 1, 8, 0));
  assert.equal(tsOf('2026-12-15', 600), Date.UTC(2026, 11, 15, 9, 0));
  for (const day of ['2026-03-29', '2026-10-25', '2027-03-28']) for (const m of [0, 240, 600, 1380]) { const p = localParts(tsOf(day, m)); assert.equal(p.day, day); assert.equal(p.min, m); }
  assert.deepEqual(Object.keys(holidays(2027)).sort(), ['2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-08', '2027-05-17', '2027-07-14', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25']);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.ok(isDay('2028-02-29')); assert.ok(!isDay('2027-02-29')); assert.ok(!isDay('2027-13-01'));
});
test('phone numbers', () => {
  assert.equal(normPhone('06 12 34 56 78'), '+33612345678'); assert.equal(normPhone('+33 6 12 34 56 78'), '+33612345678'); assert.equal(normPhone('0033612345678'), '+33612345678');
  assert.equal(normPhone('0612'), ''); assert.equal(normPhone('abc'), '');
});
test('the journal: a changed, removed or reordered event is found; erased personal data is not a break', () => {
  const meta = { at: 1, actor: { t: 'system', id: 't' }, id: (i) => 'e' + i };
  const ev = seal([{ type: 'a', data: { x: 1 } }, { type: 'b', data: { cid: 'c1' }, pii: { name: 'Camille' } }, { type: 'c', data: {} }], { version: 0, hash: GENESIS }, meta);
  assert.equal(verifyChain(ev).ok, true);
  assert.notEqual(ev[1].ph, sha256(canonical({ name: 'Camille' })), 'the hash of personal data is salted');
  const copy = () => JSON.parse(JSON.stringify(ev));
  let x = copy(); x[0].data.x = 2; assert.deepEqual([verifyChain(x).ok, verifyChain(x).brokenAt], [false, 1]);
  x = copy(); x.splice(1, 1); assert.equal(verifyChain(x).ok, false);
  x = copy(); x[1].pii.name = 'Autre'; assert.equal(verifyChain(x).reason, 'Données personnelles modifiées');
  x = copy(); delete x[1].pii; assert.equal(verifyChain(x).ok, true);
});
const fakeStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
for (const [name, make] of [['memory', () => memoryStore()], ['file', () => fileStore(join(mkdtempSync(join(tmpdir(), 'coq-')), 'journal.jsonl'))], ['browser', () => browserStore('t', fakeStorage())]]) {
  test(`store contract: ${name}`, async () => {
    const st = make(), meta = { at: 1, actor: { t: 'system', id: 't' }, id: (i) => 'e' + Math.random() };
    const { epoch } = await st.read(0);
    const a = seal([{ type: 'a', data: {} }, { type: 'b', data: { cid: 'c' }, pii: { name: 'N' } }], { version: 0, hash: GENESIS }, meta);
    assert.equal((await st.append(a, epoch)).ok, true);
    assert.equal((await st.append(a, epoch)).ok, false, 'the same versions twice');
    const late = seal([{ type: 'c', data: {} }], { version: 1, hash: a[0].h }, meta);
    assert.equal((await st.append(late, epoch)).ok, false, 'a write decided on an old state');
    const wrong = seal([{ type: 'c', data: {} }], { version: 2, hash: GENESIS }, meta);
    assert.equal((await st.append(wrong, epoch)).ok, false, 'right version, wrong chain');
    assert.equal((await st.append(seal([{ type: 'c', data: {} }], { version: 2, hash: a[1].h }, meta), 'other')).ok, false, 'another epoch');
    assert.equal((await st.read(0)).events.length, 2); assert.equal((await st.read(1)).events[0].type, 'b');
    assert.equal(await st.redact((e) => e.type === 'b'), 1);
    const after = (await st.read(0)).events; assert.equal(after[1].pii, undefined); assert.equal(verifyChain(after).ok, true);
    assert.equal(await st.secret('k', () => 'one'), 'one'); assert.equal(await st.secret('k', () => 'two'), 'one');
    assert.notEqual(await st.reset(), epoch); assert.equal((await st.read(0)).events.length, 0);
  });
}
test('two servers, one last chicken: exactly one order wins', async () => {
  const a = await shop({ settings: { broche: { plan: { 2: [[585, 1]] } } } });
  const { buildRuntime } = await import('../server/http/runtime.js'); const { secrets, browser } = await import('./helper.js');
  const rtB = await buildRuntime({ store: a.store, mode: 'production', secrets, clock: () => a.clock.now, secureCookies: false });
  const b = browser(rtB), body = { lines: [{ k: 'entier', q: 1 }], day: '2026-12-15', slot: 735, name: 'A', phone: '0612345678' };
  const [x, y] = await Promise.all([a.site.post('/public/orders', body), b.post('/public/orders', { ...body, name: 'B', phone: '0712345678' })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]);
  assert.equal([x, y].find((r) => r.status === 409).error.code, 'stock');
  await a.rt.engine.sync(true);
  assert.equal(a.rt.engine.verify().ok, true); assert.equal(a.s().orders.size, 1);
});
test('a client erased: the name leaves the journal and the store, the chain still verifies, the order stays', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'coq-')), path = join(dir, 'j.jsonl');
  const t = await shop({ store: fileStore(path) });
  const o = (await t.order()).j;
  await t.owner.post('/v1/orders/' + o.id + '/done', { pay: 'cb' });
  const cid = t.s().orders.get(o.id).cid;
  assert.match(readFileSync(path, 'utf8'), /Camille/);
  assert.equal((await t.owner.del('/v1/clients/' + cid)).status, 200);
  assert.doesNotMatch(readFileSync(path, 'utf8'), /Camille|33612345678/);
  assert.equal(t.rt.engine.verify().ok, true);
  assert.equal(t.s().orders.get(o.id).name, ''); assert.equal(t.s().orders.get(o.id).total, 1890); assert.equal(t.s().clients.size, 0);
  const again = (await t.order({ slot: 750 })).j, c2 = t.s().orders.get(again.id).cid;
  assert.equal((await t.owner.del('/v1/clients/' + c2)).error.code, 'open', 'not while an order is in progress');
});
