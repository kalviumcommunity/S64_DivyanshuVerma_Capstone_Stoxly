import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { COIN_STACKS } from '../lib/shares';
import Loader from './Loader';
import Logo from './Logo';
import './Shell.css';

// Forty coins of each company, more than any stack needs, and one of Stoxly's own.
const COINS = { ...Object.fromEntries(Object.keys(COIN_STACKS).map((ticker) => [ticker, 40])), '': 1 };

const TITLES = {
  '/': 'Stoxly: your US shares at live prices', '/login': 'Sign in to Stoxly', '/signup': 'Open a Stoxly account',
  '/dashboard': 'Your portfolio, Stoxly', '/dashboard/news': 'News about your shares, Stoxly',
};

const ShellContext = createContext({});

/** { stage, entered }: stage is null while it loads and false without WebGL; entered turns true once the loader is gone. */
export const useShell = () => useContext(ShellContext);

// All pages share one 3D stage, so the coins travel from page to page instead of reloading.
export default function Shell() {
  const host = useRef(null);
  const scroller = useRef(null);
  const [stage, setStage] = useState(null);
  const [progress, setProgress] = useState(0.05);
  const [entered, setEntered] = useState(false);
  const [loader, setLoader] = useState('on');
  const { pathname } = useLocation();
  const inside = pathname.startsWith('/dashboard');

  useEffect(() => {
    let gone = false, made;
    const step = () => setProgress((done) => Math.min(0.96, done + 0.45));
    const fonts = Promise.all([document.fonts.load('800 1em Besley'), document.fonts.load('1em "Public Sans"')]).then(step, step);
    const open = async () => {
      const { createStage, Lenis, reduced, ...directors } = await import('../stage');
      if (gone) return;
      made = Object.assign(createStage(host.current, COINS), directors);
      step();
      if (!reduced) {
        scroller.current = new Lenis({ lerp: 0.11 });
        scroller.current.stop();
        made.onTick = (time) => scroller.current?.raf(time * 1000);
        // The browser itself scrolls more smoothly than a page that is slow to draw.
        made.onSlow = () => { scroller.current?.destroy(); scroller.current = null; };
      }
      await fonts;
      if (!gone) setStage(made);
    };
    open().catch((error) => {
      console.warn('Stoxly runs without its 3D scene:', error);
      fonts.then(() => { if (!gone) setStage(false); });
    });
    return () => {
      gone = true;
      made?.destroy();
      scroller.current?.destroy();
      scroller.current = null;
    };
  }, []);

  // The page below has set up its scene by the time this runs, so the first frame is ready.
  useEffect(() => { if (stage !== null) setProgress(1); }, [stage]);
  useEffect(() => { if (entered) scroller.current?.start(); }, [entered]);
  useEffect(() => {
    document.title = TITLES[pathname] || 'Charts of your shares, Stoxly';
    if (scroller.current) scroller.current.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => document.documentElement.toggleAttribute('data-scrolled', window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.documentElement.removeAttribute('data-scrolled');
    };
  }, []);

  return (
    <ShellContext.Provider value={{ stage, entered }}>
      <div
        className="shell" data-flat={stage === false || undefined}
        onPointerDown={({ clientX, clientY }) => {
          document.documentElement.style.setProperty('--x', `${clientX}px`);
          document.documentElement.style.setProperty('--y', `${clientY}px`);
        }}
      >
        {!inside && (
          <header className="nav">
            <Link to="/" aria-label="Stoxly, home"><Logo /></Link>
            <nav aria-label="Account">
              {pathname !== '/login' && <Link to="/login" className="link">Sign in</Link>}
              {pathname !== '/signup' && <Link to="/signup" className="nav-open">Open <span>an </span>account</Link>}
            </nav>
          </header>
        )}
        <Outlet />
        <div ref={host} className="stage" data-part-of-page={inside || undefined} />
        {loader !== 'off' && (
          <Loader
            progress={progress} away={loader === 'away'} onGone={() => setLoader('off')}
            onDone={() => {
              setEntered(true);
              // The landing page carries on from the loader's last frame. Anywhere else it slides off.
              setLoader(stage && pathname === '/' ? 'off' : 'away');
            }}
          />
        )}
      </div>
    </ShellContext.Provider>
  );
}
