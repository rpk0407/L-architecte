// Special hours (Équipe › Disponibilités): another start or end for a few days, then the barber's week comes back by
// itself. Ali and Ben work 9:00 to 18:30, Ali with a break from 13:00 to 13:30 on Tuesdays; the salon is closed Mondays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { salon, rejects } from '../helpers.js';
import { freeSlots, staffIntervals } from '../../server/domain/availability.js';
import { createAppointment } from '../../server/commands/agenda.js';
import { addSpecialHours, removeSpecialHours, updateStaff } from '../../server/commands/team.js';
import { localParts } from '../../shared/dates.js';

// Tuesday 22 December 2026, 10:00
const open = () => salon({ day: '2026-12-22', hour: 10 });
const TUE = '2026-12-22', WED = '2026-12-23', THU = '2026-12-24', NEXT_TUE = '2026-12-29', NEXT_MON = '2026-12-28';
const lastStart = (t, day, staffId) => freeSlots(t.engine.state, { day, dur: 30, serviceIds: [t.ids.cut], staffId, now: t.clock.now, local: localParts(t.clock.now) }).map((x) => x.m).at(-1);
const hours = (t, day, name = 'Ali') => staffIntervals(t.engine.state, t.ids[name], day);

test('an earlier end holds for its dates only, breaks kept, and the usual week comes back by itself', async () => {
  const t = await open();
  const r = await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: THU, startMin: 540, endMin: 1080 }, t.asOwner());
  assert.equal(r.days, 2);
  assert.equal(r.stranded, 0);
  assert.deepEqual(hours(t, WED), [[540, 1080]]);
  assert.equal(lastStart(t, WED, t.ids.Ali), 1050, 'last cut at 17:30');
  assert.deepEqual(hours(t, THU), [[540, 1080]]);
  assert.deepEqual(hours(t, '2026-12-25'), [[540, 1110]], 'the day after: his week again');
  assert.deepEqual(hours(t, WED, 'Ben'), [[540, 1110]], 'only him');
  // a Tuesday has a break: it stays
  await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: NEXT_TUE, to: NEXT_TUE, startMin: 600, endMin: 1050 }, t.asOwner());
  assert.deepEqual(hours(t, NEXT_TUE), [[600, 780], [810, 1050]]);
});

test('over a period his day off stays off; one single day posted is worked', async () => {
  const t = await open();
  await t.engine.run(updateStaff, { id: t.ids.Ali, patch: { schedule: { ...t.engine.state.staff.get(t.ids.Ali).schedule, 3: [] } } }, t.asOwner());
  await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: TUE, to: THU, startMin: 540, endMin: 1020 }, t.asOwner());
  assert.deepEqual(hours(t, WED), [], 'still off');
  await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: WED, startMin: 540, endMin: 1020 }, t.asOwner());
  assert.deepEqual(hours(t, WED), [[540, 1020]], 'he comes in that day');
  assert.deepEqual(hours(t, THU), [[540, 1020]], 'the rest of the period is unchanged');
});

test('a later end than usual works, inside the salon’s hours; a closed day is refused', async () => {
  const t = await open();
  await t.engine.run(updateStaff, { id: t.ids.Ali, patch: { schedule: { 3: [[660, 900]] } } }, t.asOwner());
  await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: WED, startMin: 540, endMin: 1200 }, t.asOwner());
  assert.deepEqual(hours(t, WED), [[540, 1110]], 'never past the salon’s closing');
  await rejects(t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: NEXT_MON, to: NEXT_MON, startMin: 540, endMin: 1080 }, t.asOwner()), 'closed');
});

test('a new period replaces what it covers; removing one brings the usual hours back', async () => {
  const t = await open();
  const a = await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: WED, startMin: 540, endMin: 900 }, t.asOwner());
  const b = await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: THU, startMin: 540, endMin: 1080 }, t.asOwner());
  assert.deepEqual(t.engine.state.staff.get(t.ids.Ali).special.map((x) => x.id), [b.id]);
  await rejects(t.engine.run(removeSpecialHours, { staffId: t.ids.Ali, id: a.id }, t.asOwner()), 'not_found');
  await t.engine.run(removeSpecialHours, { staffId: t.ids.Ali, id: b.id }, t.asOwner());
  assert.deepEqual(hours(t, WED), [[540, 1110]]);
});

test('appointments already taken outside the new hours are counted, never moved', async () => {
  const t = await open();
  await t.engine.run(createAppointment, { clientId: t.ids.yanis, serviceIds: [t.ids.cut], staffId: t.ids.Ali, day: WED, start: 1080 }, t.asOwner());
  const r = await t.engine.run(addSpecialHours, { staffId: t.ids.Ali, from: WED, to: WED, startMin: 540, endMin: 1050 }, t.asOwner());
  assert.equal(r.stranded, 1);
  assert.equal([...t.engine.state.appts.values()][0].start, 1080);
});

test('only whoever runs the team sets them; past dates and upside-down hours are refused', async () => {
  const t = await open();
  const x = { staffId: t.ids.Ali, from: WED, to: WED, startMin: 540, endMin: 1020 };
  await rejects(t.engine.run(addSpecialHours, x, t.asStaff('Ali')), 'forbidden');
  await rejects(t.engine.run(addSpecialHours, { ...x, from: '2026-12-15', to: '2026-12-16' }, t.asOwner()), 'invalid');
  await rejects(t.engine.run(addSpecialHours, { ...x, startMin: 1020, endMin: 540 }, t.asOwner()), 'invalid');
  await rejects(t.engine.run(addSpecialHours, { ...x, to: TUE }, t.asOwner()), 'invalid');
});
