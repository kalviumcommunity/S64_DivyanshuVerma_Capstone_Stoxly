import gsap from 'gsap';
import {
  AlwaysStencilFunc, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, EqualStencilFunc, Group,
  InstancedMesh, LinearSRGBColorSpace, LineSegments, MaxEquation, Matrix4, NoBlending, NormalBlending, OneFactor,
  PerspectiveCamera, PlaneGeometry, Quaternion, ReplaceStencilOp, Scene, ShaderMaterial, Sphere, Vector2, Vector3,
  Vector4,
} from 'three';
import { createMint, createRenderer } from './coins';

const INK = '#0c3b35';
const MOST_COINS = 900;

// Visitors who ask for less motion get still scenes that cut from one to the next.
export const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// GSAP's own setting slows time down so far that a busy computer needs 20 seconds for the welcome.
gsap.ticker.lagSmoothing(500, 250);

const FOV = 34;
const MAX_PIXELS = 3.4e6;
const LIGHT = new Vector2(0.34, -0.5); // how far a shadow lands from its coin, per pixel of height

// Shaders write straight to the canvas, so colours stay in sRGB.
const raw = (hex) => new Color().setStyle(hex, LinearSRGBColorSpace);

// Draws a guilloché field as hairlines that breathe, bulge under the pointer like print under a loupe, and
// jump when something lands on the paper. They fade out around the `quiet` boxes, where small text sits.
// Blending thousands of crossing hairlines took longer than drawing every coin, so they only blend with the shadows,
// which mark their pixels in the stencil.
export function engraving({ base, dir, wave, index }) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(base, 2));
  geometry.setAttribute('dir', new BufferAttribute(dir, 2));
  geometry.setAttribute('wave', new BufferAttribute(wave, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.boundingSphere = new Sphere();
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: NoBlending,
    stencilWrite: true,
    stencilFunc: EqualStencilFunc,
    uniforms: {
      colour: { value: raw(INK) }, alpha: { value: 0 }, scale: { value: 1 }, depth: { value: 1 },
      time: { value: 0 }, loupe: { value: new Vector3() }, ripple: { value: new Vector2() }, // radius, height
      quiet: { value: [new Vector4(), new Vector4()] }, // centre, half size
    },
    vertexShader: `
      attribute vec2 dir;
      attribute vec3 wave;
      uniform float scale, depth, time;
      uniform vec3 loupe;
      uniform vec2 ripple;
      varying vec2 at;
      void main() {
        vec2 p = (position.xy + dir * wave.y * depth * cos(wave.x + time)) * scale;
        vec2 away = p - loupe.xy;
        p += away * loupe.z * exp(-dot(away, away) / 26000.);
        float far = length(p), crest = (far - ripple.x) / 80.;
        p += p / max(far, 1.) * ripple.y * exp(-crest * crest);
        at = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, .5, 1.);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float alpha;
      uniform vec4 quiet[2];
      varying vec2 at;
      float clear(vec4 box) { return box.z > 0. ? smoothstep(4., 90., length(max(abs(at - box.xy) - box.zw, 0.))) : 1.; }
      void main() { gl_FragColor = vec4(colour, 1.) * alpha * clear(quiet[0]) * clear(quiet[1]); }`,
  });
  const inShadow = material.clone();
  Object.assign(inShadow, { uniforms: material.uniforms, blending: NormalBlending, stencilRef: 1 });
  material.addEventListener('dispose', () => inShadow.dispose());
  const lines = new LineSegments(geometry, material);
  lines.add(new LineSegments(geometry, inShadow));
  lines.traverse((part) => { part.frustumCulled = false; part.renderOrder = 2; });
  /** Blend everywhere, for a small field whose lines would otherwise run together. */
  lines.blend = (on) => { material.visible = !on; inShadow.stencilFunc = on ? AlwaysStencilFunc : EqualStencilFunc; };
  lines.set = (values) => Object.entries(values).forEach(([key, value]) => { material.uniforms[key].value = value; });
  return lines;
}

// Every shadow is the coin's disc projected onto the desk, softer the higher the coin floats. MAX blending
// merges the shadows of a stack instead of piling them up.
function shadowMesh(count) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
    stencilWrite: true, stencilRef: 1, stencilZPass: ReplaceStencilOp,
    uniforms: { colour: { value: raw('#3c0f12') }, strength: { value: 0.42 } },
    vertexShader: `
      varying vec2 at;
      varying float soft, dark;
      void main() {
        soft = instanceMatrix[0].w;
        dark = instanceMatrix[1].w;
        at = position.xy * (1. + soft);
        vec2 p = instanceMatrix[3].xy + instanceMatrix[0].xy * at.x + instanceMatrix[1].xy * at.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, .2, 1.);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float strength;
      varying vec2 at;
      varying float soft, dark;
      void main() {
        float a = strength * dark * (1. - smoothstep(max(0., 1. - soft), 1. + soft, length(at)));
        if (a < .004) discard;
        gl_FragColor = vec4(colour * a, a);
      }`,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

const NOBODY = { update: () => false };
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/**
 * One canvas over the page, in CSS pixels: a point at (x, y, 0) lands exactly x right of and y above the
 * centre of the viewport. A director moves the coins; the stage draws them and blends from one director to the next.
 * Its update() returns true to be drawn, false for an empty stage, and null when nothing has moved since.
 */
export function createStage(host, counts) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const renderer = createRenderer(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 40, 9000);
  const desk = new Group();
  scene.add(desk);

  const strike = createMint(renderer);
  const meshes = [], coins = [];
  const shadows = shadowMesh(MOST_COINS);
  desk.add(shadows);
  /** Makes `count` coins for a ticker that has none yet. */
  function mint(ticker, count) {
    if (meshes.some((mesh) => mesh.name === ticker) || coins.length + count > MOST_COINS) return;
    const mesh = strike(ticker, count), kind = meshes.push(mesh) - 1;
    desk.add(mesh);
    for (let slot = 0; slot < count; slot++) {
      coins.push({
        mesh, kind, slot, ticker, seed: ((kind * 31 + slot * 17) % 97) / 97,
        p: new Vector3(), q: new Quaternion(), s: 0, shade: 1, // where the director wants it
        at: { p: new Vector3(), q: new Quaternion(), s: 0 }, // where it is
        from: { p: new Vector3(), q: new Quaternion(), s: 0 }, // where the last director left it
      });
    }
  }
  for (const [ticker, count] of Object.entries(counts)) mint(ticker, count);

  const view = { width: 0, height: 0, distance: 0 };
  const pointer = { x: 0, y: 0, active: false, down: null };
  let director, since = 0, blend = { duration: 0, stagger: 0, spin: 0 };
  let ratio, lowest, slow = 0, blank = true, stale = true, last = gsap.ticker.time, lastScroll;

  function resize() {
    const width = document.documentElement.clientWidth, height = window.innerHeight;
    // Phone browsers resize as their toolbar slides away. Ignore that, or the scene jumps mid-scroll.
    if (width === view.width && Math.abs(height - view.height) < 120) return;
    view.width = width;
    view.height = height;
    view.distance = height / 2 / Math.tan((FOV * Math.PI) / 360);
    ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (width * height)));
    lowest = Math.max(0.8, Math.min(window.devicePixelRatio, 2) / 2);
    camera.aspect = width / height;
    camera.position.z = view.distance;
    camera.far = view.distance * 3;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    stale = true;
    director?.layout?.();
  }

  const matrix = new Matrix4(), scale = new Vector3(), u = new Vector3(), v = new Vector3(), turn = new Quaternion();
  const spinAxis = new Vector3(0.35, 1, 0).normalize();

  function place() {
    let shadow = 0;
    for (const mesh of meshes) mesh.count = 0;
    coins.forEach((coin, i) => {
      const { at, from } = coin;
      const k = blend.duration ? smooth((since - blend.stagger * (i % 23)) / blend.duration) : 1;
      if (k < 1 && !coin.s) {
        // Not needed by the new director: tossed out past the camera.
        at.p.copy(from.p).multiplyScalar(1 + k * 0.9).setZ(from.p.z + k * k * view.distance * 1.3);
        at.q.copy(from.q).multiply(turn.setFromAxisAngle(spinAxis, k * 7 * (coin.seed - 0.5)));
        at.s = from.s;
      } else if (k < 1 && !from.s) {
        // New: drops in from above.
        at.p.copy(coin.p).setZ(coin.p.z + (1 - k * k) * view.distance);
        at.q.copy(coin.q);
        at.s = k ? coin.s : 0;
      } else if (k < 1) {
        at.p.lerpVectors(from.p, coin.p, k);
        at.p.z += Math.sin(k * Math.PI) * blend.spin * 40;
        at.q.slerpQuaternions(from.q, coin.q, k).multiply(turn.setFromAxisAngle(spinAxis, (1 - k) * blend.spin));
        at.s = from.s + (coin.s - from.s) * k;
      } else {
        at.p.copy(coin.p);
        at.q.copy(coin.q);
        at.s = coin.s;
      }
      const hidden = at.s < 0.01;
      coin.mesh.setMatrixAt(coin.slot, matrix.compose(at.p, at.q, scale.setScalar(hidden ? 0 : at.s)));
      if (hidden) return;
      coin.mesh.count = Math.max(coin.mesh.count, coin.slot + 1);
      if (!coin.shade || at.p.z < -at.s) return;

      u.set(1, 0, 0).applyQuaternion(at.q);
      v.set(0, 1, 0).applyQuaternion(at.q);
      const e = matrix.elements;
      const height = Math.max(0, at.p.z);
      e[0] = (u.x + LIGHT.x * u.z) * at.s; e[1] = (u.y + LIGHT.y * u.z) * at.s;
      e[4] = (v.x + LIGHT.x * v.z) * at.s; e[5] = (v.y + LIGHT.y * v.z) * at.s;
      e[3] = Math.min(0.95, 0.05 + (height * 0.3) / at.s); // softness
      const spread = Math.abs(e[0] * e[5] - e[1] * e[4]) / at.s ** 2; // a coin edge-on to the light would draw a hard line
      e[7] = (coin.shade * Math.min(1, spread * 4)) / (1 + (height / 330) ** 2); // darkness
      e[12] = at.p.x + LIGHT.x * height; e[13] = at.p.y + LIGHT.y * height;
      shadows.setMatrixAt(shadow++, matrix);
    });
    shadows.count = shadow;
    shadows.instanceMatrix.needsUpdate = true;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  function frame(time) {
    stage.onTick?.(time);
    if (!director) return;
    // A 144 Hz screen shows no difference in coins that hover, only in coins that scroll with the page.
    const gap = (time - last) * 1000, scroll = window.scrollY;
    if (gap < 9.5 && scroll === lastScroll) return;
    last = time;
    lastScroll = scroll;
    const dt = Math.min(gap, 250) / 1000;
    since += dt;
    const answer = director.update({ time, dt, view, pointer });
    const blending = since < blend.duration + blend.stagger * 23 + 0.1, drawn = answer !== false || blending;
    if (drawn ? answer === null && !blending && !stale : blank) return;
    // Trade sharpness for smoothness on a slow GPU, and tell the page when even that is not enough. Resizing wipes
    // the canvas, so it comes before the drawing.
    slow = Math.max(0, slow + Math.min(gap, 60) * (drawn && gap > (ratio > lowest ? 24 : 40) ? 1 : -1));
    if (slow > 600) {
      slow = 0;
      if (ratio > lowest) renderer.setPixelRatio(ratio = Math.max(lowest, ratio * 0.8));
      else stage.onSlow?.();
    }
    if (drawn) place();
    scene.visible = drawn;
    renderer.render(scene, camera);
    blank = !drawn;
    stale = false;
  }

  const toWorld = (event) => [event.clientX - view.width / 2, view.height / 2 - event.clientY];
  const onMove = (event) => { [pointer.x, pointer.y] = toWorld(event); pointer.active = event.pointerType === 'mouse'; };
  const onDown = (event) => {
    onMove(event);
    if (!event.target.closest('a, button, input, table')) director?.press?.(pointer);
  };
  const onLeave = () => { pointer.active = false; };

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('webglcontextrestored', () => { stale = true; });
  resize();

  const inverse = new Matrix4();
  const stage = {
    view, desk, coins, shadows, mint,
    /** Compile every shader and upload every mesh now, under the loader, instead of during the first animation. */
    warm() {
      for (const { at } of coins) at.s = 1;
      for (const mesh of meshes) mesh.count = 1;
      renderer.render(scene, camera);
      renderer.clear();
    },
    /** Hand the coins to a director: { layout(), update(state), press(pointer) }, or to nobody. They glide over from where they are. */
    direct(next, { duration = 1.1, stagger = 0.012, spin = 0 } = {}) {
      // The desk may lie differently for the next director, so carry over where each coin really was.
      desk.updateMatrixWorld();
      for (const coin of coins) {
        coin.from.p.copy(coin.at.p).applyMatrix4(desk.matrixWorld);
        coin.from.q.copy(coin.at.q).premultiply(desk.quaternion);
        coin.from.s = coin.at.s;
        coin.s = 0;
      }
      desk.position.set(0, 0, 0);
      desk.rotation.set(0, 0, 0);
      director = next || NOBODY;
      since = 0;
      stale = true;
      blend = { duration: reduced ? 0 : duration, stagger, spin };
      director?.layout?.();
      desk.updateMatrixWorld();
      inverse.copy(desk.matrixWorld).invert();
      turn.copy(desk.quaternion).invert();
      for (const { from, at } of coins) {
        at.p.copy(from.p.applyMatrix4(inverse));
        at.q.copy(from.q.premultiply(turn));
      }
    },
    destroy() {
      gsap.ticker.remove(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
  gsap.ticker.add(frame); // may call it at once, so the stage has to exist
  return stage;
}
