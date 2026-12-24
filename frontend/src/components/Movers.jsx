import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { plainName, signedMoney } from '../lib/portfolio';
import './Movers.css';

// Some movers cost a fraction of a cent, which two decimals would show as nothing.
const change = (n) => (Math.abs(n) < 0.1 ? `${n < 0 ? '\u2212' : '+'}$${Math.abs(n).toFixed(4)}` : signedMoney(n));

const List = ({ title, movers, tone }) => (
  <section data-see>
    <h3 className="rise">{title}</h3>
    <ol>
      {movers.map((mover, i) => (
        <li key={mover.symbol} className="rise" style={{ '--i': i + 1 }}>
          <b>{mover.symbol}</b> <span>{plainName(mover.name)}</span> <span className={tone}>{change(mover.change)}</span>
        </li>
      ))}
    </ol>
  </section>
);

export default function Movers() {
  const [movers, setMovers] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => api('/api/market/market-movers').then((found) => { setMovers(found); setFailed(false); }, () => setFailed(true));
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="movers torn-above">
      <header data-see>
        <h2><span className="line"><span>Market movers</span></span></h2>
        <p className="rise">The three US shares that gained and lost the most in the last session, in dollars a share.</p>
      </header>
      {movers ? (
        <div className="movers-lists">
          <List title="Gained most" movers={movers.gainers} tone="gain" />
          <List title="Lost most" movers={movers.losers} tone="loss" />
        </div>
      ) : <p role="status">{failed ? 'The movers didn\u2019t load. Stoxly tries again in five minutes.' : 'Looking up the movers.'}</p>}
    </section>
  );
}
