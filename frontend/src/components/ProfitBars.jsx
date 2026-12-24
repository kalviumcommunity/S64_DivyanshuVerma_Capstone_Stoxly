import { useState } from 'react';
import { changeToday, money, signedMoney, signedPercent } from '../lib/portfolio';
import './ProfitBars.css';

const SPANS = [['bought', 'Since you bought'], ['day', null]];
const together = (rows) => money(Math.abs(rows.reduce((sum, row) => sum + row.gain, 0)));
const holdings = (n) => `${n} ${n === 1 ? 'holding is' : 'holdings are'}`;

/** What every holding gained or lost, since the purchase or in the last session, as bars either side of zero. */
export default function ProfitBars({ groups, closes, dayName }) {
  const [span, setSpan] = useState('bought');
  const rows = groups
    .map((g) => {
      const gain = span === 'day' ? changeToday(g.purchases, closes) : g.cost ? g.gain : null;
      return { symbol: g.symbol, name: g.name, gain, percent: gain === null ? 0 : (gain / (span === 'day' ? g.value - gain : g.cost)) * 100 };
    })
    .filter((row) => row.gain !== null)
    .sort((a, b) => b.gain - a.gain);
  const up = rows.filter((row) => row.gain > 0), down = rows.filter((row) => row.gain < 0);
  const most = Math.max(0, ...rows.map((r) => r.gain)), least = Math.min(0, ...rows.map((r) => r.gain));
  const reach = most - least || 1, zero = (-least / reach) * 100;
  const label = `calc(${Math.max(...rows.map((r) => (signedMoney(r.gain) + signedPercent(r.percent)).length))}ch + 1.4rem)`;

  return (
    <section className="profit">
      <header data-see>
        <h2><span className="line"><span>Profit and loss</span></span></h2>
        <fieldset className="switch">
          <legend className="visually-hidden">Measured</legend>
          {SPANS.map(([key, label]) => (
            <label key={key}>
              <input type="radio" name="span" checked={span === key} onChange={() => setSpan(key)} />
              <span>{label || dayName}</span>
            </label>
          ))}
        </fieldset>
      </header>
      {rows.length ? (
        <>
          <p>
            {up.length > 0 && `${holdings(up.length)} up, by ${together(up)} together. `}
            {down.length > 0 && `${holdings(down.length)} down, by ${together(down)}.`}
            {!up.length && !down.length && 'No change yet.'}
          </p>
          <ul className="bars" style={{ '--zero': `${zero}%`, '--before': down.length ? label : '0px', '--after': up.length ? label : '0px' }}>
            {rows.map(({ symbol, name, gain, percent }) => (
              <li key={symbol} tabIndex="0" className={gain < 0 ? 'under' : undefined} style={{ '--size': `${(Math.abs(gain) / reach) * 100}%` }}>
                <b title={name}>{symbol}</b>
                <span className="bar-track">
                  <i />
                  <span className="bar-value">{signedMoney(gain)} <span className="bar-more">{signedPercent(percent)}</span></span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : <p>{span === 'day' ? 'Looking up the last closing prices.' : 'None of your holdings has a purchase price yet.'}</p>}
    </section>
  );
}
