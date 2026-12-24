import { useEffect, useRef } from 'react';
import { keep, recall } from '../lib/store';
import { engrave, rosette, SOCKET } from '../stage/guilloche';
import './Loader.css';

const LEGEND = 'Welcome to Stoxly \u00b7 ';

// Engraves a rosette exactly as far as the page has loaded, then steps aside for the stage, which draws the same one.
export default function Loader({ progress, onDone, away, onGone }) {
  const canvas = useRef(null);
  const count = useRef(null);
  const latest = useRef();
  latest.current = { progress, onDone };

  useEffect(() => {
    const size = 2 * SOCKET.share * Math.min(document.documentElement.clientWidth, window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio, 2);
    const ctx = canvas.current.getContext('2d');
    canvas.current.width = canvas.current.height = Math.ceil(size * 1.04 * ratio);
    canvas.current.style.width = `${canvas.current.width / ratio}px`;
    ctx.translate(canvas.current.width / 2, canvas.current.height / 2);
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 1 / ratio;
    ctx.strokeStyle = 'rgb(12 59 53 / 0.5)';

    const lines = rosette();
    const seconds = recall('welcomed', 'sessionStorage') ? 0.5 : 1.7; // long enough to read once, short ever after
    keep('welcomed', true, 'sessionStorage');
    let drawn = 0, last = performance.now(), frame;
    const tick = (now) => {
      const next = Math.min(latest.current.progress, drawn + (now - last) / 1000 / seconds);
      last = now;
      if (next > drawn) {
        engrave(ctx, lines, size / 2, drawn, next);
        drawn = next;
        count.current.textContent = Math.round(drawn * 100);
      }
      if (drawn >= 1) latest.current.onDone();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className="loader" data-away={away || undefined} onTransitionEnd={(event) => event.target === event.currentTarget && onGone()}
      role="status" aria-label="Loading Stoxly" style={{ '--socket': SOCKET.share }}
    >
      <canvas ref={canvas} />
      <span ref={count} className="loader-count" aria-hidden="true">0</span>
      <span className="loader-legend" aria-hidden="true">
        {[...LEGEND.repeat(3)].map((letter, i, all) => (
          <i key={i} style={{ rotate: `${(i / all.length) * 360}deg` }}>{letter}</i>
        ))}
      </span>
    </div>
  );
}
