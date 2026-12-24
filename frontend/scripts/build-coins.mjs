// Turns models/colored_coins.glb into src/stage/coins.json: one flat, unit-radius logo per company.
// The coin bodies and all normals are generated in the browser (src/stage/coins.js), so only the logos ship.
// JSON, because Netlify compresses scripts and not .glb files: 20 KB on the wire instead of 164.
// Run from frontend/: node scripts/build-coins.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const LOGO_BASE = 0.05; // the logo's foot, just under the coin's face
const LOGO_TOP = 0.092; // its top, level with the rim so stacked coins sit flush
const LOGO_SCALE = 1.12;

// logo parent node in the source file -> ticker, source material -> brand colour, and whether to read it from
// the other side (three logos poke through both faces of their coin, so their side can't be measured)
const COINS = {
  apple_2: ['AAPL', { '*': '#1d1d1f' }, true],
  amazon_2: ['AMZN', { '*': '#131a22' }],
  google_2: ['GOOGL', { 'Material.006': '#4285f4', 'Material.005': '#34a853', 'Material.003': '#ea4335', 'Material.004': '#fbbc05' }],
  Group001: ['IBM', { '*': '#ffffff' }, true],
  meta_2: ['META', { '*': '#ffffff' }],
  microsoft001: ['MSFT', { square: '#f25022', square001: '#7fba00', square002: '#00a4ef', square003: '#ffb900' }],
  netflix: ['NFLX', { 'Material.011': '#b20710', 'Material.012': '#e50914' }],
  spotify_2: ['SPOT', { '*': '#121212' }, true],
  tesla_2: ['TSLA', { '*': '#ffffff' }],
};

const file = readFileSync('models/colored_coins.glb');
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonLength));
const bin = file.subarray(20 + jsonLength + 8);

const READ = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] };
const SIZE = { SCALAR: 1, VEC3: 3 };
function read(index) {
  const a = gltf.accessors[index];
  const view = gltf.bufferViews[a.bufferView];
  const [bytes, method] = READ[a.componentType];
  const n = SIZE[a.type];
  const stride = view.byteStride || bytes * n;
  const start = (view.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: a.count }, (_, i) =>
    Array.from({ length: n }, (_, k) => bin[method](start + i * stride + k * bytes)));
}

const multiply = (a, b) => a.map((_, i) => {
  const c = i >> 2, r = i & 3;
  return a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
});
function matrixOf({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
  return matrix || [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    ...t, 1];
}
const point = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((v) => v / Math.hypot(...a));
const mean = (points) => [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);

const meshes = []; // every mesh in world space, with its parent's name
(function walk(ids, parent, parentName) {
  for (const id of ids) {
    const node = gltf.nodes[id];
    const world = multiply(parent, matrixOf(node));
    const name = (node.name || '').replaceAll(' ', '_').replaceAll('.', '');
    if (node.mesh != null) {
      for (const p of gltf.meshes[node.mesh].primitives) {
        const points = read(p.attributes.POSITION).map((v) => point(world, v));
        const index = read(p.indices).flat();
        meshes.push({ name, parentName, points, index, material: gltf.materials[p.material]?.name });
      }
    }
    walk(node.children || [], world, name);
  }
})(gltf.scenes[gltf.scene || 0].nodes, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '');

const bodies = meshes.filter((m) => m.name.startsWith('outer')).map((m) => ({ ...m, centre: mean(m.points) }));

const linear = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

// Lists are stored as the steps from one value to the next, which compress to half the size.
const steps = (values) => values.map((v, i) => v - (values[i - 1] || 0));
const logos = {};

for (const [parentName, [ticker, colours, otherSide = false]] of Object.entries(COINS)) {
  const parts = meshes.filter((m) => m.parentName === parentName);
  const logoCentre = mean(parts.flatMap((m) => m.points));
  const body = bodies.reduce((a, b) => (Math.hypot(...sub(b.centre, logoCentre)) < Math.hypot(...sub(a.centre, logoCentre)) ? b : a));

  // The coin stands upright: up is world Y, its face points at the logo's side.
  const up = [0, 1, 0];
  const rim = body.points.map((p) => sub(p, body.centre)).reduce((a, p) => (Math.hypot(p[0], p[2]) > Math.hypot(a[0], a[2]) ? p : a));
  const widest = unit([rim[0], 0, rim[2]]);
  let face = cross(widest, up);
  if (dot(face, sub(logoCentre, body.centre)) < 0 !== otherSide) face = face.map((v) => -v);
  const right = cross(up, face);
  const radius = Math.max(...body.points.map((p) => p[1] - body.centre[1]));

  const local = parts.map((m) => m.points.map((p) => {
    const d = sub(p, body.centre);
    return [dot(d, right) / radius, dot(d, up) / radius, dot(d, face) / radius];
  }));
  const zs = local.flat().map((p) => p[2]);
  const top = Math.max(...zs), foot = Math.min(...zs);
  // Centre each logo on its coin; the sources sit slightly off.
  const mid = [0, 1].map((k) => (Math.max(...local.flat().map((p) => p[k])) + Math.min(...local.flat().map((p) => p[k]))) / 2);

  const points = [], runs = [], index = [], seen = new Map();
  parts.forEach((m, part) => {
    const colour = linear(colours[m.name] || colours[m.material] || colours['*']).map((v) => Math.round(v * 255));
    const pts = local[part].map(([x, y, z]) => [(x - mid[0]) * LOGO_SCALE, (y - mid[1]) * LOGO_SCALE,
      LOGO_BASE + ((z - foot) / (top - foot)) * (LOGO_TOP - LOGO_BASE)]);
    for (let i = 0; i < m.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => pts[m.index[i + k]]);
      const n = cross(sub(b, a), sub(c, a));
      if (Math.hypot(...n) < 1e-9 || unit(n)[2] < -0.5) continue; // slivers, and the underside buried in the coin
      for (const p of [a, b, c]) {
        const q = p.map((v) => Math.round(v * 8192));
        const key = [part, ...q].join();
        if (!seen.has(key)) seen.set(key, points.push(q) - 1);
        index.push(seen.get(key));
      }
    }
    const before = runs.reduce((n, [count]) => n + count, 0);
    runs.push([points.length - before, ...colour]); // how many points, and their colour
  });

  logos[ticker] = { points: [0, 1, 2].map((k) => steps(points.map((p) => p[k]))), colours: runs, index: steps(index) };
  console.log(ticker.padEnd(6), `${index.length / 3} triangles, ${points.length} vertices, half-width ${Math.max(...points.map((p) => p[0])) / 8192}`);
}

writeFileSync('src/stage/coins.json', JSON.stringify(logos));
