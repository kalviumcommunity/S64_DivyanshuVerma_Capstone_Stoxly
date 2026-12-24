import { useNewYork } from '../lib/market';
import GoogleMark from './GoogleMark';
import './Perks.css';

const HATCH = [0, 1, 2, 3, 4, 5, 6];

const Movers = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M4 40 20 10l16 30z" />
    {HATCH.slice(1, 6).map((i) => <path key={i} d={`M${4 + i * 5.3} 40V${i < 3 ? 40 - i * 9 : 40 - (6 - i) * 9}`} />)}
    <path className="ink" d="M28 26h32L44 56z" />
  </svg>
);

const Paper = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M8 10h40v44H14a6 6 0 0 1-6-6zM48 22h8v26a6 6 0 0 1-6 6h-4" />
    <path className="ink" d="M15 18h14v13H15z" />
    {HATCH.slice(0, 3).map((i) => <path key={i} d={`M34 ${19 + i * 5.5}h8`} />)}
    {HATCH.slice(0, 3).map((i) => <path key={i} d={`M15 ${37 + i * 5}h27`} />)}
  </svg>
);

const Clock = ({ time }) => {
  const [hours, minutes] = time.split(':').map(Number);
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true">
      <circle r="26" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0-22v-3" transform={`rotate(${i * 30})`} />)}
      <path className="hand" d="M0 0v-12" transform={`rotate(${hours * 30 + minutes / 2})`} />
      <path d="M0 0v-18" transform={`rotate(${minutes * 6})`} />
    </svg>
  );
};

export default function Perks() {
  const { time } = useNewYork();

  const perks = [
    ['Market movers', 'The day\u2019s three biggest gainers and three biggest losers.', <Movers key="i" />],
    ['News', 'Headlines about the shares you hold, and only those.', <Paper key="i" />],
    ['Market hours', `Open, closed or on holiday, by New York time. It is ${time} there now.`, <Clock key="i" time={time} />],
    ['Google sign-in', 'One tap, and no new password to remember.', <GoogleMark key="i" />],
  ];
  return (
    <section className="perks torn-above">
      <h2 data-see><span className="line"><span>In every account</span></span></h2>
      <ul>
        {perks.map(([name, text, icon], i) => (
          <li key={name} data-see>
            <div className="rise" style={{ '--i': i % 2 }}>
              <h3>{name}</h3>
              <p>{text}</p>
              {icon}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
