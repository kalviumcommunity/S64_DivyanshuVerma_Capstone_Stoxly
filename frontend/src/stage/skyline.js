import { Quaternion, Vector3 } from 'three';
import { THICKNESS } from './coins';
import { reduced } from './stage';

const MOST = 40; // coins made of each share, more than any stack needs
const LEAN = 1.17; // how far the page lies back under the stacks, in radians
const FALL = 0.55; // seconds from the top of the screen to the page
const LETTING_GO = 0.03; // seconds between two coins of a stack

const clamp = (x) => Math.min(1, Math.max(0, x));

/**
 * Stacks of coins that stand on the page, one on every [data-stack] of `root`. Until there are any, Stoxly's own coin
 * spins there. The canvas is part of the page here, so scrolling moves nothing and a settled scene costs nothing.
 */
export function createSkyline(stage, root) {
  const { view, desk, coins, shadows } = stage;
  let counts = {}, places = {}, radius = 40, big = 90;
  let raised = null, spinning = true, standing = 1, turned = 0, alone = 1, moved = false;
  const lifts = {};
  const states = new Map(); // coin -> { fall 0..1, wait, x }
  const stateOf = (coin) => states.get(coin) || states.set(coin, { fall: 0, wait: 0, x: null }).get(coin);

  function layout() {
    const region = root.querySelector('[data-skyline]');
    if (!region) return;
    const box = region.getBoundingClientRect(), below = parseFloat(getComputedStyle(region).paddingBottom); // the labels
    const room = box.height - below, base = box.top + window.scrollY + room;
    const stands = [...region.querySelectorAll('[data-stack]')];
    const most = Math.max(...Object.values(counts), 1);
    radius = Math.min(stands[0]?.offsetWidth * 0.4 || 74, 74, room / (most * THICKNESS + 1.1));
    big = room < 100 ? 0 : Math.min(110, room * 0.32); // no room, no coin
    desk.position.set(0, view.height / 2 - base + radius * 0.55, 0);
    desk.rotation.set(-LEAN, 0, 0);
    places = Object.fromEntries(stands.map((stand) => {
      const { left, width } = stand.getBoundingClientRect();
      return [stand.dataset.stack, left + width / 2 - view.width / 2];
    }));
  }

  const spin = new Quaternion(), axis = new Vector3();
  const about = (x, y, z, angle) => spin.setFromAxisAngle(axis.set(x, y, z), angle);

  function update({ time, dt }) {
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 9);
    const high = view.height * 1.3, tall = radius * THICKNESS;
    let moving = false;
    shadows.material.uniforms.strength.value = 0.42;
    const follow = (from, to) => {
      const next = Math.abs(to - from) < 0.002 ? to : from + (to - from) * ease;
      if (next !== from) moving = true;
      return next;
    };
    for (const ticker of Object.keys(counts)) lifts[ticker] = follow(lifts[ticker] || 0, raised === ticker ? 1 : 0);

    for (const coin of coins) {
      const count = counts[coin.ticker] || 0, state = stateOf(coin);
      const goal = coin.slot < count ? 1 : 0;
      if (state.wait > 0 && !reduced) { state.wait -= dt; moving = true; }
      else if (state.fall !== goal) { state.fall = reduced ? goal : clamp(state.fall + (goal ? dt : -dt) / FALL); moving = true; }
      if (!state.fall) { coin.s = 0; state.x = null; continue; }

      const x = places[coin.ticker] ?? state.x;
      state.x = state.x === null ? x : follow(state.x, x);
      const lift = lifts[coin.ticker] || 0, top = coin.slot === count - 1;
      coin.s = radius;
      coin.shade = 1;
      coin.p.set(
        state.x + Math.sin(coin.slot * 7.3 + coin.kind) * radius * 0.04,
        Math.cos(coin.slot * 5.1 + coin.kind) * radius * 0.04,
        (coin.slot + 0.5) * tall * (1 + lift * 0.4) + (1 - state.fall ** 2) * high,
      );
      if (top) {
        // The top coin gets up and shows its face.
        coin.p.z += lift * radius * 1.1;
        coin.q.copy(about(1, 0, 0, lift * LEAN * 0.9)).multiply(about(0, 1, 0, reduced ? 0 : Math.sin(time * 2.4) * 0.4 * lift))
          .multiply(about(0, 0, 1, (coin.seed - 0.5) * 0.5 * (1 - lift)));
        if (lift > 0.01 && !reduced) moving = true;
      } else coin.q.copy(about(0, 0, 1, coin.slot * 2.3 + coin.kind));
      if (state.fall < 1) coin.q.multiply(about(Math.cos(coin.seed * 9), Math.sin(coin.seed * 9), 0, (1 - state.fall) * 5));
    }

    // Stoxly's coin, spinning on its edge while the portfolio is on its way, and lying down when there is none.
    const own = coins.find((coin) => !coin.ticker);
    alone = follow(alone, Object.keys(counts).length ? 0 : 1);
    standing = follow(standing, spinning ? 1 : 0);
    if (alone > 0.01) {
      if (spinning && !reduced) { turned += dt * 5.2; moving = true; }
      own.s = big;
      own.shade = 1;
      own.p.set(0, 0, big * (standing + (1 - standing) * THICKNESS / 2) + (1 - alone) * high);
      own.q.copy(about(0, 0, 1, turned)).multiply(about(1, 0, 0, (Math.PI / 2) * standing));
    } else own.s = 0;
    return moving || null;
  }

  const watcher = new ResizeObserver(() => { layout(); moved = true; });
  watcher.observe(root);

  return {
    layout,
    update: (state) => {
      const answer = update(state) || moved || null;
      moved = false;
      return answer;
    },
    /** [{ symbol, coins }]: coins rain down where there are too few and take off where there are too many. */
    setStacks(next) {
      const before = counts;
      counts = Object.fromEntries(next.map((stack) => [stack.symbol, stack.coins]));
      next.forEach(({ symbol }, i) => {
        stage.mint(symbol, MOST);
        const had = before[symbol] || 0;
        for (const coin of coins) {
          if (coin.ticker === symbol && coin.slot >= had) stateOf(coin).wait = (had ? 0 : i * 0.08) + (coin.slot - had) * LETTING_GO;
        }
      });
      layout();
      moved = true;
    },
    raise(symbol) { raised = symbol; },
    spin(on) { spinning = on; },
    destroy() { watcher.disconnect(); },
  };
}
