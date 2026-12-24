import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import LOGOS from './coins.json'; // made by scripts/build-coins.mjs

// Every coin has radius 1 and this thickness; stacks are built on it.
export const THICKNESS = 0.184;

export const COIN_COLOURS = {
  AAPL: '#c3c7cd', AMZN: '#ff9d0a', GOOGL: '#f3f1ec', IBM: '#143a9e', META: '#1384ff',
  MSFT: '#4b5057', NFLX: '#17181a', SPOT: '#1fd662', TSLA: '#e0162f',
};
const BLANK = '#0f5a4e'; // a company without a logo here, whose ticker is printed on the coin

const EDGE = 0, RIM = 1, FACE = 2, BACK = 3, LOGO = 4;

// The profile of a coin, front half, from the centre out: [r0, z0, r1, z1, part]
const PROFILE = [
  [0, 0.052, 0.862, 0.052, FACE],
  [0.862, 0.052, 0.886, 0.092, RIM],
  [0.886, 0.092, 0.962, 0.092, RIM],
  [0.962, 0.092, 1, 0.06, RIM],
];

const running = (steps) => { let at = 0; return steps.map((step) => (at += step)); };

function coinGeometry(colour, logo, face = FACE) {
  const segments = 72;
  const position = [], normal = [], color = [], part = [], index = [];
  const body = new Color(colour);
  const rim = body.clone().lerp(new Color('#ffffff'), 0.16);

  const strip = (r0, z0, r1, z1, id, flip) => {
    const length = Math.hypot(r1 - r0, z1 - z0);
    const nr = (z0 - z1) / length, nz = (r1 - r0) / length;
    const c = id === RIM ? rim : body;
    const first = position.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
      for (const [r, z] of [[r0, z0], [r1, z1]]) {
        position.push(x * r, y * r, z * flip);
        normal.push(x * nr, y * nr, nz * flip);
        color.push(c.r, c.g, c.b);
        part.push(id);
      }
      if (i < segments) {
        const k = first + i * 2;
        if (flip > 0) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        else index.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
      }
    }
  };
  for (const [r0, z0, r1, z1, id] of PROFILE) {
    strip(r0, z0, r1, z1, id === FACE ? face : id, 1);
    strip(r0, z0, r1, z1, id === FACE ? BACK : id, -1);
  }
  strip(1, 0.06, 1, -0.06, EDGE, 1);

  if (logo) {
    const first = position.length / 3;
    const [x, y, z] = logo.points.map(running);
    x.forEach((_, i) => position.push(x[i] / 8192, y[i] / 8192, z[i] / 8192));
    for (const [count, r, g, b] of logo.colours) {
      for (let i = 0; i < count; i++) {
        normal.push(0, 0, 1);
        color.push(r / 255, g / 255, b / 255);
        part.push(LOGO);
      }
    }
    for (const i of running(logo.index)) index.push(first + i);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  geometry.setAttribute('part', new BufferAttribute(new Float32Array(part), 1));
  geometry.setIndex(index);
  return geometry;
}

// Translucent enamel over engine-turned metal: the engraving bends the metal's normal, the clear coat stays smooth.
function coinMaterial(envMap, print) {
  const material = new MeshPhysicalMaterial({ envMap, vertexColors: true, metalness: 1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 });
  if (print) material.defines.PRINTED = '';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.print = { value: print };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float part;
        varying float vPart;
        varying vec2 vFlat;
        varying vec3 vAxisX;
        varying vec3 vAxisY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = part;
        vFlat = position.xy;
        mat3 turn = normalMatrix;
        #ifdef USE_INSTANCING
          turn = turn * mat3(instanceMatrix);
        #endif
        vAxisX = normalize(turn * vec3(1., 0., 0.));
        vAxisY = normalize(turn * vec3(0., 1., 0.));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        #ifdef PRINTED
          uniform sampler2D print;
        #endif
        varying float vPart;
        varying vec2 vFlat;
        varying vec3 vAxisX;
        varying vec3 vAxisY;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Tails carries the Stoxly rosette: four crossed ellipses, white on dark enamel and dark on light.
        float mark = 0.;
        if (int(vPart + .5) == ${BACK}) {
          const vec2 size = vec2(.66, .27);
          for (int i = 0; i < 4; i++) {
            float a = float(i) * .7853982;
            vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * vFlat;
            float e = length(q / size), away = abs(e - 1.) * e / max(length(q / (size * size)), 1e-3);
            mark = max(mark, 1. - smoothstep(.028, .034 + length(fwidth(vFlat)), away));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .6, .1)) > .4 ? vec3(.045) : vec3(1.), mark);
        } else if (int(vPart + .5) == ${LOGO}) {
          diffuseColor.rgb *= 1.25; // matt paint, which the soft light alone leaves grey
        }
        #ifdef PRINTED
          if (int(vPart + .5) == ${FACE}) {
            mark = texture2D(print, vFlat * .5 + .5).a;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .86, .78), mark);
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        int region = int(vPart + .5);
        float roughnessFactor = region == ${LOGO} ? .42 : region == ${RIM} ? .2 : region == ${EDGE} ? .34 : .36;`)
      .replace('#include <metalnessmap_fragment>', `
        float metalnessFactor = region == ${LOGO} ? .0 : .92 * (1. - mark);`)
      .replace('#include <normal_fragment_maps>', `
        float r = length(vFlat);
        vec2 outward = vFlat / max(r, 1e-4);
        vec2 around = vec2(-outward.y, outward.x);
        float angle = atan(vFlat.y, vFlat.x);
        if (region == ${LOGO}) {
          normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        } else if (region == ${EDGE}) {
          float mill = angle * 110.;
          float fade = 1. - smoothstep(1.2, 3., fwidth(vFlat.x * around.x + vFlat.y * around.y) + fwidth(vFlat.x * 110.) );
          vec2 tilt = around * cos(mill) * .55 * fade;
          normal = normalize(normal + tilt.x * vAxisX + tilt.y * vAxisY);
        } else if (region != ${RIM}) {
          // Rays that swing with the radius, like a watch dial.
          float phase = angle * 48. + 5. * sin(r * 17.);
          vec2 slope = 48. / max(r, .05) * around + 85. * cos(r * 17.) * outward;
          float blur = length(fwidth(vFlat)) * length(slope);
          float depth = .34 * smoothstep(.02, .2, r) * (1. - smoothstep(1.4, 3.4, blur)) * (1. - mark);
          vec2 tilt = normalize(slope) * cos(phase) * depth;
          normal = normalize(normal - tilt.x * vAxisX - tilt.y * vAxisY);
        }`)
      // Roll highlights off by brightness instead of clipping each channel, or red enamel turns pink.
      .replace('#include <opaque_fragment>', `
        float peak = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
        if (peak > .7) outgoingLight *= (1. - .3 * exp((.7 - peak) * 1.6)) / peak;
        #include <opaque_fragment>`);
  };
  return material;
}

// A studio of soft boxes, baked into the reflections once.
function studio(renderer) {
  const scene = new Scene();
  scene.background = new Color(0.4, 0.37, 0.35);
  const box = new BoxGeometry();
  const light = (x, y, z, w, h, d, r, g, b) => {
    const mesh = new Mesh(box, new MeshBasicMaterial({ color: new Color(r, g, b) }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    scene.add(mesh);
  };
  light(-5, 7, 6.5, 6, 3, 0.2, 7, 6.9, 6.8); // key, up on the left
  light(6, 1, 6, 1.2, 8, 0.2, 5, 4.7, 4.5); // tall strip, right
  light(-8, 0, 2, 0.2, 5, 5, 1.7, 1.5, 1.4); // fill, left
  light(0, -7, 3, 12, 0.2, 9, 1.7, 1.05, 0.85); // the paper's bounce
  light(0, 9, -3, 9, 0.2, 6, 1.3, 1.3, 1.35);
  const pmrem = new PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  return texture;
}

export function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0, 0);
  return renderer;
}

function printed(text) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const font = (size) => { ctx.font = `800 ${size}px Besley, serif`; };
  font(100);
  font(Math.min(118, (100 * 188) / ctx.measureText(text).width));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 134);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

/**
 * Returns mint(ticker, count), which strikes `count` coins as one instanced mesh. A company without a logo here
 * gets its ticker printed on the coin; the ticker '' is Stoxly's own coin, with the rosette on both sides.
 */
export function createMint(renderer) {
  let envMap = studio(renderer);
  const plain = coinMaterial(envMap), materials = new Set([plain]);
  // The reflections exist only on the graphics card. After sleep the browser may hand it back empty, and coins turn black.
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    envMap = studio(renderer);
    for (const material of materials) material.envMap = envMap;
  });
  return (ticker, count) => {
    const logo = LOGOS[ticker];
    const material = logo || !ticker ? plain : coinMaterial(envMap, printed(ticker));
    materials.add(material);
    const mesh = new InstancedMesh(coinGeometry(COIN_COLOURS[ticker] || BLANK, logo, ticker ? FACE : BACK), material, count);
    mesh.frustumCulled = false;
    mesh.name = ticker;
    return mesh;
  };
}
