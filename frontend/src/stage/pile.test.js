import test from 'node:test';
import assert from 'node:assert/strict';
import { createPile } from './pile.js';

const WIDTH = 1200;
function settle() {
  const pile = createPile(Array.from({ length: 40 }, (_, i) => 38 + (i % 5) * 5));
  pile.drop(WIDTH, 900);
  let steps = 0;
  while (pile.step(1 / 60, WIDTH) && steps < 3000) steps++;
  assert.ok(steps < 3000, 'never came to rest');
  return pile;
}

test('the coins come to rest in a low heap, on the floor and between the walls', () => {
  for (const { x, y, r } of settle().discs) {
    assert.ok(Math.abs(x) <= WIDTH / 2 - r + 1 && y >= r - 1 && y < 260, `${x}, ${y}`);
  }
});

test('a moving pointer wakes a heap at rest', () => {
  const { discs, step } = settle();
  const { x, y } = discs[0];
  assert.equal(step(1 / 60, WIDTH), false);
  assert.equal(step(1 / 60, WIDTH, { active: true, x: x - 30, y, vx: 9, vy: 0 }), true);
  assert.ok(discs[0].x > x);
});
