import gsap from 'gsap';
import { Quaternion, Vector3 } from 'three';
import { COIN_COLOURS, THICKNESS } from './coins';
import { frame } from './guilloche';
import { engraving, reduced } from './stage';

// Where the stacks stand beside the form: side, how far from the form to the edge of the screen, height on it.
const SPOTS = {
  META: [-1, 0.3, -0.13], AAPL: [-1, 0.32, 0.18], IBM: [-1, 0.62, 0.03], NFLX: [-1, 0.68, 0.26], AMZN: [-1, 0.62, -0.32],
  SPOT: [1, 0.26, 0.16], MSFT: [1, 0.3, -0.18], TSLA: [1, 0.54, -0.01], GOOGL: [1, 0.61, -0.34],
};

/** The desk seen from above: a form on it, nine stacks round it, as many coins high as `heights` says. */
export function createAuth(stage, root, heights) {
  const { view, desk, shadows } = stage;
  const coins = stage.coins.filter((coin) => coin.ticker in COIN_COLOURS);
  const slip = root.querySelector('[data-slip]');
  const leads = coins.filter((coin) => coin.slot === 0);
  const hops = Object.fromEntries(leads.map((coin) => [coin.ticker, 0]));
  const mood = { fall: 1, shy: 0 };
  let braid, radius = 0, roomy = true, spots = {}, next = 0, opened;

  function layout() {
    const { width: W, height: H } = view;
    const side = (W - slip.offsetWidth) / 2;
    roomy = side > 210;
    radius = roomy ? Math.min(66, side * 0.15) : slip.offsetWidth / 17;
    spots = Object.fromEntries(leads.map(({ ticker }, i) => {
      const [way, out, up] = SPOTS[ticker];
      // On a phone there is only room for a row of single coins, as wide as the form below it.
      return [ticker, roomy
        ? [way * (slip.offsetWidth / 2 + side * out), up * H]
        : [(i - 4) * radius * 1.875, H / 2 - slip.offsetTop + radius + 14]];
    }));

    clear();
    braid = engraving(frame(slip.offsetWidth, slip.offsetHeight, { inset: 20, corner: 22, depth: 7, wavelength: 46, strands: 8, twist: 1.4 }));
    braid.position.set(0, H / 2 - slip.offsetTop - slip.offsetHeight / 2, 0);
    braid.rotation.z = roomy ? 0.022 : 0; // the slip lies a little askew, see Account.css
    desk.add(braid);
  }

  function clear() {
    if (!braid) return;
    desk.remove(braid);
    braid.geometry.dispose();
    braid.material.dispose();
  }

  const spin = new Quaternion(), tilt = new Vector3(), Z = new Vector3(0, 0, 1);
  function update({ time }) {
    desk.position.y = window.scrollY;
    shadows.material.uniforms.strength.value = 0.6;
    opened ??= time;
    braid.set({ time: reduced ? 0 : time * 0.5, alpha: 0.88 * Math.min(1, Math.max(0, time - opened - 0.4)) });
    for (const coin of coins) {
      const height = roomy ? heights[coin.ticker] : 1;
      const k = height - 1 - coin.slot;
      if (k < 0) { coin.s = 0; continue; }
      const [x, y] = spots[coin.ticker];
      const fall = Math.min(1, Math.max(0, mood.fall * 1.9 - (k / 30) * 0.7 - coin.seed * 0.2));
      const hop = coin.slot ? 0 : hops[coin.ticker];
      const up = 4 * hop * (1 - hop);
      coin.shade = 1;
      coin.s = fall ? radius : 0;
      coin.p.set(
        x + Math.sin(k * 7.3 + coin.kind) * radius * 0.04,
        y + Math.cos(k * 5.1 + coin.kind) * radius * 0.04,
        (k + 0.5) * radius * THICKNESS + (1 - fall * fall) * 1500 + up * radius * 1.6,
      );
      coin.q.setFromAxisAngle(Z, coin.slot ? k * 2.3 + coin.kind : (coin.seed - 0.5) * 0.7);
      if (!coin.slot) {
        const turn = Math.PI * (mood.shy + 2 * hop);
        coin.p.z += Math.sin(Math.PI * mood.shy) * radius;
        coin.q.multiply(spin.setFromAxisAngle(tilt.set(1, coin.seed, 0).normalize(), turn));
      }
    }
    return true;
  }

  const watcher = new ResizeObserver(layout);
  watcher.observe(root);
  watcher.observe(slip); // grows when it has to show an error
  const flip = (ticker) => {
    if (reduced || hops[ticker]) return;
    gsap.fromTo(hops, { [ticker]: 0 }, { [ticker]: 1, duration: 0.55, ease: 'none', onComplete: () => { hops[ticker] = 0; } });
  };

  return {
    layout,
    update,
    press({ x, y }) {
      const hit = leads.find((coin) => {
        const nearer = view.distance / (view.distance - coin.at.p.z); // the camera makes a high coin look further out
        return Math.hypot(coin.at.p.x * nearer - x, coin.at.p.y * nearer - y) < coin.at.s * nearer;
      });
      if (hit) flip(hit.ticker);
    },
    /** One coin jumps for every letter typed. */
    tap() { flip(leads[next++ % leads.length].ticker); },
    /** The coins turn their backs while a password is typed. */
    lookAway(away) { gsap.to(mood, { shy: away ? 1 : 0, duration: reduced ? 0 : 0.6, ease: 'power2.inOut', overwrite: true }); },
    hold() { if (!reduced) mood.fall = 0; },
    welcome() { gsap.to(mood, { fall: 1, duration: reduced ? 0 : 1.7, ease: 'none', delay: 0.25 }); },
    destroy() {
      gsap.killTweensOf([mood, hops]);
      watcher.disconnect();
      clear();
    },
  };
}
