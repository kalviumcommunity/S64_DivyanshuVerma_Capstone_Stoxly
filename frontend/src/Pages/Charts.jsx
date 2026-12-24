import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Coin from '../components/Coin';
import Figure from '../components/Figure';
import { longDate, money, signedMoney, signedPercent } from '../lib/portfolio';
import './Charts.css';

const chartOf = (symbol) => `https://s.tradingview.com/widgetembed/?${new URLSearchParams({
  symbol, interval: 'D', theme: 'light', style: 1, locale: 'en', timezone: 'America/New_York',
  hidesidetoolbar: 0, symboledit: 1, saveimage: 1, withdateranges: 1,
  utm_source: window.location.hostname, utm_medium: 'widget', utm_campaign: 'chart', utm_term: symbol,
})}`;

export default function Charts({ portfolio: { holdings }, groups }) {
  const { symbol } = useParams();
  const [search, setSearch] = useState('');
  const chosen = groups.find((g) => g.symbol === symbol) || groups[0];
  const wanted = search.trim().toLowerCase();
  const found = groups.filter((g) => `${g.symbol} ${g.name}`.toLowerCase().includes(wanted));

  if (!chosen) {
    return (
      <section className="charts-empty">
        <h1>Charts</h1>
        <p role="status">{holdings ? <>Add a share on the <Link to="/dashboard" className="link">overview</Link>, and its chart appears here.</> : 'Opening your portfolio.'}</p>
      </section>
    );
  }
  const first = chosen.purchases.reduce((a, b) => (a.date < b.date ? a : b));
  const priced = chosen.purchases.filter((h) => h.paid).reduce((n, h) => n + h.quantity, 0);
  return (
    <section className="charts">
      <aside>
        <label className="field">
          Find a share
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Apple or AAPL" spellCheck="false" />
        </label>
        <ul>
          {found.map((g) => (
            <li key={g.symbol}>
              <Link to={`/dashboard/charts/${g.symbol}`} aria-current={g === chosen ? 'page' : undefined}>
                <Coin symbol={g.symbol} />
                <span><b>{g.symbol}</b> <small>{g.name}</small></span>
                <span className={g.gain < 0 ? 'loss' : 'gain'}>{g.cost ? signedPercent(g.percent) : 'No price'}</span>
              </Link>
            </li>
          ))}
        </ul>
        {!found.length && <p role="status">No holding matches.</p>}
      </aside>

      <div className="chart">
        <header>
          <h1>{chosen.name}</h1>
          <p><Figure value={chosen.price} format={money} /></p>
        </header>
        <dl>
          <div><dt>Quantity</dt><dd>{chosen.quantity}</dd></div>
          <div><dt>{chosen.purchases.length > 1 ? 'Bought at, on average' : 'Bought at'}</dt><dd>{priced ? money(chosen.cost / priced) : 'No price'}</dd></div>
          <div><dt>{chosen.purchases.length > 1 ? 'First bought on' : 'Bought on'}</dt><dd>{longDate(first.date)}</dd></div>
          <div><dt>Paid</dt><dd>{money(chosen.cost)}</dd></div>
          <div><dt>Worth now</dt><dd>{money(chosen.value)}</dd></div>
          <div><dt>On paper</dt><dd className={chosen.gain < 0 ? 'loss' : 'gain'}>{signedMoney(chosen.gain)} <small>{signedPercent(chosen.percent)}</small></dd></div>
        </dl>
        <iframe key={chosen.symbol} src={chartOf(chosen.symbol)} title={`Chart of ${chosen.name} by TradingView`} allowFullScreen />
      </div>
    </section>
  );
}
