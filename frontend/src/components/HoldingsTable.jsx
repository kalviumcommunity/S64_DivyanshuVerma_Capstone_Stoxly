import { longDate, money, signedMoney, signedPercent, sumUp } from '../lib/portfolio';
import Coin from './Coin';
import './HoldingsTable.css';

/** Priced holdings, one row each. `dock` marks the coins the 3D scene lands on, `actions` adds a last column. */
export default function HoldingsTable({ caption, holdings, dock, actions }) {
  const total = sumUp(holdings);
  const change = (h) => (h.gain < 0 ? 'loss' : 'gain');
  return (
    <table className="holdings">
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Share</th>
          <th scope="col" className="wide-only">Quantity</th>
          <th scope="col" className="wide-only">Bought at</th>
          <th scope="col" className="wide-only">Last price</th>
          <th scope="col">Value</th>
          <th scope="col">On paper</th>
          {actions && <th scope="col" className="holding-actions"><span className="visually-hidden">Actions</span></th>}
        </tr>
      </thead>
      <tbody>
        {holdings.map((h) => (
          <tr key={h._id || h.symbol + h.date}>
            <th scope="row">
              <span className="holding">
                <Coin symbol={h.symbol} data-dock={dock?.includes(h.symbol) && !h.own ? h.symbol : undefined} />
                <span>
                  <b>{h.symbol}</b>
                  <small className="wide-only">{h.name}</small>
                  <small className="narrow-only">{h.quantity} at {h.paid ? money(h.paid) : 'unknown price'}</small>
                  {actions && <span className="holding-actions">{actions(h)}</span>}
                </span>
              </span>
            </th>
            <td className="wide-only">{h.quantity}</td>
            <td className="wide-only">{h.paid ? money(h.paid) : 'No price'}<small>{longDate(h.date)}</small></td>
            <td className="wide-only">{money(h.price)}</td>
            <td>{money(h.value)}</td>
            <td className={change(h)}>{h.paid ? signedMoney(h.gain) : '\u2013'}<small>{h.paid ? signedPercent(h.percent) : 'No price'}</small></td>
            {actions && <td className="holding-actions">{actions(h)}</td>}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td className="wide-only" />
          <td className="wide-only">{money(total.cost)}</td>
          <td className="wide-only" />
          <td>{money(total.value)}</td>
          <td className={change(total)}>{signedMoney(total.gain)}<small>{signedPercent(total.percent)}</small></td>
          {actions && <td className="holding-actions" />}
        </tr>
      </tfoot>
    </table>
  );
}
