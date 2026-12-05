import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsPeriod, dailySeries } from '../lib/analytics.js';

test('analytics uses whole India calendar days and an equally long comparison period', () => {
  const period = analyticsPeriod('7', new Date('2026-12-05T18:45:00Z'));
  assert.equal(period.days, 7);
  assert.equal(period.start.toISOString(), '2026-11-29T18:30:00.000Z');
  assert.equal(period.end.toISOString(), '2026-12-06T18:30:00.000Z');
  assert.equal(period.start.getTime() - period.previousStart.getTime(), 7 * 86400000);
  assert.equal(analyticsPeriod('999', new Date('2026-12-05T00:00:00Z')).days, 30);
});

test('daily series fills empty dates without changing recorded totals', () => {
  const period = analyticsPeriod('7', new Date('2026-12-05T10:00:00Z'));
  const series = dailySeries(period.start, period.days, [{ day: '2026-12-03', orders: 2, value: 9000 }]);
  assert.equal(series.length, 7);
  assert.deepEqual(series.find(row => row.day === '2026-12-03'), { day: '2026-12-03', orders: 2, value: 9000 });
  assert.equal(series.filter(row => row.orders === 0).length, 6);
});
