import './Coin.css';

const PICTURES = import.meta.glob('../assets/coins/*.webp', { eager: true, query: '?url', import: 'default' });

// A flat picture of a coin, for tables and lists. A company without its own coin gets a blank one with its initial.
export default function Coin({ symbol, ...rest }) {
  const picture = PICTURES[`../assets/coins/${symbol}.webp`];
  return (
    <span className="coin" aria-hidden="true" {...rest}>
      <img src={picture || PICTURES['../assets/coins/blank.webp']} alt="" width="160" height="160" />
      {!picture && <b>{symbol[0]}</b>}
    </span>
  );
}
