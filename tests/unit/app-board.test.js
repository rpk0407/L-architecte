// What the app's home works out (web/src/app/board.ts): open or closed, who is free next, and the booking links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barberSlug, board, bookHref, countdown, freeTimes, intervals, status as raw } from '../../web/src/app/board.ts';

// times carry a non-breaking space (shared/dates.js fmtTime)
const status = (...a) => { const s = raw(...a); return { ...s, text: s.text.replace(/\s/g, ' ') }; };

const week = { 2: [[540, 1080]], 3: [[540, 1080]], 4: [[540, 1080]], 5: [[540, 1080]], 6: [[540, 1080]] };
const salon = { hours: week, closures: [{ from: '2026-12-25', to: '2026-12-25' }], openings: [{ day: '2026-12-21', intervals: [[600, 960]] }] };

test('open or closed, with the closures and the exceptional openings', () => {
  assert.deepEqual(status(salon, '2026-12-22', 600), { open: true, text: 'Ouvert jusqu’à 18 h' });
  assert.deepEqual(status(salon, '2026-12-22', 480), { open: false, text: 'Ouvre à 9 h' });
  // Tuesday evening: Wednesday
  assert.deepEqual(status(salon, '2026-12-22', 1100), { open: false, text: 'Ouvre demain à 9 h' });
  // Saturday evening: Sunday and Monday are closed
  assert.deepEqual(status(salon, '2026-12-19', 1100), { open: false, text: 'Ouvre lundi à 10 h' });
  assert.deepEqual(intervals(salon, '2026-12-25'), []);
  assert.deepEqual(status(salon, '2026-12-24', 1100), { open: false, text: 'Ouvre samedi à 9 h' });
});

test('each barber’s next free time: soonest first, nothing past, the absent and the full last', () => {
  const barbers = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C', away: {} }, { id: 'd', name: 'D' }];
  // bits: a=1, b=2, c=4, d=8
  const av = { staff: ['a', 'b', 'c', 'd'], sets: [{ services: ['cl'], dur: 30, days: [
    { day: '2026-12-21', slots: [[600, 0, 15]] },
    { day: '2026-12-22', slots: [[600, 0, 1], [840, 0, 6], [900, 0, 1]] },
    { day: '2026-12-23', slots: [[540, 0, 2]] }
  ] }] };
  const rows = board(barbers, av, 'cl', { day: '2026-12-22', min: 700 });
  assert.deepEqual(rows.map((r) => [r.barber.id, r.next && r.next.day + ' ' + r.next.m]), [
    ['b', '2026-12-22 840'], ['a', '2026-12-22 900'], ['c', null], ['d', null]
  ]);
  assert.deepEqual(board(barbers, null, 'cl', { day: '2026-12-22', min: 700 }).map((r) => r.next), [null, null, null, null]);
});

test('a booking link names the barber and the service as the site reads them', () => {
  assert.equal(barberSlug('Le Soldat'), 'soldat');
  assert.equal(barberSlug('💈’Architecte'), 'architecte');
  assert.equal(bookHref(), '/?reserver&app');
  assert.equal(bookHref({ barber: { name: 'Le Soldat' }, service: { id: 'x1', slug: 'cl' } }), '/?reserver&app&barbier=soldat&prestation=cl');
});

test('how long until the chair', () => {
  assert.equal(countdown('2026-12-22', 840, '2026-12-22', 795), 'dans 45 min');
  assert.equal(countdown('2026-12-22', 900, '2026-12-22', 750), 'dans 2 h 30');
  assert.equal(countdown('2026-12-22', 840, '2026-12-22', 850), 'maintenant');
  assert.equal(countdown('2026-12-23', 840, '2026-12-22', 850), 'demain');
  assert.equal(countdown('2026-12-29', 840, '2026-12-22', 850), 'dans 7 jours');
});

test('a barber’s free times: the first days that have some, nothing already past; a time goes into the link with barber and service only', () => {
  const av = { staff: ['a', 'b'], sets: [{ services: ['x1'], dur: 30, days: [
    { day: '2026-03-02', slots: [[540, 0, 1], [600, 0, 3]] },
    { day: '2026-03-03', slots: [[540, 0, 2]] },
    { day: '2026-03-04', slots: [[600, 0, 1]] },
    { day: '2026-03-05', slots: [[600, 0, 1]] }
  ] }] };
  assert.deepEqual(freeTimes(av, 'a', 'x1', { day: '2026-03-02', min: 560 }), [{ day: '2026-03-02', times: [600] }, { day: '2026-03-04', times: [600] }]);
  assert.deepEqual(freeTimes(av, 'nobody', 'x1', { day: '2026-03-02', min: 0 }), []);
  assert.equal(bookHref({ barber: { name: 'JKut' }, service: { id: 'x1', slug: 'cl' }, slot: { day: '2026-03-02', m: 600 } }), '/?reserver&app&barbier=jkut&prestation=cl&jour=2026-03-02&heure=600');
  assert.equal(bookHref({ slot: { day: '2026-03-02', m: 600 } }), '/?reserver&app');
});
