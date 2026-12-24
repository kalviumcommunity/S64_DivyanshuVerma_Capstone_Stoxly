import { useEffect, useState } from 'react';
import { api } from './api.js';
import { keep, recall } from './store.js';

const ZONE = { timeZone: 'America/New_York' };
export const newYork = (now = new Date()) => ({
  date: now.toLocaleDateString('en-CA', ZONE), // 2026-12-24
  time: now.toLocaleTimeString('en-GB', { ...ZONE, hour: '2-digit', minute: '2-digit' }),
});
export const weekday = (date) => new Date(date).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

// A calendar is the trading days in order: [{ date: '2026-12-24', open: '09:30', close: '13:00' }], New York time.
export function marketStatus(calendar, { date, time }) {
  const today = calendar.find((day) => day.date === date);
  if (today && time < today.open) return { open: false, text: `The market opens at ${today.open}.` };
  if (today && time < today.close) return { open: true, text: `The market is open until ${today.close}.` };
  const next = calendar.find((day) => day.date > date);
  const holiday = !today && !['Saturday', 'Sunday'].includes(weekday(date));
  return { open: false, text: `The market is closed${holiday ? ' for a holiday' : ''}. It opens on ${weekday(next.date)} at ${next.open}.` };
}

/** The last trading day that has opened, and the one before it, whose close its change is measured from. */
export function lastSession(calendar, { date, time }) {
  const [before, day] = calendar.filter((d) => d.date < date || (d.date === date && time >= d.open)).slice(-2);
  return { day: day.date, before: before.date };
}

// The server sends every trading day from 1970 to 2029, so the days round now are kept.
export async function loadCalendar({ date } = newYork()) {
  const known = recall('calendar');
  if (known?.at(-10)?.date > date) return known;
  const away = (days) => new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10);
  const from = away(-20), to = away(70);
  const near = (await api('/api/market/calendar'))
    .filter((day) => day.date > from && day.date < to)
    .map((day) => ({ date: day.date, open: day.open, close: day.close }));
  keep('calendar', near);
  return near;
}

/** New York's date and time, kept current. */
export function useNewYork() {
  const [now, setNow] = useState(newYork);
  useEffect(() => {
    const clock = setInterval(() => setNow((was) => {
      const is = newYork();
      return is.time === was.time ? was : is;
    }), 5000);
    return () => clearInterval(clock);
  }, []);
  return now;
}
