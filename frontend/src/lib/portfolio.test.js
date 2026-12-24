import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bySymbol, changeToday, coinWorth, inputDate, longDate, money, plainName, priceHolding, signedMoney, signedPercent, sumUp, wholeMoney,
} from './portfolio.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
const up = priceHolding({ symbol: 'AAPL', quantity: 10, closingPrice: 200, currentPrice: 250 });
const down = priceHolding({ symbol: 'NFLX', quantity: 2, closingPrice: 100, currentPrice: 60 });

test('prices a holding from what was paid and the last price', () => {
  assert.deepEqual([up.cost, up.value, up.gain, up.percent], [2000, 2500, 500, 25]);
  assert.deepEqual([down.gain, down.percent], [-80, -40]);
});

test('falls back to the purchase price until a quote arrives', () => {
  const waiting = priceHolding({ quantity: 3, closingPrice: 50, currentPrice: null });
  assert.deepEqual([waiting.price, waiting.gain, waiting.percent], [50, 0, 0]);
});

test('a purchase on a day the market was closed is never counted as profit', () => {
  const closed = priceHolding({ quantity: 1, closingPrice: 0, currentPrice: 300 });
  assert.deepEqual([closed.gain, closed.percent, closed.value], [0, 0, 300]);
  near(sumUp([up, closed]).gain, 500);
});

test('sums a portfolio, and an empty one', () => {
  const total = sumUp([up, down]);
  assert.deepEqual([total.cost, total.value, total.gain], [2200, 2620, 420]);
  near(total.percent, (420 / 2200) * 100);
  assert.deepEqual(sumUp([]), { cost: 0, gain: 0, value: 0, percent: 0 });
});

test('puts the purchases of one company together, largest first', () => {
  const more = priceHolding({ symbol: 'AAPL', quantity: 5, closingPrice: 100, currentPrice: 250 });
  const [first, second] = bySymbol([down, up, more]);
  assert.deepEqual([first.symbol, first.quantity, first.cost, first.value, first.gain], ['AAPL', 15, 2500, 3750, 1250]);
  assert.equal(second.symbol, 'NFLX');
  assert.deepEqual(bySymbol([]), []);
});

test('a coin is a round sum, and no stack outgrows the page', () => {
  assert.deepEqual([2420, 400, 401, 98000, 7, 1].map((most) => coinWorth(most, 20)), [200, 20, 50, 5000, 0.5, 0.05]);
});

test("today's change needs a previous close", () => {
  assert.equal(changeToday([up], {}), null);
  assert.equal(changeToday([up, down], { AAPL: 240, NFLX: null }), 100);
});

test('formats money, change and dates', () => {
  assert.equal(money(3447.11), '$3,447.11');
  assert.equal(wholeMoney(3447.6), '$3,448');
  assert.equal(signedMoney(-12.5), '\u2212$12.50');
  assert.equal(signedPercent(-28.84), '\u221228.8%');
  assert.equal(longDate('2026-01-02T00:00:00.000Z'), '2 January 2026');
  assert.equal(inputDate('2026-01-02T00:00:00.000Z'), '2026-01-02');
});

test('company names lose what every share has', () => {
  assert.deepEqual(
    ['Apple Inc. Common Stock', 'Alphabet Inc. Class A Common Stock', 'Spotify Technology S.A. Ordinary Shares', 'Gogoro Inc. Warrant'].map(plainName),
    ['Apple Inc.', 'Alphabet Inc.', 'Spotify Technology S.A.', 'Gogoro Inc. Warrant'],
  );
});
