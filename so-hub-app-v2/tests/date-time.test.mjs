import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTorontoDateTime, torontoInput } from '../src/lib/date-time.ts';

test('Toronto event input is stored as a UTC ISO time across standard and daylight time', () => {
  assert.equal(parseTorontoDateTime('2026-01-15', '14:00'), '2026-01-15T19:00:00.000Z');
  assert.equal(parseTorontoDateTime('2026-07-15', '14:00'), '2026-07-15T18:00:00.000Z');
  assert.equal(torontoInput('2026-07-15T18:00:00.000Z'), '2026-07-15 14:00');
});
test('invalid and nonexistent local times are rejected before submit', () => {
  assert.equal(parseTorontoDateTime('2026-02-31', '14:00'), null);
  assert.equal(parseTorontoDateTime('2026-03-08', '02:30'), null);
  assert.equal(parseTorontoDateTime('2026-11-20', '25:00'), null);
});
