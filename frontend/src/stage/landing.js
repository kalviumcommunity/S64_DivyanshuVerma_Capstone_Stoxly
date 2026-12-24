import gsap from 'gsap';
import { Euler, Quaternion, Vector3 } from 'three';
import { COIN_COLOURS, THICKNESS } from './coins';
import { frame, rosette, SOCKET } from './guilloche';
import { createPile } from './pile';
import { rollAlong } from './roll';
import { engraving, reduced } from './stage';

const unit = gsap.utils.clamp(0, 1);
const span = (t, from, to) => unit((t - from) / (to - from));
const mix = (a, b, k) => a + (b - a) * k;
const inOut = (k) => k * k * (3 - 2 * k);
const step = reduced ? Math.round : inOut; // for what follows the scrollbar outside the pinned act
const out = (k) => 1 - (1 - k) ** 3;
const hop = (k) => 4 * k * (1 - k);
const TAU = Math.PI * 2;

// The pinned act, in screens scrolled: the page lies down, coins stack up, the page is pulled away, coins land.
const LIE_DOWN = [0.1, 1.2], RAIN = [0.42, 1.12], DROP = 1.16, PULL = 2.3, END = 4.4;

// Where each coin hovers in the hero: across from the centre in screens, up, height off the page, size.
// Beside a headline in one or two lines, "up" is a line and how many of its own radii the coin is above it: the top of
// the headline (0), the end of its first line (1), the space over the small print (2), its top (3) or its button (4).
// Over a column of text it runs from the small print (0) to the headline (1), and -1 is level with the button.
const WIDE = {
  TSLA: [0.365, [1, -1], 210, 1.2], AAPL: [0.212, [2, 1], 90, 1.02], META: [0.416, [2, 1], 60, 0.94],
  SPOT: [-0.395, [2, 1], 40, 0.68], NFLX: [-0.014, [3, 0.4], 50, 0.78], AMZN: [-0.088, [4, 0], 120, 0.86],
  GOOGL: [0.165, [0, 0.35], 30, 0.62], MSFT: [-0.13, [2, 1.05], 30, 0.6], IBM: [-0.22, [0, 0.3], 60, 0.66],
};
const HOVER = {
  wide: WIDE,
  low: { ...WIDE, META: [-0.26, [2, 1], 60, 0.94], GOOGL: [0.07, [0, 0.35], 30, 0.62] },
  column: {
    TSLA: [0.27, 0.5, 130, 1.42], AAPL: [-0.05, 0.44, 80, 1.2], META: [0.31, -1, 40, 1.15],
    SPOT: [-0.31, 0.4, 40, 1.05], NFLX: [0.12, 0.79, 30, 0.7], AMZN: [0.36, 1.2, 50, 1.02],
    GOOGL: [0.44, 0.86, 30, 0.62], MSFT: [-0.19, 0.76, 30, 0.68], IBM: [-0.42, 0.8, 30, 0.6],
  },
};

/**
 * Moves the coins and the paper through the landing page. `per` is dollars per coin, `line` the prices one coin
 * rides along, and onPass(i) reports each point of it that the coin reaches.
 */
export function createLanding(stage, root, { per, line, onPass }) {
  const { view, desk, shadows } = stage;
  const coins = stage.coins.filter((coin) => coin.ticker in COIN_COLOURS); // not those of a visitor's own shares
  const find = (name) => root.querySelector(`[data-${name}]`);
  const sheet = find('sheet'), board = find('board'), hero = find('hero'), scene = find('scene');
  const finale = find('finale'), floor = find('floor'), ride = find('ride'), track = find('track'), tag = find('tag');

  const seal = engraving(rosette());
  let braid;
  desk.add(seal);

  const leads = coins.filter((coin) => coin.slot === 0);
  const fillers = coins.filter((coin) => coin.slot > 0);
  let shares = [], wide = true, low = false, radius = 60, tall = 1, bared = 0;
  let docks = {}, track0, inside, rideAt, rideTop = 0, rideLength = 1, rider = 46, passed = -1, pileTop = 0, floorTop = 0;
  const spot = Object.fromEntries(leads.map((coin) => [coin.ticker, {
    hover: new Vector3(), size: 1, tilt: new Quaternion(), stack: new Vector3(), top: 0, count: 0,
    chart: new Vector3(), tails: false, flip: 0, near: 0,
  }]));

  const intro = { on: false, drop: 1, burst: 1, grow: 1, jolt: 0 };
  const mouse = new Vector3(); // x, y, presence
  let nod = 0, clock = 0;

  const mixed = [...coins].sort((a, b) => a.slot - b.slot || a.kind - b.kind);
  let heap = [], pile, askEnd = 0;
  const stir = { x: 0, y: 0, vx: 0, vy: 0, active: false };

  function layout() {
    const { width: W, height: H, distance: D } = view;
    root.style.setProperty('--screen', `${H}px`);
    scene.style.perspective = `${D}px`;
    wide = W > H * 1.05;
    low = H <= 500; // a phone held sideways, as in LandingPage.css
    // From here on the sheet lies below the menu, whose place comes from Shell.css.
    bared = 0.26 + (2.1 * ((low ? 24 : gsap.utils.clamp(30, 60, W * 0.04)) + 22)) / H;
    const scroll = window.scrollY;

    // Nine stacks: one row on a wide screen, three by three on a tall one.
    radius = wide ? Math.min(W * 0.042, H * 0.078) : Math.min(W * 0.088, H * 0.044);
    tall = radius * THICKNESS;
    const inOrder = [...shares].sort((a, b) => a.price - b.price);
    inOrder.forEach((share, i) => {
      const s = spot[share.symbol];
      const pitch = wide ? Math.min(W * 0.099, radius * 2.4) : W * 0.3;
      if (wide) s.stack.set((i - 4.1) * pitch, -H * 0.12, 0);
      else s.stack.set(((i % 3) - 1) * pitch, H * (0.2 - 0.27 * (2 - Math.floor(i / 3))) + H * 0.09, 0);
      const available = 1 + fillers.reduce((n, coin) => n + (coin.ticker === share.symbol), 0);
      s.count = Math.max(1, Math.min(available, Math.round(share.price / per)));
      s.top = (s.count - 0.5) * tall;
      s.tails = share.gain < 0;
      const label = root.querySelector(`[data-label="${share.symbol}"]`);
      label.style.translate = `${s.stack.x}px ${-s.stack.y + radius * 1.25}px`;
      // Three rows: small enough to end where the coins of the next row begin.
      label.style.fontSize = `${wide ? pitch * 0.19 : Math.min(pitch * 0.19, (H * 0.27 - radius * 2.25 - tall * 10.6) / 4.5)}px`;
    });

    // The same nine as a chart on the desk: height is the change since the purchase.
    const reach = Math.max(...shares.map((s) => Math.abs(s.percent)), 1);
    [...shares].sort((a, b) => a.percent - b.percent).forEach((share, i) => {
      const s = spot[share.symbol];
      const label = root.querySelector(`[data-result="${share.symbol}"]`);
      if (wide) {
        s.chart.set((i - 4) * W * 0.098, -H * 0.07 + (share.percent / reach) * H * (low ? 0.16 : 0.235), 0);
        const beyond = Math.sign(share.percent || 1) * (radius * 0.86 + (low ? 27 : 40));
        label.style.translate = `${s.chart.x}px ${-s.chart.y - beyond}px`;
      } else {
        s.chart.set((share.percent / reach) * W * 0.3, H * 0.1 - (8 - i) * H * 0.066, 0);
        label.style.translate = `${s.chart.x + (share.percent < 0 ? 1 : -1) * (radius * 0.9 + 44)}px ${-s.chart.y}px`;
      }
    });

    placeHovering(W, H, D);

    root.querySelectorAll('[data-quiet]').forEach((block, i) => seal.material.uniforms.quiet.value[i].set(
      block.offsetLeft + block.offsetWidth / 2 - W / 2, H / 2 - block.offsetTop - block.offsetHeight / 2,
      block.offsetWidth / 2, block.offsetHeight / 2,
    ));

    if (braid) { desk.remove(braid); braid.geometry.dispose(); braid.material.dispose(); }
    const small = W < 768 || low;
    braid = engraving(frame(W, H, small
      ? { inset: 17, corner: 20, depth: 5.5, wavelength: 38, strands: 9, twist: 1.2 }
      : { inset: 30, corner: 34, depth: 12, wavelength: 72, strands: 9, twist: 1.5 }));
    desk.add(braid);

    const place = (element) => {
      const box = element.getBoundingClientRect();
      return { x: box.left + box.width / 2 - W / 2, y: box.top + scroll + box.height / 2, r: box.width / 2, top: box.top + scroll };
    };
    docks = Object.fromEntries([...root.querySelectorAll('[data-dock]')].map((cell) => [cell.dataset.dock, { cell, ...place(cell) }]));
    pileTop = place(finale).top;
    floorTop = place(floor).top;
    const ask = finale.querySelector('.button');
    askEnd = pileTop + ask.offsetTop + ask.offsetHeight;

    rideTop = place(ride).top;
    rideLength = Math.max(1, ride.offsetHeight - H);
    rider = Math.min(52, W * 0.068, H * 0.075);
    track0 = { x: track.offsetLeft - W / 2, y: track.offsetTop + track.offsetHeight };
    const half = tag.offsetWidth / 2 + 20;
    inside = gsap.utils.clamp(half - track.offsetLeft, W - half - track.offsetLeft);
    rideAt = rollAlong(line.map((p) => [p.x * track.offsetWidth, p.y * track.offsetHeight]), rider);
  }

  // Measured against the text, so that no coin covers the small print, whatever the shape of the window.
  function placeHovering(W, H, D) {
    const h1 = hero.querySelector('h1'), foot = hero.querySelector('.hero-foot'), lead = hero.querySelector('.hero-lead');
    const column = getComputedStyle(foot).flexDirection === 'column';
    const top = H / 2 - h1.offsetTop, print = H / 2 - foot.offsetTop, gap = top - h1.offsetHeight - print;
    const level = print - lead.offsetHeight + hero.querySelector('.button').offsetHeight / 2;
    const lines = [top, top - h1.offsetHeight / (low ? 1 : 2), print + Math.max(0, gap - radius * 2) / 2, print, level];
    const good = h1.querySelectorAll('.word')[1], right = foot.offsetLeft + foot.offsetWidth;
    const beside = right - good.offsetLeft - good.offsetWidth; // the headline
    const fit = low ? gsap.utils.clamp(0.7, 1, gap / radius / 2.6) : 1;
    leads.forEach((coin, i) => {
      const s = spot[coin.ticker];
      const [x, y, z, size] = HOVER[column ? 'column' : low ? 'low' : 'wide'][coin.ticker];
      s.size = size * fit;
      s.tilt.setFromEuler(new Euler(0.32 * Math.sin(i * 2.1), 0.34 * Math.cos(i * 1.7), 0.2 * Math.sin(i * 4.2)));
      if (column) { s.hover.set(x * W, y < 0 ? level : print + Math.max(y * gap, radius * s.size * 1.1), z); return; }
      const lift = (z * H) / 900, nearer = D / (D - lift), r = radius * s.size * 1.18 * nearer * 1.04; // as it looks from the camera
      s.hover.set(x * W, Math.max(lines[y[0]] + y[1] * r, y[0] < 3 ? print + r : -H), lift);
      if (coin.ticker === 'META' && !low && beside > r * 1.6) s.hover.set(right - beside / 2 - W / 2, (top + lines[1]) / 2, lift);
      s.hover.x /= nearer;
      s.hover.y /= nearer;
    });
  }

  // Everything below works in the space of the desk: x right, y up the page, z off the paper.
  const spin = new Quaternion(), axis = new Vector3(), aim = new Vector3(), still = new Quaternion();
  const Z = new Vector3(0, 0, 1);
  const turnAbout = (angle, by) => spin.setFromAxisAngle(axis.set(Math.cos(angle), Math.sin(angle), 0), by);

  function onStack(coin, k) {
    const s = spot[coin.ticker];
    // Nobody stacks coins perfectly.
    coin.p.set(
      s.stack.x + Math.sin(k * 7.3 + coin.kind) * radius * 0.035,
      s.stack.y + Math.cos(k * 5.1 + coin.kind) * radius * 0.035,
      (k + 0.5) * tall,
    );
    coin.q.setFromAxisAngle(Z, k * 2.3 + coin.kind);
    coin.s = radius;
  }

  function moveFiller(coin, t, H) {
    const s = spot[coin.ticker];
    // Slot 0 is the lead on top. Counting down from there draws a stack front to back, so hidden faces cost nothing.
    const k = s.count - 1 - coin.slot;
    if (k < 0 || t < RAIN[0] || t > PULL + 0.98) { coin.s = 0; return; }
    onStack(coin, k);
    const lands = mix(RAIN[0], RAIN[1], (k + coin.seed * 3) / 31);
    const fall = span(t, lands, lands + 0.26);
    if (fall < 1) {
      coin.p.z += (1 - fall * fall) * H * 1.5;
      coin.q.multiply(turnAbout(coin.seed * TAU, (1 - fall) * 5));
      if (!fall) coin.s = 0;
    }
    const toss = span(t, PULL + 0.06 + coin.seed * 0.1, PULL + 0.98);
    if (toss > 0) {
      const way = (coin.seed * 13.7 + k) * 2.4, far = H * (0.35 + 0.9 * coin.seed);
      // Dragged towards the reader with the page, and thrown up: together that is straight at the camera.
      coin.p.x += Math.cos(way) * far * toss;
      coin.p.y -= H * (0.7 + 0.8 * coin.seed) * toss + H * 0.04 * hop(Math.min(1, toss * 4) / 2);
      coin.p.z += H * (0.25 + 1.5 * Math.abs(Math.sin(way))) * hop(toss * 0.5) + H * 0.5 * toss;
      coin.q.premultiply(turnAbout(way, toss * (9 + coin.seed * 12)));
      if (toss === 1) coin.s = 0;
    }
  }

  function moveLead(coin, i, t, time, H) {
    const s = spot[coin.ticker];
    const lie = inOut(span(t, LIE_DOWN[0] + i * 0.012, 0.95));
    const drop = span(t, DROP + i * 0.018, DROP + i * 0.018 + 0.2);

    // Hovering over the headline, drifting, leaning towards the pointer.
    const drift = time * 0.55 + coin.seed * 20;
    onStack(coin, s.count - 1);
    aim.copy(s.hover);
    aim.z += Math.sin(drift) * 14;
    aim.y += Math.cos(drift * 0.8) * 7;
    const stackX = coin.p.x, stackY = coin.p.y, stackZ = coin.p.z;
    coin.p.lerpVectors(aim, coin.p.setZ(stackZ + H * 0.42 + i * 12), lie);
    if (drop > 0) coin.p.set(stackX, stackY, stackZ + (1 - drop * drop) * (H * 0.42 + i * 12));
    coin.s = mix(radius * s.size * (wide ? 1.18 : 1), radius, lie);
    still.copy(s.tilt)
      .multiply(spin.setFromAxisAngle(axis.set(0.7, 0.7, 0), Math.sin(drift * 1.3) * 0.1))
      .slerp(spin.setFromAxisAngle(Z, 0), drop > 0 ? 1 : lie * 0.75);
    coin.q.copy(still);
    if (drop > 0 && drop < 1) coin.q.multiply(turnAbout(coin.seed * 9, (1 - drop) * Math.PI * 2));

    // Heads or tails.
    const from = PULL + 0.08 + i * 0.022;
    const toss = span(t, from, from + 0.86);
    if (toss > 0) {
      const slide = inOut(toss);
      coin.p.set(
        mix(stackX, s.chart.x, slide),
        mix(stackY, s.chart.y, slide) - H * 0.05 * hop(Math.min(1, toss * 3)),
        mix(stackZ, tall / 2, toss) + hop(toss) * H * (0.3 + coin.seed * 0.25),
      );
      coin.s = mix(radius, radius * (wide ? 0.86 : 0.62), toss);
      coin.q.copy(turnAbout(coin.seed * 5, out(toss) * (TAU * 2 + (s.tails ? Math.PI : 0))));
    }
  }

  // Leans a resting coin towards the pointer and lets a click flip it.
  function attend(coin, dt, amount) {
    const s = spot[coin.ticker];
    const dx = mouse.x - coin.p.x, dy = mouse.y - coin.p.y;
    const gap = Math.hypot(dx, dy), range = coin.s * 3.2;
    const near = amount * mouse.z * inOut(unit(1 - gap / range));
    s.near += (near - s.near) * Math.min(1, dt * 9);
    if (s.near > 0.002) {
      coin.p.z += s.near * coin.s * 0.5;
      coin.p.x -= (dx / (gap || 1)) * s.near * coin.s * 0.22;
      coin.p.y -= (dy / (gap || 1)) * s.near * coin.s * 0.22;
      coin.q.premultiply(spin.setFromAxisAngle(axis.set(-dy, dx, 0).normalize(), s.near * 0.55));
    }
    if (s.flip) {
      coin.p.z += hop(s.flip % 1) * 260;
      coin.q.premultiply(turnAbout(coin.seed * 6, out(s.flip % 1) * TAU * 2));
    }
  }

  // From the chart into the rows of the table, then out of sight: the row shows a picture of the coin from there on.
  function dock(coin, i, scroll, H) {
    const target = docks[coin.ticker];
    if (!target) return;
    const over = scroll - END * H;
    const k = step(span(scroll, END * H + H * (0.1 + i * 0.035), target.y - H * 0.6));
    if (over > 0) coin.p.y += over;
    if (k > 0) {
      aim.set(target.x, H / 2 - (target.y - scroll), 0);
      coin.p.lerp(aim, k);
      coin.p.z += hop(k) * H * 0.3;
      coin.s = mix(coin.s, target.r, k);
      still.copy(coin.q).slerp(spin.setFromAxisAngle(Z, 0), k);
      coin.q.copy(still).multiply(turnAbout(coin.seed * 8, (1 - k) * k * 9));
    }
    // One of them leaves its row again to ride the price line.
    const leave = coin.ticker === 'AAPL' ? step(span(scroll, rideTop - H * 0.85, rideTop - H * 0.05)) : 0;
    if (leave > 0) follow(coin, leave, scroll, H);
    const landed = k === 1 && !leave;
    if (landed) coin.s = 0;
    if (target.landed !== landed) {
      target.landed = landed;
      target.cell.toggleAttribute('data-landed', landed);
    }
  }

  function follow(coin, leave, scroll, H) {
    const pinned = Math.min(rideLength, Math.max(0, scroll - rideTop));
    const progress = reduced ? 1 : span(pinned / rideLength, 0.03, 0.9);
    const { x, y, turn } = rideAt(progress);
    const top = rideTop - scroll + pinned;
    aim.set(track0.x + x, H / 2 - top - track0.y + y, rider * 0.4);
    coin.p.lerp(aim, leave);
    coin.p.z += hop(leave) * H * 0.35;
    coin.s = mix(coin.s, rider, leave);
    coin.shade = 0;
    // Stands on its edge, turned a little so that its rim shows.
    coin.q.setFromAxisAngle(axis.set(0, 1, 0), 0.5 * leave).multiply(spin.setFromAxisAngle(Z, turn + (1 - leave) * 7));
    ride.style.setProperty('--ride', x / track.offsetWidth);
    tag.style.translate = `${inside(x).toFixed(1)}px ${(-y - rider).toFixed(1)}px`;
    const near = (p) => Math.abs(p.x * track.offsetWidth - x);
    const point = line.reduce((best, p, i) => (near(p) < near(line[best]) ? i : best), 0);
    if (point !== passed) onPass(passed = point);
  }

  function movePile(dt, scroll, H, W, pointer) {
    const showing = scroll > pileTop - H * 0.35;
    if (scroll < pileTop - H) { pile = null; return false; }
    if (showing && !pile) {
      // Two layers, each of as many rows as fit under the button.
      const size = W < 600 ? 23 : gsap.utils.clamp(23, 38, H * 0.045);
      const rows = 1 + Math.max(0, Math.floor((Math.min(floorTop - askEnd, H * 0.28) - size * 3.2) / (size * 2.3)));
      heap = mixed.slice(0, Math.round((rows * 1.75 * W) / (size * 2.6)));
      pile = createPile(heap.map((_, i) => size * (1 + 0.62 * ((i * 0.618) % 1))));
      pile.drop(W, H * 1.05);
      if (reduced) for (let i = 0; i < 1500 && pile.step(1 / 60, W); i++);
    }
    if (!pile) return false;
    const ground = H / 2 - (floorTop - scroll); // the footer's edge, in the space of the desk
    const x = pointer.x, y = pointer.y - ground;
    stir.vx = x - stir.x; stir.vy = y - stir.y; stir.x = x; stir.y = y; stir.active = pointer.active;
    const steps = Math.ceil(dt * 40); // a slow frame counts as several quick ones, or the heap comes apart
    for (let i = 0; i < steps; i++) pile.step(dt / steps, W, stir);
    heap.forEach((coin, i) => {
      const disc = pile.discs[i];
      coin.p.set(disc.x, disc.y + ground, 30 + disc.layer * disc.r * 0.55);
      coin.q.setFromEuler(new Euler(disc.tiltX, disc.tiltY + (i % 3 ? 0 : Math.PI), 0)).multiply(spin.setFromAxisAngle(Z, i % 3 ? disc.turn : -disc.turn));
      coin.s = disc.r;
      coin.shade = 0;
    });
    return true;
  }

  let captioned, toned;
  function tellDom(t) {
    // Which caption is up, and whether the bar above it sits on the sheet, on the desk or on a page that scrolls under it.
    const caption = t < 0.95 ? '' : t < PULL - 0.02 ? 'stacks' : t > PULL + 0.7 ? 'toss' : '';
    if (caption !== captioned) root.dataset.caption = captioned = caption;
    const y = window.scrollY + 60;
    const onDesk = y < (END + 1) * view.height || (y > rideTop && y < rideTop + ride.offsetHeight);
    const tone = t < bared ? 'sheet' : onDesk ? 'dark' : 'light';
    if (tone !== toned) document.documentElement.dataset.tone = toned = tone;
  }

  function update({ dt, pointer }) {
    const { width: W, height: H, distance: D } = view;
    const scroll = window.scrollY;
    let t = scroll / H;
    if (reduced && t < END) t = t < 0.55 ? 0 : t < PULL + 0.2 ? 1.8 : 3.6; // three stills instead of a film
    clock = reduced ? 0 : clock + dt;
    tellDom(t);

    for (const coin of coins) { coin.shade = 1; if (t > END) coin.s = 0; }
    if (movePile(dt, scroll, H, W, pointer)) {
      seal.visible = braid.visible = false;
      desk.position.set(0, 0, 0);
      desk.rotation.set(0, 0, 0);
      return true;
    }

    // The page as a sheet of paper on a desk. The same numbers move the DOM and the 3D scene.
    const lie = inOut(span(t, ...LIE_DOWN)), climb = inOut(span(t, PULL + 0.04, PULL + 0.8));
    const level = 1 - inOut(span(t, END - 0.6, END - 0.08));
    const lean = mix(lie * (wide ? 1.07 : 0.92), wide ? 0.4 : 0.3, climb) * level + nod + intro.jolt;
    const yaw = (mix(lie * -0.13, 0.05, span(t, 1.1, PULL)) + climb * -0.05) * level;
    const back = (lie * (wide ? 0.12 : 0.2) * (1 - climb) + climb * 0.06) * D * level;
    const down = lie * (1 - climb) * H * (wide ? 0.13 : 0.1);
    const pull = span(t, PULL, PULL + 0.34) ** 2 * H * 2.2;
    if (t < END + 1.2) {
      desk.position.set(0, -down, -back);
      desk.rotation.set(-lean, 0, -yaw);
      const move = `translate3d(0,${down.toFixed(2)}px,${(-back).toFixed(2)}px) rotateX(${lean.toFixed(4)}rad) rotateZ(${yaw.toFixed(4)}rad)`;
      sheet.style.transform = `${move} translateY(${pull.toFixed(1)}px)`;
      sheet.style.visibility = pull >= H * 2.2 ? 'hidden' : '';
      board.style.transform = move;
      hero.style.opacity = 1 - span(t, 0.12, 0.5);
      hero.style.visibility = t > 0.5 ? 'hidden' : '';
      root.style.setProperty('--printed', span(t, 0.75, 1.1).toFixed(3));
      root.style.setProperty('--scored', span(t, PULL + 0.75, PULL + 1.05).toFixed(3));
    }

    mouse.x += (pointer.x - mouse.x) * Math.min(1, dt * 10);
    mouse.y += (pointer.y - mouse.y) * Math.min(1, dt * 10);
    mouse.z += ((pointer.active && !reduced ? 1 : 0) - mouse.z) * Math.min(1, dt * 4);

    const calm = 1 - span(t, 0.05, 0.45);
    seal.visible = calm > 0;
    const R = Math.min(W, H);
    const small = intro.grow < 0.5; // blended like the loader's, which it takes over from; the two inks match halfway
    seal.blend(small);
    seal.set({
      time: clock * 0.35, alpha: (small ? mix(0.5, 0.3, intro.grow * 2) : mix(0.56, 0.38, intro.grow)) * calm,
      scale: mix(R * SOCKET.share, Math.max(W * 0.5, R * 0.62), intro.grow),
    });
    seal.material.uniforms.loupe.value.set(mouse.x, mouse.y, mouse.z * 0.5 * intro.grow);
    braid.visible = pull < H * 2.2;
    braid.position.y = -pull;
    braid.set({ time: clock * 0.6, depth: Math.max(0, intro.grow) });
    braid.material.uniforms.alpha.value = 0.88 * unit(intro.grow * 4);
    braid.material.uniforms.loupe.value.set(mouse.x, mouse.y, mouse.z * 0.35 * calm);

    shadows.material.uniforms.strength.value = mix(0.4, 0.62, climb);

    const riding = scroll > rideTop - H && scroll < rideTop + rideLength + H;
    if (riding || scroll < rideTop) {
      for (const coin of fillers) moveFiller(coin, t, H);
      leads.forEach((coin, i) => {
        moveLead(coin, i, t, clock, H);
        attend(coin, dt, t < 0.1 ? 1 : t > PULL + 0.95 && t < END ? 0.8 : 0);
        if (intro.on) arrive(coin, i, H);
        else dock(coin, i, scroll, H);
      });
    }
    return t <= END + 1 || coins.some((coin) => coin.s > 0);
  }

  // The welcome: one coin is tossed in from above the screen, lands in the loader's rosette, and nine come out.
  const spare = new Vector3(), home = new Quaternion();
  function arrive(coin, i, H) {
    const first = coin.ticker === 'AAPL';
    const socket = Math.min(view.width, H) * SOCKET.share * SOCKET.hole;
    const k = out(span(intro.burst, i * 0.025, 0.8 + i * 0.022));
    spare.copy(coin.p);
    home.copy(coin.q);
    if (first) coin.p.set(0, (1 - intro.drop) * H * 0.27, socket * 0.1 + (1 - intro.drop ** 2) * H * 1.05).lerp(spare, k);
    else coin.p.set(0, 0, 0).lerp(spare, k);
    coin.p.z += hop(k) * H * (0.18 + coin.seed * 0.12);
    coin.s = first ? mix(socket * 0.86, coin.s, k) : coin.s * unit(k * 5) * (intro.burst > 0 ? 1 : 0);
    still.setFromAxisAngle(Z, 0).multiply(turnAbout(0.6, (1 - intro.drop) * 11));
    coin.q.copy(still).slerp(home, k).multiply(turnAbout(i * 1.9, (1 - k) * k * 14));
  }

  let film;
  const director = {
    layout,
    update,
    press({ x, y }) {
      const t = window.scrollY / view.height;
      if (reduced || intro.on || (t > 0.1 && (t < PULL + 0.95 || t > END))) return;
      const hit = leads.find((coin) => Math.hypot(coin.at.p.x - x, coin.at.p.y - y) < coin.at.s * 1.2);
      if (hit && !spot[hit.ticker].flip) {
        gsap.fromTo(spot[hit.ticker], { flip: 0 }, { flip: 1, duration: 1.05, ease: 'none', onComplete: () => { spot[hit.ticker].flip = 0; } });
      }
    },
    setShares(next) { shares = next; if (view.width) layout(); },
    /** Hold everything back so the first frame matches the loader's last one. */
    hold() { if (!reduced) Object.assign(intro, { on: true, drop: 0, burst: 0, grow: 0 }); },
    welcome(onImpact) {
      if (reduced) { onImpact(); return; }
      const ripple = seal.material.uniforms.ripple.value;
      film = gsap.timeline({ onComplete: () => { intro.on = false; } })
        .to(intro, { drop: 1, duration: 0.62, ease: 'none' })
        .call(onImpact)
        .set(ripple, { x: 0, y: 34 })
        .to(ripple, { x: 1500, y: 0, duration: 1.3, ease: 'power1.out' })
        .fromTo(intro, { jolt: 0.05 }, { jolt: 0, duration: 1.1, ease: 'elastic.out(1, 0.3)', immediateRender: false }, '<')
        .to(intro, { grow: 1, duration: 1.7, ease: 'expo.inOut' }, '<-0.25')
        .to(intro, { burst: 1, duration: 1.7, ease: 'none' }, '<0.42');
    },
    /** The page lifts its lower edge now and then, to show that it is a sheet and not a screen. */
    nudge() {
      if (reduced || window.scrollY > 4) return;
      gsap.timeline()
        .to({}, { duration: 0.75, onUpdate() { nod = 0.085 * inOut(this.progress()); } })
        .to({}, { duration: 1.1, onUpdate() { nod = 0.085 * (1 - gsap.parseEase('bounce.out')(this.progress())); } });
    },
    destroy() {
      film?.kill();
      for (const lines of [seal, braid]) { desk.remove(lines); lines.geometry.dispose(); lines.material.dispose(); }
      watcher.disconnect();
      delete document.documentElement.dataset.tone;
    },
  };

  const watcher = new ResizeObserver(() => { if (shares.length) layout(); });
  watcher.observe(root);
  return director;
}
