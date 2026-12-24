import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import HoldingForm from '../components/HoldingForm';
import HoldingsTable from '../components/HoldingsTable';
import Lines from '../components/Lines';
import Perks from '../components/Perks';
import { useShell } from '../components/Shell';
import { api } from '../lib/api';
import { longDate, money, priceHolding, signedMoney, signedPercent, sumUp } from '../lib/portfolio';
import { useSeen } from '../lib/seen';
import { APPLE, BOUGHT_ON, COIN_WORTH, priceHeight, useShares } from '../lib/shares';
import './LandingPage.css';

const REPO = 'https://github.com/kalviumcommunity/S64_DivyanshuVerma_Capstone_Stoxly';
const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

// Apple's price as a line, with the ground between it and the purchase price hatched like an engraving.
function PriceLine() {
  const at = ({ x, y }) => `${(x * 100).toFixed(2)},${((1 - y) * 100).toFixed(2)}`;
  const line = APPLE.map(at).join(' '), level = (1 - priceHeight(APPLE[0].price)) * 100;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <pattern id="hatch" width="0.5" height="100" patternUnits="userSpaceOnUse"><rect width="0.09" height="100" /></pattern>
      <line x1="0" x2="100" y1={level} y2={level} className="ride-level" />
      <g className="ride-drawn">
        <polygon points={`${line} 100,${level} 0,${level}`} fill="url(#hatch)" />
        <polyline points={line} />
      </g>
    </svg>
  );
}

const Word = ({ i, children }) => <span className="line word" style={{ '--i': i, '--delay': '0.1s' }}><span>{children}</span></span>;

export default function LandingPage() {
  const root = useRef(null);
  const director = useRef(null);
  const { stage, entered } = useShell();
  const returning = useRef(entered); // from another page, so the welcome has been seen
  const { shares, pricedOn } = useShares();
  const [own, setOwn] = useState([]);
  const [passed, setPassed] = useState(0);
  const [landed, setLanded] = useState(false); // the first coin has hit the paper, which prints the headline
  useSeen(root, entered);

  const market = sumUp(shares);
  const rows = [...own, ...shares];
  const total = sumUp(rows);
  const up = shares.filter((s) => s.gain >= 0).length;
  const byPrice = [...shares].sort((a, b) => b.price - a.price);
  const coins = (share) => Math.max(1, Math.round(share.price / COIN_WORTH));

  useEffect(() => {
    if (!stage) return undefined;
    const scene = director.current = stage.createLanding(stage, root.current, { per: COIN_WORTH, line: APPLE, onPass: setPassed });
    scene.setShares(shares);
    if (entered) stage.direct(scene, { duration: 1.3 });
    else {
      scene.hold();
      stage.direct(scene, { duration: 0 });
      stage.warm();
    }
    return () => { scene.destroy(); director.current = null; };
    // Prices and `entered` reach the scene through the effects below; only a new stage needs a new scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { director.current?.setShares(shares); }, [pricedOn]);
  useEffect(() => {
    if (!entered) return undefined;
    if (director.current && !returning.current) director.current.welcome(() => setLanded(true));
    else setLanded(true);
    const nudge = setInterval(() => director.current?.nudge(), 7000);
    return () => clearInterval(nudge);
  }, [entered]);

  const addOwn = async (purchase) => {
    const bars = await api(`/api/market/latest-bars?symbols=${purchase.symbol}`);
    setOwn((rest) => [
      priceHolding({ ...purchase, name: 'Added by you', currentPrice: bars[purchase.symbol]?.c, own: true }),
      ...rest.filter((h) => h.symbol !== purchase.symbol || h.date !== purchase.date),
    ]);
  };

  return (
    <main ref={root} className="landing" data-returning={returning.current || undefined}>
      <section className="act" data-act>
        <div className="scene" data-scene>
          <div className="board" data-board>
            <i className="zero" />
            {shares.map((s) => (
              <p key={s.symbol} className="mark result" data-result={s.symbol}><b>{s.symbol}</b> {signedPercent(s.percent)}</p>
            ))}
          </div>

          <div className="sheet" data-sheet>
            <div className="hero" data-hero data-seen={landed || undefined}>
              <h1>
                <Word i={0}>You look</Word> <br className="break-tall" /><Word i={1}>good</Word>{' '}
                <br className="break-wide" /><Word i={2}>on</Word> <br className="break-tall" /><Word i={3}>paper.</Word>
              </h1>
              <div className="hero-foot">
                <div className="hero-lead rise" data-quiet style={{ '--delay': '0.6s' }}>
                  <p>Stoxly tracks your US shares at live prices: what you paid, what they&rsquo;re worth now, and the difference.</p>
                  <Link to="/signup" className="button">Open an account</Link>
                </div>
                <dl className="facts rise" data-quiet style={{ '--delay': '0.75s' }}>
                  <div><dt>One share of each, {longDate(BOUGHT_ON)}</dt><dd>{money(market.cost)}</dd></div>
                  <div><dt>Last price, {pricedOn}</dt><dd>{money(market.value)}</dd></div>
                  <div><dt>On paper</dt><dd>{signedMoney(market.gain)}</dd></div>
                </dl>
              </div>
            </div>
            {shares.map((s) => (
              <p key={s.symbol} className="mark price" data-label={s.symbol}><b>{s.symbol}</b> {money(s.price)}</p>
            ))}
          </div>

          <header className="caption caption-stacks">
            <h2><Lines of={['One share', 'of each, stacked']} /></h2>
            <p className="rise">
              Each coin is ${COIN_WORTH}. {byPrice[0].name} stands {coins(byPrice[0])} high, {byPrice.at(-1).name} {coins(byPrice.at(-1))}.
            </p>
          </header>
          <header className="caption caption-toss">
            <h2><Lines of={['Heads,', 'you\u2019re ahead']} /></h2>
            <p className="rise">
              {WORDS[up]} of the nine are up since {longDate(BOUGHT_ON)} and land on heads. {WORDS[9 - up]} are down: tails.
            </p>
          </header>
        </div>
      </section>

      <section className="ledger torn-above torn-below">
        <header data-see>
          <h2><Lines of={['On paper, you\u2019d be', `${total.gain < 0 ? 'down' : 'up'} ${money(Math.abs(total.gain))}`]} /></h2>
          <p className="rise">
            One share of each, bought on {longDate(BOUGHT_ON)} and priced on {pricedOn}.
            Add a share of your own and the total moves with it.
          </p>
        </header>
        <HoldingForm label="Add to the table" onSave={addOwn} />
        <HoldingsTable caption="One share of each of nine companies" holdings={rows} dock={shares.map((s) => s.symbol)} />
      </section>

      <section className="ride" data-ride>
        <div className="ride-view">
          <header data-see>
            <h2><Lines of={['Every holding', 'gets its chart']} /></h2>
            <p className="rise">
              This is Apple since {longDate(BOUGHT_ON)}, month by month. In your account each share opens its full TradingView chart.
            </p>
          </header>
          <div
            className="ride-chart" data-track role="img"
            aria-label={`Apple went from ${money(APPLE[0].price)} on ${longDate(BOUGHT_ON)} to ${money(APPLE.at(-1).price)} on ${longDate(APPLE.at(-1).date)}.`}
          >
            <PriceLine />
            <p className="ride-bought" style={{ bottom: `${priceHeight(APPLE[0].price) * 100}%` }}>Bought at {money(APPLE[0].price)}</p>
            <p className="ride-tag" data-tag><b>{money(APPLE[passed].price)}</b> {longDate(APPLE[passed].date)}</p>
          </div>
        </div>
      </section>

      <Perks />

      <div className="last" data-finale>
      <section className="finale" data-see>
        <h2><Lines of={['Put yours', 'on paper']} /></h2>
        <Link to="/signup" className="button rise">Open an account</Link>
      </section>

      <footer className="footer" data-floor>
        <ul>
          <li><Link to="/login" className="link">Sign in</Link></li>
          <li><Link to="/signup" className="link">Open an account</Link></li>
          <li><a href={REPO} className="link">Source code on GitHub</a></li>
          <li><a href="mailto:divyanshuverma811@gmail.com" className="link">Email the maker</a></li>
        </ul>
        <p>
          Stoxly keeps count. It can&rsquo;t place trades or move your money. Prices by Alpaca, charts by TradingView.
          Company names and logos belong to their owners.
        </p>
      </footer>
      </div>
    </main>
  );
}
