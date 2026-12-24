import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, API_BASE_URL } from './api';
import { lastSession, loadCalendar, useNewYork } from './market';
import { longDate, plainName, priceHolding } from './portfolio';
import { keep, recall } from './store';

// The server answers with all 33,000 names (1.8 MB), so the ones in use are kept.
async function loadNames(symbols) {
  const known = recall('names') || {};
  if (symbols.some((symbol) => !(symbol in known))) {
    const all = await api(`/api/asset-names?symbols=${symbols}`);
    for (const symbol of symbols) known[symbol] = plainName(all[symbol] || symbol);
    keep('names', known);
  }
  return known;
}

// shortcut: one request per share, because /api/market/yesterday-close answers with the running session's own price.
// Go back to that endpoint once the server is fixed.
async function loadCloses(symbols, date) {
  const known = recall(`closes ${date}`, 'sessionStorage') || {};
  for (const symbol of symbols.filter((s) => !known[s])) {
    const { closingPrice } = await api(`/api/stock/price?symbol=${encodeURIComponent(symbol)}&date=${date}`);
    if (closingPrice) known[symbol] = closingPrice;
  }
  keep(`closes ${date}`, known, 'sessionStorage');
  return known;
}

/** The visitor's holdings at live prices, and everything that changes them. `holdings` is null until they arrive. */
export function usePortfolio() {
  const now = useNewYork();
  const [entries, setEntries] = useState(null);
  const [picture, setPicture] = useState(null);
  const [error, setError] = useState(null);
  const [names, setNames] = useState({});
  const [prices, setPrices] = useState({});
  const [closes, setCloses] = useState({});
  const [calendar, setCalendar] = useState(null);

  const load = useCallback(() => {
    setError(null);
    api('/api/portfolio').then(({ portfolio, user }) => {
      setEntries(portfolio);
      if (user?.profilePicture) setPicture(`${API_BASE_URL}/api/user/profile-picture?url=${encodeURIComponent(user.profilePicture)}`);
    }, setError);
  }, []);
  useEffect(load, [load]);
  useEffect(() => { loadCalendar().then(setCalendar, () => {}); }, []);

  const symbols = useMemo(() => [...new Set(entries?.map((h) => h.symbol))].sort().join(), [entries]);
  useEffect(() => {
    if (!symbols) return undefined;
    const held = symbols.split(',');
    let gone = false, quotes = {};
    const receive = (found) => { if (!gone) setPrices((before) => ({ ...before, ...found })); };
    const refresh = () => api(`/api/market/latest-bars?symbols=${symbols}`)
      .then((bars) => receive(Object.fromEntries(Object.entries(bars).map(([symbol, bar]) => [symbol, bar.c]))), () => {});
    refresh();
    loadNames(held).then((found) => { if (!gone) setNames({ ...found }); }, () => {});

    const socket = new WebSocket(API_BASE_URL.replace(/^http/, 'ws'));
    socket.onopen = () => socket.send(JSON.stringify({ action: 'subscribe', symbols: held }));
    socket.onmessage = ({ data }) => {
      const { type, symbol, price } = JSON.parse(data);
      // Every visitor's quotes come down the same line, and some are 0 outside market hours.
      if (type === 'quote' && price > 0 && held.includes(symbol)) quotes[symbol] = price;
    };
    const publish = setInterval(() => {
      if (Object.keys(quotes).length) receive(quotes);
      quotes = {};
    }, 1000);
    const fallback = setInterval(() => { if (socket.readyState !== WebSocket.OPEN) refresh(); }, 60_000);
    return () => {
      gone = true;
      clearInterval(publish);
      clearInterval(fallback);
      socket.close();
    };
  }, [symbols]);

  const session = useMemo(() => calendar && lastSession(calendar, now), [calendar, now]);
  const before = session?.before;
  useEffect(() => {
    if (!symbols || !before) return undefined;
    let gone = false;
    loadCloses(symbols.split(','), before).then((found) => { if (!gone) setCloses({ ...found }); }, () => {});
    return () => { gone = true; };
  }, [symbols, before]);

  const holdings = useMemo(() => entries && entries.map((h) => priceHolding({
    ...h, name: names[h.symbol] || h.symbol, currentPrice: prices[h.symbol] || h.currentPrice,
  })), [entries, names, prices]);

  return {
    holdings, error, picture, closes, calendar, now, session, load,
    async add({ symbol, quantity, date }) {
      // The server keeps one purchase per share and day, and would replace the quantity of this one.
      if (entries.some((h) => h.symbol === symbol && h.date.startsWith(date))) {
        throw new Error(`You already have ${symbol} from ${longDate(date)}. Edit that holding to change its quantity.`);
      }
      const entry = await api('/api/portfolio', { method: 'POST', body: { symbol, quantity, date } });
      setEntries((all) => [entry, ...all]);
    },
    async edit(holding, { quantity, date }) {
      const { stock } = await api(`/api/portfolio/${holding.symbol}/${holding.date}`, { method: 'PUT', body: { quantity, newDate: date } });
      setEntries((all) => all.map((h) => (h._id === stock._id ? stock : h)));
    },
    async remove(holding) {
      await api(`/api/portfolio/${holding.symbol}?date=${holding.date}`, { method: 'DELETE' });
      setEntries((all) => all.filter((h) => h._id !== holding._id));
    },
  };
}
