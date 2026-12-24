// Coins raining into a heap. Discs in two depth layers that only collide within their own layer, solved with
// position-based dynamics: move, push overlaps apart, read the velocity back from how far each one really went.
const GRAVITY = -2600;
const LAYERS = 2;

export function createPile(radii) {
  const discs = radii.map((r, i) => ({
    r, layer: i % LAYERS, x: 0, y: 0, px: 0, py: 0, turn: 0, spin: 0,
    tiltX: Math.sin(i * 12.9) * 0.34, tiltY: Math.cos(i * 7.7) * 0.34,
  }));
  let still = 0;

  function drop(width, ceiling) {
    still = 0;
    discs.forEach((d, i) => {
      const across = ((i * 0.618) % 1) - 0.5;
      d.x = d.px = across * (width - 2 * d.r);
      d.y = d.py = ceiling + d.r + (i / discs.length) * 1500 + (i % 5) * 40;
      d.turn = i * 2.4;
      d.spin = Math.sin(i * 3.3) * 3;
    });
  }

  /** Moves the coins on, the floor being y = 0. A moving pointer pushes them. Returns false once they are at rest. */
  function step(dt, width, pointer) {
    const stirring = pointer?.active && Math.hypot(pointer.vx, pointer.vy) > 0.5;
    if (stirring) still = 0;
    if (still > 40) return false;

    const steps = 3, h = dt / steps;
    let fastest = 0;
    for (let s = 0; s < steps; s++) {
      for (const d of discs) {
        const vx = (d.x - d.px) * 0.995, vy = (d.y - d.py) * 0.995;
        d.px = d.x;
        d.py = d.y;
        d.x += vx;
        d.y += vy + GRAVITY * h * h;
        d.turn += d.spin * h;
      }
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < discs.length; i++) {
          const a = discs[i];
          for (let j = i + LAYERS; j < discs.length; j += LAYERS) {
            const b = discs[j];
            const dx = b.x - a.x, dy = b.y - a.y, reach = a.r + b.r;
            if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
            const gap = Math.hypot(dx, dy) || 0.01;
            if (gap >= reach) continue;
            const push = ((reach - gap) / gap) * 0.5;
            a.x -= dx * push; a.y -= dy * push;
            b.x += dx * push; b.y += dy * push;
          }
          if (stirring) {
            const dx = a.x - pointer.x, dy = a.y - pointer.y, reach = a.r + 46;
            const gap = Math.hypot(dx, dy) || 0.01;
            if (gap < reach) { a.x += (dx / gap) * (reach - gap) * 0.2; a.y += (dy / gap) * (reach - gap) * 0.2; }
          }
          const wall = width / 2 - a.r;
          a.x = Math.min(wall, Math.max(-wall, a.x));
          if (a.y < a.r) {
            a.y = a.r;
            a.px += (a.x - a.px) * 0.2; // friction
          }
        }
      }
      for (const d of discs) {
        const moved = d.x - d.px;
        d.spin += (-moved / d.r / h - d.spin) * 0.12; // roll with the ground covered
        // Cap the speed so a deep overlap can't fire a coin off the screen.
        const speed = Math.hypot(moved, d.y - d.py), limit = 2400 * h;
        if (speed > limit) {
          d.px = d.x - (moved * limit) / speed;
          d.py = d.y - ((d.y - d.py) * limit) / speed;
        }
        fastest = Math.max(fastest, Math.min(speed, limit) / h);
      }
    }
    still = fastest < 26 ? still + 1 : 0;
    return true;
  }

  return { discs, drop, step };
}
