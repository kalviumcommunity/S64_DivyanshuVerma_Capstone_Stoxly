import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rollAlong } from './roll.js';

test('on a flat line the coin sits one radius up and turns once per circumference', () => {
  const at = rollAlong([[0, 5], [100, 5]], 10);
  assert.equal(at(0).y, 15);
  assert.equal(at(0.5).x, 50);
  assert.ok(Math.abs(at(1).turn + 10) < 1e-9); // 100 px over a radius of 10 is 10 radians, clockwise
});

test('the coin never sinks into the line, not even in a sharp valley', () => {
  const line = [[0, 100], [50, 0], [100, 100]], at = rollAlong(line, 20);
  const { x, y } = at(0.5);
  for (let px = 0; px <= 100; px++) {
    const gap = Math.hypot(px - x, Math.abs(px - 50) * 2 - y);
    assert.ok(gap > 19.5, `the line comes within ${gap} of the centre at x=${px}`);
  }
});
