import { useState } from 'react';
import { api } from '../lib/api';
import { newYork } from '../lib/market';
import { inputDate } from '../lib/portfolio';
import './Form.css';

/**
 * Asks for a purchase, or corrects a `holding`, and checks that the share traded that day.
 * Then calls onSave({ symbol, quantity, date, closingPrice }).
 */
export default function HoldingForm({ label, holding, onSave }) {
  const [state, setState] = useState({});

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { symbol: typed, quantity, date } = Object.fromEntries(new FormData(form));
    const symbol = holding?.symbol || typed.trim().toUpperCase();
    setState({ busy: true });
    try {
      const { closingPrice } = await api(`/api/stock/price?symbol=${encodeURIComponent(symbol)}&date=${date}`);
      if (!closingPrice) throw new Error(`No closing price for ${symbol} that day. Check the ticker, and pick a day the US market was open.`);
      await onSave({ symbol, quantity: Number(quantity), date, closingPrice });
      form.reset();
      setState({});
    } catch (error) {
      setState({ error: error.message });
    }
  };

  return (
    <form className="holding-form" onSubmit={submit}>
      {!holding && (
        <label className="field">
          Ticker
          <input name="symbol" required maxLength="10" pattern="\s*[A-Za-z.]+\s*" title="Letters only, like AAPL" placeholder="NVDA" autoComplete="off" autoCapitalize="characters" spellCheck="false" />
        </label>
      )}
      <label className="field">
        Quantity
        <input name="quantity" type="number" required min="1" step="1" placeholder="10" inputMode="numeric" defaultValue={holding?.quantity} />
      </label>
      <label className="field">
        Bought on
        <input name="date" type="date" required min="2016-01-04" max={newYork().date} defaultValue={holding && inputDate(holding.date)} />
      </label>
      <button className="button" aria-busy={state.busy || undefined} disabled={state.busy}>{state.busy ? 'Looking up the price' : label}</button>
      <p className="form-error" role="alert">{state.error}</p>
    </form>
  );
}
