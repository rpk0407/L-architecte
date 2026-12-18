// Messages leave on time, once, and say so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, sms } from './helper.js';
import { deliverDue } from '../server/http/scheduler.js';

test('a confirmation leaves with the answer, not at the next minute', async () => {
  const t = await shop(); t.live();
  const r = await t.order();
  assert.equal(r.status, 200);
  const [m] = sms(t);
  assert.deepEqual([m.kind, m.status, m.sim], ['confirm', 'sent', true], 'sent (simulated: no provider key) before the page got its answer');
});

test('two servers awake at once send a text once', async () => {
  const t = await shop();
  await t.order();
  let sends = 0;
  t.rt.sms = { sim: false, send: async () => { sends++; await new Promise((ok) => setTimeout(ok, 20)); } };
  const [a, b] = await Promise.all([deliverDue(t.rt), deliverDue(t.rt)]);
  assert.equal(sends, 1, 'the second sender finds the message claimed');
  assert.equal(a.sent + b.sent, 1);
  assert.equal(sms(t)[0].status, 'sent');
});

test('a sender that dies mid-way: the text is taken again two minutes later', async () => {
  const t = await shop();
  await t.order();
  t.rt.sms = { sim: false, send: () => new Promise(() => {}) }; // never answers
  deliverDue(t.rt); await new Promise((ok) => setTimeout(ok, 10));
  let sends = 0;
  t.rt.sms = { sim: false, send: async () => { sends++; } };
  await deliverDue(t.rt);
  assert.equal(sends, 0, 'still claimed by the first sender');
  t.plus(3);
  await deliverDue(t.rt);
  assert.equal(sends, 1);
  assert.equal(sms(t)[0].status, 'sent');
});

test('the words: one chicken, two chickens', async () => {
  const t = await shop();
  await t.order({ lines: [{ k: 'entier', q: 4 }] });
  const tasks = (await t.owner.get('/v1/board')).j.tasks;
  assert.match(JSON.stringify(tasks), /4 poulets/);
  assert.doesNotMatch(JSON.stringify(tasks), /poulet\(s\)/);
});
