import { useEffect, useState } from 'react';
import { api } from './api.js';
import { longDate, priceHolding } from './portfolio.js';

// The landing page's own portfolio: one real share of each company, bought at that day's real close.
export const BOUGHT_ON = '2026-01-02';
const PRINTED_ON = '2026-12-23'; // the closes below, shown until live prices arrive
const SHARES = [
  ['META', 'Meta', 650.41, 730.22],
  ['SPOT', 'Spotify', 575, 612.74],
  ['MSFT', 'Microsoft', 472.94, 460.21],
  ['TSLA', 'Tesla', 438.07, 394.02],
  ['AAPL', 'Apple', 271.01, 342.43],
  ['GOOGL', 'Alphabet', 315.15, 289.42],
  ['IBM', 'IBM', 291.5, 280.08],
  ['AMZN', 'Amazon', 226.5, 273.24],
  ['NFLX', 'Netflix', 90.99, 64.75],
].map(([symbol, name, closingPrice, currentPrice]) => ({ symbol, name, closingPrice, currentPrice, quantity: 1, date: BOUGHT_ON }));

// Apple's close on the day of the purchase and on the last trading day of every month since, as points on a chart:
// x and y run from 0 to 1.
const FLOOR = 240, CEILING = 366;
const days = (date) => Date.parse(date) / 864e5;
export const priceHeight = (price) => (price - FLOOR) / (CEILING - FLOOR);
export const APPLE = [
  ['2026-01-02', 271.01], ['2026-01-30', 259.48], ['2026-02-27', 264.18], ['2026-03-31', 253.79], ['2026-04-30', 271.35],
  ['2026-05-29', 312.06], ['2026-06-30', 289.36], ['2026-07-31', 308.91], ['2026-08-31', 316.85], ['2026-09-30', 333.02],
  ['2026-10-30', 344.63], ['2026-11-30', 354], ['2026-12-23', 342.43],
].map(([date, price], i, all) => ({
  date, price, y: priceHeight(price), x: (days(date) - days(all[0][0])) / (days(all.at(-1)[0]) - days(all[0][0])),
}));

// In the 3D scene each share is a stack of coins worth this much. A tall screen has three rows of them, so they are half as high.
export const COIN_WORTH = window.innerWidth < 768 || window.innerWidth < window.innerHeight ? 50 : 25;
export const COIN_STACKS = Object.fromEntries(SHARES.map((s) => [s.symbol, Math.ceil(s.currentPrice / COIN_WORTH)]));

export function useShares() {
  const [bars, setBars] = useState({});
  useEffect(() => {
    // Also wakes the server, which sleeps when idle, while the visitor is still reading.
    api(`/api/market/latest-bars?symbols=${SHARES.map((s) => s.symbol).join()}`).then(setBars, () => {});
  }, []);
  const latest = Object.values(bars).map((bar) => bar.t).sort().at(-1);
  return {
    shares: SHARES.map((s) => priceHolding({ ...s, currentPrice: bars[s.symbol]?.c || s.currentPrice })),
    pricedOn: longDate(latest || PRINTED_ON),
  };
}
