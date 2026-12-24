// A holding from the API: { symbol, quantity, date, closingPrice, currentPrice }.
// closingPrice is what one share cost that day. Old holdings can have 0, from a day the market was closed.
export function priceHolding(holding) {
  const paid = holding.closingPrice || 0;
  const price = holding.currentPrice || paid;
  const cost = paid * holding.quantity;
  const value = price * holding.quantity;
  const gain = paid ? value - cost : 0;
  return { ...holding, paid, price, cost, value, gain, percent: cost ? (gain / cost) * 100 : 0 };
}

// Totals over priced holdings. One without a purchase price counts towards the value, never towards the gain.
export function sumUp(priced) {
  const sum = (key) => priced.reduce((total, h) => total + h[key], 0);
  const cost = sum('cost'), gain = sum('gain');
  return { cost, gain, value: sum('value'), percent: cost ? (gain / cost) * 100 : 0 };
}

/** One entry per company over all its purchases, the most valuable first. */
export function bySymbol(priced) {
  const groups = {};
  for (const h of priced) (groups[h.symbol] ||= []).push(h);
  return Object.values(groups)
    .map((purchases) => ({
      ...sumUp(purchases), purchases, symbol: purchases[0].symbol, name: purchases[0].name, price: purchases[0].price,
      quantity: purchases.reduce((n, h) => n + h.quantity, 0),
    }))
    .sort((a, b) => b.value - a.value);
}

/** What one coin stands for: the smallest round sum that keeps a stack worth `most` within `height` coins. */
export function coinWorth(most, height) {
  const step = 10 ** Math.floor(Math.log10(Math.max(most, 1) / height));
  return [1, 2, 5, 10].map((n) => n * step).find((worth) => most / worth <= height);
}

// Change since the previous close, or null until there is a close to compare with.
export function changeToday(priced, closes) {
  const known = priced.filter((h) => closes[h.symbol] != null && h.currentPrice);
  if (!known.length) return null;
  return known.reduce((total, h) => total + (h.price - closes[h.symbol]) * h.quantity, 0);
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const sign = (n) => (n < 0 ? '\u2212' : '+');

export const money = (n) => dollars.format(n).replace('-', '\u2212');
const short = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumSignificantDigits: 3 });
export const wholeMoney = (n) => (n < 99_999.5 ? money(Math.round(n)).slice(0, -3) : short.format(n)); // $99,999, then $123K
export const signedMoney = (n) => sign(n) + dollars.format(Math.abs(n));
export const shareCount = (n) => `${n} ${n === 1 ? 'share' : 'shares'}`;
export const signedPercent = (n) => `${sign(n)}${Math.abs(n).toFixed(1)}%`;

// Purchase dates are stored as midnight UTC, so they are read back in UTC.
export const longDate = (date) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const inputDate = (date) => new Date(date).toISOString().slice(0, 10);

// "Apple Inc. Common Stock" is Apple Inc. to the person who owns it.
export const plainName = (name) => name.replace(/,?\s+(Class [A-Z]\s+)?(Common Stock|Ordinary Shares?|American Depositary Shares?)\b.*$/, '');
