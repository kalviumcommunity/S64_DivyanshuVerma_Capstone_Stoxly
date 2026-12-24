import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Dialog from '../components/Dialog';
import Figure from '../components/Figure';
import HoldingForm from '../components/HoldingForm';
import HoldingsTable from '../components/HoldingsTable';
import Lines from '../components/Lines';
import Movers from '../components/Movers';
import ProfitBars from '../components/ProfitBars';
import { useShell } from '../components/Shell';
import { marketStatus, weekday } from '../lib/market';
import { changeToday, coinWorth, longDate, money, shareCount, signedMoney, signedPercent, sumUp, wholeMoney } from '../lib/portfolio';

const TALLEST = window.innerHeight > window.innerWidth ? 34 : 20; // coins in the highest stack
const STACKS = window.innerWidth < 700 ? 5 : window.innerWidth < 1100 ? 8 : 11;

// The largest holdings, and one stack for all the others.
function stacksOf(groups) {
  if (groups.length <= STACKS) return groups;
  const rest = groups.slice(STACKS - 1);
  return [...groups.slice(0, STACKS - 1), { ...sumUp(rest), symbol: `+${rest.length}`, name: `${rest.length} other shares`, purchases: rest.flatMap((g) => g.purchases) }];
}

function Waiting() {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return long && <p role="status">The server falls asleep when nobody uses it. Waking it takes up to half a minute.</p>;
}

export default function Overview({ portfolio, groups }) {
  const root = useRef(null);
  const scene = useRef(null);
  const { stage, entered } = useShell();
  const returning = useRef(entered);
  const { holdings, error, load, closes, calendar, now, session, add, edit, remove } = portfolio;
  const [near, setNear] = useState(null); // the stack under the pointer
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null);

  const state = error ? 'error' : !holdings ? 'waiting' : holdings.length ? 'ready' : 'empty';
  const stacks = stacksOf(groups);
  const most = Math.max(1, ...stacks.map((g) => g.value));
  const worth = coinWorth(most, TALLEST);
  const heights = JSON.stringify(stacks.map((g) => ({ symbol: g.symbol, coins: Math.max(1, Math.round(g.value / worth)) })));

  useEffect(() => {
    if (!stage) return undefined;
    const made = scene.current = stage.createSkyline(stage, root.current);
    stage.direct(made, { duration: returning.current ? 0.9 : 0 });
    if (!returning.current) stage.warm();
    return () => {
      made.destroy();
      stage.direct(null);
      scene.current = null;
    };
  }, [stage]);
  useEffect(() => { scene.current?.spin(state === 'waiting'); }, [stage, state]);
  useEffect(() => { if (entered) scene.current?.setStacks(JSON.parse(heights)); }, [stage, entered, heights]);
  const look = (symbol) => { setNear(symbol); scene.current?.raise(symbol); };

  const all = { ...sumUp(holdings || []), purchases: holdings || [], name: 'All holdings' };
  const shown = stacks.find((g) => g.symbol === near) || all;
  const today = changeToday(shown.purchases, closes);
  const dayName = !session ? 'Last session' : session.day === now.date ? 'Today' : weekday(session.day);
  const market = calendar && marketStatus(calendar, now);
  const amount = money(Math.abs(all.gain));
  const wanted = search.trim().toLowerCase();
  const found = (holdings || []).filter((h) => `${h.symbol} ${h.name}`.toLowerCase().includes(wanted));

  const done = () => setDialog(null);
  const actions = (h) => (
    <>
      <Link to={`/dashboard/charts/${h.symbol}`} className="link">Chart</Link>
      <button type="button" className="link" onClick={() => setDialog({ kind: 'edit', h })}>Edit</button>
      <button type="button" className="link" onClick={() => setDialog({ kind: 'remove', h })}>Remove</button>
    </>
  );

  return (
    <div ref={root}>
      <section className="front" data-state={state}>
        <div className="front-screen">
          <p className="dateline">
            <span>{weekday(now.date)}, {longDate(now.date)}</span>
            <span>
              {market && <><i className="lamp" data-open={market.open || undefined} /> {market.text} </>}
              It is {now.time} in New York.
            </span>
          </p>

          <div className="front-head" data-see key={state} style={{ '--n': amount.length }}>
            {state === 'ready' && (
              <h1>
                <span className="line"><span>You&rsquo;re {all.gain < 0 ? 'down' : 'up'}</span></span>{' '}
                <span className="line" style={{ '--i': 1 }}><span><Figure value={Math.abs(all.gain)} format={money} /></span></span>{' '}
                <span className="line" style={{ '--i': 2 }}><span>on paper</span></span>
              </h1>
            )}
            {state === 'waiting' && <><h1><Lines of={['Opening your', 'portfolio']} /></h1><Waiting /></>}
            {state === 'error' && (
              <>
                <h1><Lines of={['Your portfolio', 'didn\u2019t load']} /></h1>
                <p role="alert" className="rise">{error.message}</p>
                <button type="button" className="button rise" onClick={load}>Load it again</button>
              </>
            )}
            {state === 'empty' && (
              <>
                <h1><Lines of={['Nothing on', 'paper yet']} /></h1>
                <p className="rise">Add the first share you own. Stoxly looks up what it cost that day and follows it from there.</p>
                <HoldingForm label="Add a holding" onSave={add} />
              </>
            )}
          </div>

          <div className="skyline" data-skyline>
            {state === 'ready' && (
              <ul aria-label={`Your holdings as stacks of coins, ${money(worth)} each`}>
                {stacks.map((g) => (
                  <li key={g.symbol} data-stack={g.symbol} style={{ '--share': g.value / most }}>
                    <Link
                      to={g.symbol[0] === '+' ? '/dashboard/charts' : `/dashboard/charts/${g.symbol}`}
                      aria-label={`${g.name}: ${money(g.value)}, ${signedMoney(g.gain)} on paper. Open the chart.`}
                      onPointerEnter={() => look(g.symbol)} onPointerLeave={() => look(null)} onFocus={() => look(g.symbol)} onBlur={() => look(null)}
                    >
                      <i className="stack-bar" />
                      <span className="stack-name"><b>{g.symbol}</b> {wholeMoney(g.value)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {state === 'ready' && (
          <dl className="facts" data-see>
            <div className="facts-title"><dt>{shown.name}</dt><dd>{shown === all ? `Each coin is ${money(worth).replace('.00', '')}` : shareCount(shown.quantity ?? shown.purchases.length)}</dd></div>
            <div><dt>Paid</dt><dd><Figure value={shown.cost} format={money} /></dd></div>
            <div><dt>Worth now</dt><dd><Figure value={shown.value} format={money} /></dd></div>
            <div><dt>{dayName}</dt><dd className={today < 0 ? 'loss' : 'gain'}>{today === null ? '\u2013' : <Figure value={today} format={signedMoney} />}</dd></div>
            <div><dt>On paper</dt><dd className={shown.gain < 0 ? 'loss' : 'gain'}><Figure value={shown.gain} format={signedMoney} /> <small>{signedPercent(shown.percent)}</small></dd></div>
          </dl>
        )}
      </section>

      {state === 'ready' && (
        <>
          <section className="book torn-below">
            <header data-see>
              <h2><Lines of={['Holdings']} /></h2>
              <label className="field">
                Find a share
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Apple or AAPL" spellCheck="false" />
              </label>
              <button type="button" className="button" onClick={() => setDialog({ kind: 'add' })}>Add a holding</button>
            </header>
            {found.length ? (
              <HoldingsTable caption="Your holdings" holdings={found} actions={actions} />
            ) : (
              <p role="status">None of your holdings is called &ldquo;{search.trim()}&rdquo;. <button type="button" className="link" onClick={() => setSearch('')}>Show all</button></p>
            )}
          </section>
          <ProfitBars groups={groups} closes={closes} dayName={dayName} />
        </>
      )}
      {(state === 'ready' || state === 'empty') && <Movers />}

      {dialog?.kind === 'add' && (
        <Dialog title="Add a holding" onClose={done}>
          <HoldingForm label="Add a holding" onSave={async (purchase) => { await add(purchase); done(); }} />
        </Dialog>
      )}
      {dialog?.kind === 'edit' && (
        <Dialog title={`Edit ${dialog.h.symbol}`} onClose={done}>
          <HoldingForm label="Save the changes" holding={dialog.h} onSave={async (purchase) => { await edit(dialog.h, purchase); done(); }} />
        </Dialog>
      )}
      {dialog?.kind === 'remove' && <RemoveDialog holding={dialog.h} onRemove={remove} onClose={done} />}
    </div>
  );
}

function RemoveDialog({ holding, onRemove, onClose }) {
  const [state, setState] = useState({});
  const confirm = async () => {
    setState({ busy: true });
    try {
      await onRemove(holding);
      onClose();
    } catch (error) {
      setState({ error: error.message });
    }
  };
  return (
    <Dialog title={`Remove ${holding.symbol}`} cancel="Keep it" onClose={onClose}>
      <p>
        This takes {shareCount(holding.quantity)} of {holding.name}, bought on {longDate(holding.date)}, out of your portfolio.
        You can&rsquo;t undo it, but you can add the holding again.
      </p>
      <button type="button" className="button" aria-busy={state.busy || undefined} disabled={state.busy} onClick={confirm}>Remove the holding</button>
      <p className="form-error" role="alert">{state.error}</p>
    </Dialog>
  );
}
