import test from 'node:test';
import assert from 'node:assert/strict';
import { lastSession, marketStatus, newYork } from './market.js';

const calendar = [
  { date: '2026-12-22', open: '09:30', close: '16:00' },
  { date: '2026-12-23', open: '09:30', close: '16:00' },
  { date: '2026-12-24', open: '09:30', close: '13:00' },
  { date: '2026-12-28', open: '09:30', close: '16:00' },
];
const status = (date, time) => marketStatus(calendar, { date, time });

test('tells New York time in winter and summer', () => {
  assert.deepEqual(newYork(new Date('2026-12-24T12:52:00Z')), { date: '2026-12-24', time: '07:52' });
  assert.deepEqual(newYork(new Date('2026-07-02T03:30:00Z')), { date: '2026-07-01', time: '23:30' });
});

test('a trading day before, during and after its hours, with an early close', () => {
  assert.deepEqual(status('2026-12-24', '07:52'), { open: false, text: 'The market opens at 09:30.' });
  assert.deepEqual(status('2026-12-24', '09:30'), { open: true, text: 'The market is open until 13:00.' });
  assert.deepEqual(status('2026-12-24', '13:00'), { open: false, text: 'The market is closed. It opens on Monday at 09:30.' });
});

test('holidays and weekends', () => {
  assert.equal(status('2026-12-25', '11:00').text, 'The market is closed for a holiday. It opens on Monday at 09:30.');
  assert.equal(status('2026-12-26', '11:00').text, 'The market is closed. It opens on Monday at 09:30.');
});

test('the day whose change is shown is the last one that opened', () => {
  assert.deepEqual(lastSession(calendar, { date: '2026-12-24', time: '07:52' }), { day: '2026-12-23', before: '2026-12-22' });
  assert.deepEqual(lastSession(calendar, { date: '2026-12-24', time: '10:00' }), { day: '2026-12-24', before: '2026-12-23' });
  assert.deepEqual(lastSession(calendar, { date: '2026-12-27', time: '10:00' }), { day: '2026-12-24', before: '2026-12-23' });
});
