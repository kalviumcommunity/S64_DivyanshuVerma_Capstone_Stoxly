import { useEffect, useMemo, useRef } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import Coin from '../components/Coin';
import Logo from '../components/Logo';
import { useShell } from '../components/Shell';
import { api } from '../lib/api';
import { bySymbol } from '../lib/portfolio';
import { useSeen } from '../lib/seen';
import { recall } from '../lib/store';
import { usePortfolio } from '../lib/usePortfolio';
import Charts from './Charts';
import News from './News';
import Overview from './Overview';
import './Dashboard.css';

/** The front page of a paper about one portfolio, with a page of news and one of charts behind it. */
export default function Dashboard() {
  const root = useRef(null);
  const navigate = useNavigate();
  const { entered } = useShell();
  const returning = useRef(entered);
  const portfolio = usePortfolio();
  const { holdings, error, picture } = portfolio;
  const groups = useMemo(() => bySymbol(holdings || []), [holdings]);
  const name = recall('user')?.fullName;
  useSeen(root, entered);

  useEffect(() => {
    document.documentElement.dataset.tone = 'light';
    return () => { delete document.documentElement.dataset.tone; };
  }, []);

  if (error?.signedOut) return <Navigate to="/login" replace />;

  const signOut = async () => {
    localStorage.removeItem('user');
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); // leave either way
    navigate('/');
  };

  return (
    <div className="desk" ref={root} data-returning={returning.current || undefined}>
      <header className="nav">
        <Link to="/dashboard" aria-label="Stoxly, overview"><Logo /></Link>
        <nav className="tabs" aria-label="Portfolio">
          <NavLink to="/dashboard" end>Overview</NavLink>
          <NavLink to="/dashboard/news">News</NavLink>
          <NavLink to="/dashboard/charts">Charts</NavLink>
        </nav>
        <div className="account-menu">
          {picture ? <img src={picture} alt="" width="36" height="36" /> : name && <Coin symbol={name.trim().toUpperCase()} />}
          <button type="button" className="link" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main>
        <Routes>
          <Route index element={<Overview portfolio={portfolio} groups={groups} />} />
          <Route path="news" element={<News portfolio={portfolio} groups={groups} />} />
          <Route path="charts/:symbol?" element={<Charts portfolio={portfolio} groups={groups} />} />
        </Routes>
      </main>
      <footer className="imprint">Prices by Alpaca, charts by TradingView. Company names and logos belong to their owners.</footer>
    </div>
  );
}
