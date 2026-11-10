import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarSnapTarget } from '../src/lib/calendar-scroll.ts';

test('a short drag rebounds to the fully open calendar', () => {
  assert.equal(calendarSnapTarget(80, 300), 0);
  assert.equal(calendarSnapTarget(-20, 300), 0);
});
test('crossing the threshold collapses the whole calendar', () => {
  assert.equal(calendarSnapTarget(135, 300), 300);
  assert.equal(calendarSnapTarget(250, 300), 300);
});
test('scrolling through event cards remains unrestricted', () => {
  assert.equal(calendarSnapTarget(300, 300), null);
  assert.equal(calendarSnapTarget(900, 300), null);
});
test('the threshold follows the measured calendar height', () => {
  assert.equal(calendarSnapTarget(135, 350), 0);
  assert.equal(calendarSnapTarget(160, 350), 350);
  assert.equal(calendarSnapTarget(0, 0), null);
});
test('swiping up with velocity collapses even before threshold', () => {
  assert.equal(calendarSnapTarget(50, 300, -0.3), 300);
});
test('swiping down with velocity expands even after threshold', () => {
  assert.equal(calendarSnapTarget(250, 300, 0.3), 0);
});
