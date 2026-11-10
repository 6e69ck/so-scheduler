import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyEventToV2, legacyId, normalizeName } from './legacy-mapping.js';

process.env.TZ = 'America/Toronto';
const source = { _id: '507f1f77bcf86cd799439011', show: 'Legacy show', date: new Date('2026-07-01T00:00:00Z'), startTime: '14:00', endTime: '16:00', location: 'Toronto', notes: 'Private billing notes', staff: [' Alex ', 'alex'], neededPeople: 6, status: 'Confirmed' };
test('legacy calendar day and Toronto time map correctly across DST', () => {
  const event = legacyEventToV2(source, new Map([['alex', 'abcdef12']]));
  assert.equal(event.startsAt, '2026-07-01T18:00:00.000Z');
  assert.equal(event.endsAt, '2026-07-01T20:00:00.000Z');
  assert.deepEqual(event.goingUserIds, ['abcdef12']);
  assert.equal(event.description, '');
  assert.equal(event.sourceShowId, source._id);
  assert.equal(legacyEventToV2({ ...source, date: '2026-01-01', staff: [] }, new Map()).startsAt, '2026-01-01T19:00:00.000Z');
});
test('overnight legacy shows preserve positive duration and IDs are stable', () => {
  const event = legacyEventToV2({ ...source, startTime: '23:00', endTime: '01:00', staff: [] }, new Map());
  assert.equal(new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime(), 2 * 3600000);
  assert.match(legacyId('event', source._id), /^[0-9a-f]{8}$/);
  assert.equal(legacyId('event', source._id), legacyId('event', source._id));
  assert.equal(normalizeName(' Alex   Lee '), 'alex lee');
});
test('draft shows remain private and invalid records fail preflight', () => {
  assert.equal(legacyEventToV2({ ...source, status: 'Planning', staff: [] }, new Map()).status, 'draft');
  assert.throws(() => legacyEventToV2({ ...source, startTime: '25:70' }, new Map()), /Out-of-range/);
  assert.throws(() => legacyEventToV2(source, new Map()), /Unmapped/);
});
