// The engraved line work on share certificates: many copies of one wave, each a little deeper and later than
// the last, so they fan out into petals and pinch together between them.
// Shared by the loader (2D canvas) and the stage (WebGL), so it must not import three.
const TAU = Math.PI * 2;

// A field is a set of strands. Each point sits at base + dir * amplitude * cos(phase + time).
function field(strands) {
  const points = strands.reduce((n, s) => n + s.length, 0);
  const base = new Float32Array(points * 2), dir = new Float32Array(points * 2), wave = new Float32Array(points * 3);
  const index = new Uint32Array((points - strands.length) * 2);
  let p = 0, i = 0;
  strands.forEach((strand, s) => {
    strand.forEach(([x, y, nx, ny, phase, amplitude], k) => {
      base.set([x, y], p * 2);
      dir.set([nx, ny], p * 2);
      wave.set([phase, amplitude, (s + k / strand.length) / strands.length], p * 3); // z: when this point is drawn
      if (k) { index[i++] = p - 1; index[i++] = p; }
      p++;
    });
  });
  return { base, dir, wave, index };
}

// Strand j of n sits at -1..1 across the fan
const across = (j, n) => (2 * j) / (n - 1) - 1;

// Rings of petals, unit radius: [mean radius, depth, petals, strands, twist]
const RINGS = [[0.52, 0.14, 10, 18, 1.1], [0.79, 0.13, 20, 24, 1.5], [0.95, 0.05, 40, 10, 1]];

// The loader's rosette: its radius as a share of the smaller side of the screen, and the hole in its middle
// as a share of that radius. The stage takes over from there, so both read these.
export const SOCKET = { share: 0.2, hole: 0.38 };

export function rosette(rings = RINGS) {
  return field(rings.flatMap(([radius, depth, petals, strands, twist]) =>
    Array.from({ length: strands }, (_, j) => {
      const u = across(j, strands), steps = petals * 20;
      return Array.from({ length: steps + 1 }, (_, k) => {
        const a = (k / steps) * TAU, x = Math.cos(a), y = Math.sin(a);
        return [x * radius, y * radius, x, y, a * petals + u * twist, depth * u];
      });
    })));
}

// A braided frame round a rectangle, in pixels.
export function frame(width, height, { inset = 26, corner = 34, depth = 10, wavelength = 64, strands = 12, twist = 1.3 } = {}) {
  const hw = width / 2 - inset, hh = height / 2 - inset;
  const straightX = 2 * (hw - corner), straightY = 2 * (hh - corner), bend = (corner * TAU) / 4;
  const length = 2 * (straightX + straightY) + 4 * bend;
  const waves = Math.round(length / wavelength);
  const steps = waves * 16;
  const at = (distance) => {
    let d = distance;
    for (let side = 0; side < 4; side++) {
      const flat = side % 2 === 0;
      const straight = flat ? straightX : straightY;
      const [cos, sin] = [[1, 0], [0, -1], [-1, 0], [0, 1]][side];
      const outX = -sin, outY = cos;
      const reach = flat ? hh : hw;
      if (d <= straight) {
        const along = d - straight / 2;
        return [cos * along + outX * reach, sin * along + outY * reach, outX, outY];
      }
      d -= straight;
      if (d <= bend) {
        const turn = d / corner;
        const nx = outX * Math.cos(turn) + cos * Math.sin(turn), ny = outY * Math.cos(turn) + sin * Math.sin(turn);
        const cx = cos * (straight / 2) + outX * (reach - corner), cy = sin * (straight / 2) + outY * (reach - corner);
        return [cx + nx * corner, cy + ny * corner, nx, ny];
      }
      d -= bend;
    }
    return at(0);
  };
  const path = Array.from({ length: steps + 1 }, (_, k) => at(Math.min((k / steps) * length, length - 1e-3)));
  return field(Array.from({ length: strands }, (_, j) => {
    const u = across(j, strands);
    return path.map(([x, y, nx, ny], k) => [x, y, nx, ny, (k / steps) * waves * TAU + u * twist, depth * u]);
  }));
}

// Engraves the part of a field between two progress values onto a 2D canvas, one stroke per strand.
export function engrave(ctx, { base, dir, wave, index }, scale, from, to) {
  const at = (p) => {
    const reach = wave[p * 3 + 1] * Math.cos(wave[p * 3]);
    return [(base[p * 2] + dir[p * 2] * reach) * scale, -(base[p * 2 + 1] + dir[p * 2 + 1] * reach) * scale];
  };
  let last = -1;
  ctx.beginPath();
  for (let i = 0; i < index.length; i += 2) {
    const when = wave[index[i] * 3 + 2];
    if (when < from) continue;
    if (when >= to) break;
    if (index[i] !== last) {
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(...at(index[i]));
    }
    last = index[i + 1];
    ctx.lineTo(...at(last));
  }
  ctx.stroke();
}
