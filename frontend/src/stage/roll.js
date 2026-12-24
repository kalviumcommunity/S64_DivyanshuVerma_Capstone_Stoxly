/**
 * The way a coin's centre moves when it rolls along a line of [x, y] points, y up. It touches the line wherever
 * the line first reaches it, so the path is the line inflated by the coin's radius.
 * Returns (progress 0..1) => { x, y, turn }.
 */
export function rollAlong(points, radius, steps = 300) {
  const [first, last] = [points[0], points.at(-1)];
  const height = (x) => {
    const next = points.findIndex((p) => p[0] >= x);
    if (next === 0) return first[1];
    if (next < 0) return last[1];
    const [x0, y0] = points[next - 1], [x1, y1] = points[next];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  };
  const path = [];
  for (let i = 0; i <= steps; i++) {
    const x = first[0] + ((last[0] - first[0]) * i) / steps;
    let y = -Infinity;
    for (let k = -20; k <= 20; k++) {
      const reach = (k / 20) * radius;
      y = Math.max(y, height(x + reach) + Math.sqrt(radius * radius - reach * reach));
    }
    const before = path[i - 1];
    path.push({ x, y, turn: before ? before.turn - Math.hypot(x - before.x, y - before.y) / radius : 0 });
  }
  return (progress) => {
    const at = progress * steps, a = path[Math.floor(at)], b = path[Math.min(steps, Math.floor(at) + 1)], k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, turn: a.turn + (b.turn - a.turn) * k };
  };
}
