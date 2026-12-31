// Woven and knitted cloth. A weave is one small repeating tile: how bright
// each thread is and how high it stands. The height becomes real relief in
// the light, and everything travels with an exported model.
import * as T from 'three';
import { finish, tex, seed, mix, ramp, bell, clamp, sin, cos, abs, sqrt, PI, TAU } from '../motion/shape.mjs';

const near = (x) => x - Math.round(x), part = (x) => x - Math.floor(x), whole = (x, n) => ((x % n) + n) % n;

// A row of V-shaped stitches: `column` counts stitches across, `row` along.
function stitch(column, row) {
  const p = near(column), d = near(row - 0.94 * sqrt(p * p + 0.009));
  return bell(d, 0.25) * bell(abs(p) - 0.24, 0.27) - 0.45 * bell(abs(p) - 0.5, 0.1);
}
// Threads over and under each other, `n` each way (even, so it repeats).
function crossed(u, v, n, over = 1) {
  const x = u * n, y = v * n, a = part(x), b = part(y), up = whole(Math.floor(x) + Math.floor(y) * over, 2) === 0, round = (t) => sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
  return up ? { h: round(a) * (0.55 + 0.45 * sin(PI * b)), warp: 1 } : { h: round(b) * (0.55 + 0.45 * sin(PI * a)), warp: 0 };
}
// Three strands plaited: where they meet, one goes over and one dives under.
function plait(u, v) {
  const x = near(2 * u + 0.5), t = TAU * v;
  let h = 0, off = 0, lean = 0;
  for (let i = 0; i < 3; i++) {
    const phase = t + (i * TAU) / 3, d = x - 0.206 * sin(phase), high = bell(d, 0.104) * (0.93 + 0.37 * sin(phase * 2));
    if (high > h) h = high, off = d, lean = 0.206 * TAU * cos(phase);
  }
  return { h, off, lean, x, rib: bell(abs(x) - 0.4, 0.05) };
}

// Each weave: `tile` is how many units of cloth one repeat covers, `depth`
// how far its threads stand up, `at` returns [brightness 0–1, height 0–1].
// `n` is soft noise at three sizes.
export const weaves = {
  jersey: { tile: 46, depth: 0.55, rough: 0.86, sheen: 0.28, at: (u, v, n) => { const s = stitch(u * 14, v * 18 + 0.03 * n[2]); return [0.93 + 0.09 * s + 0.025 * n[0], 0.5 + 0.5 * s + 0.05 * n[0]]; } },
  rib: { tile: 44, depth: 1.5, rough: 0.88, sheen: 0.3, at: (u, v, n) => {
    const d = near(5 * u + 0.012 * n[2]), r = sqrt(Math.max(0.02, 1 - 4 * d * d)), s = stitch(d * 2 + 0.5, v * 15 + 0.04 * n[1]);
    return [0.7 + 0.27 * r ** 0.8 + 0.07 * s * r + 0.03 * n[0], 0.78 * r + 0.14 * s * r + 0.03 * n[0]];
  } },
  cable: { tile: 76, depth: 2.4, rough: 0.9, sheen: 0.32, size: 512, at: (u, v, n) => {
    const { h, off, lean, x, rib } = plait(u, v), row = v * 23 + 0.03 * n[2], open = abs(x) > 0.31 || abs(off) > 0.15, s = open ? stitch(12 * abs(x), row + 0.5) : stitch(10 * off + 0.5, row + 2.96 * lean * off);
    return [0.74 + 0.16 * h + 0.1 * s + 0.08 * rib + 0.03 * n[0] - 0.08 * bell(abs(x) - 0.32, 0.03), 0.66 * h + 0.17 * s + 0.24 * rib + 0.03 * n[0]];
  } },
  // Two yarns twisted together: pale stitches on a deeper ground.
  marled: { tile: 44, depth: 2.2, rough: 0.92, sheen: 0.34, size: 512, at: (u, v, n) => {
    const d = near(5 * u + 0.014 * n[2]), r = sqrt(Math.max(0.02, 1 - 4 * d * d)), s = stitch(d * 1.5 + 0.5, v * 13 + 0.09 * n[1]), pale = clamp(0.5 + 0.9 * s + 0.42 * n[0] + 0.28 * n[1]);
    return [0.46 + 0.3 * r ** 0.8 + 0.27 * pale * r + 0.05 * n[1], 0.74 * r + 0.24 * s * r + 0.05 * n[0]];
  } },
  // Little staggered pebbles, for a sturdy cotton that is not a grid.
  pique: { tile: 34, depth: 0.7, rough: 0.86, sheen: 0.16, size: 384, at: (u, v, n) => {
    const x = 16 * u + 0.05 * n[1], y = 16 * v + 0.05 * n[2], dot = (i) => bell(near(x + i / 2), 0.3) * bell(near(y + i / 2), 0.24), h = Math.max(dot(0), dot(1));
    return [0.82 + 0.15 * h + 0.03 * n[0] + 0.02 * n[1], h + 0.08 * n[0]];
  } },
  canvas: { tile: 40, depth: 0.85, rough: 0.84, sheen: 0.14, at: (u, v, n) => { const { h, warp } = crossed(u + 0.002 * n[1], v + 0.002 * n[2], 12); return [0.8 + 0.17 * h + 0.018 * warp + 0.035 * n[0] + 0.02 * n[1], h + 0.05 * n[0]]; } },
  poplin: { tile: 34, depth: 0.3, rough: 0.78, sheen: 0.12, at: (u, v, n) => { const { h, warp } = crossed(u, v, 20); return [0.92 + 0.06 * h + 0.012 * warp + 0.02 * n[0], h]; } },
  twill: { tile: 42, depth: 0.75, rough: 0.82, sheen: 0.16, at: (u, v, n) => {
    const d = part(10 * u + 10 * v + 0.05 * n[1]), r = sqrt(Math.max(0, 1 - (2 * d - 1) ** 2)), pick = 0.5 + 0.5 * cos(TAU * 20 * v + 0.6 * n[0]);
    return [0.8 + 0.15 * r + 0.045 * pick * r + 0.045 * n[0] + 0.025 * n[2], 0.8 * r + 0.18 * pick * r + 0.05 * n[0]];
  } },
  herringbone: { tile: 48, depth: 0.7, rough: 0.9, sheen: 0.34, size: 384, at: (u, v, n) => {
    const side = abs(near(2 * u)), d = part(12 * v + 9 * side + 0.05 * n[1]), r = sqrt(Math.max(0, 1 - (2 * d - 1) ** 2));
    return [0.76 + 0.19 * r + 0.06 * n[0] + 0.05 * n[1] - 0.05 * bell(side - 0.5, 0.02) - 0.05 * bell(side, 0.02), 0.85 * r + 0.1 * n[0]];
  } },
  wool: { tile: 50, depth: 0.55, rough: 0.92, sheen: 0.42, at: (u, v, n) => [0.9 + 0.06 * n[0] + 0.035 * n[1] + 0.02 * n[2] + 0.02 * cos(TAU * (11 * u - 14 * v) + n[1]), 0.5 + 0.28 * n[0] + 0.2 * n[1]] },
  corduroy: { tile: 40, depth: 1.1, rough: 0.9, sheen: 0.4, at: (u, v, n) => { const d = near(8 * u + 0.01 * n[2]), r = clamp(1.25 * sqrt(Math.max(0, 1 - 4 * d * d))); return [0.62 + 0.34 * r + 0.05 * n[0] * r + 0.02 * n[1], 0.9 * r + 0.1 * n[0] * r]; } },
  leather: { tile: 46, depth: 0.5, rough: 0.5, sheen: 0, size: 384, at: (u, v, n, cell) => { const c = ramp(cell(u, v), 0.02, 0.2); return [0.9 + 0.08 * c + 0.02 * n[1], 0.8 * c + 0.06 * n[1]]; } },
};

const kept = new Map();
function print(type) {
  if (kept.has(type)) return kept.get(type);
  const { at, tile, depth, size = 256 } = weaves[type], rand = seed(317 + type.length * 103 + type.charCodeAt(0));
  const noise = (n) => {
    const q = Float32Array.from({ length: n * n }, () => 2 * rand() - 1), get = (i, j) => q[whole(j, n) * n + whole(i, n)];
    return (u, v) => { const a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), s = ramp(a - i, 0, 1), t = ramp(b - j, 0, 1); return mix(mix(get(i, j), get(i + 1, j), s), mix(get(i, j + 1), get(i + 1, j + 1), s), t); };
  };
  // Distance to the crease between the two nearest pebbles, for leather.
  const N = 17, seeds = Float32Array.from({ length: 2 * N * N }, () => rand());
  const cell = (u, v) => {
    const x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y);
    let a = 9, b = 9;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const k = 2 * (whole(j + q, N) * N + whole(i + r, N)), d = Math.hypot(i + r + seeds[k] - x, j + q + seeds[k + 1] - y); if (d < a) b = a, a = d; else if (d < b) b = d; }
    return b - a;
  };
  const grains = [noise(size >> 2), noise(37), noise(10)], tone = new Float32Array(size * size), field = new Float32Array(size * size);
  let top = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5) / size, v = (y + 0.5) / size, k = y * size + x, [b, h] = at(u, v, grains.map((g) => g(u, v)), cell);
    tone[k] = b; field[k] = h * depth; top = Math.max(top, b);
  }
  // The brightest thread is white; `mean` is what the eye gets on average.
  // A dye can only make up for the shade between threads while it has room to
  // go lighter, so pale cloth gets a gentler print, with a mean near 0.9.
  for (let k = 0; k < tone.length; k++) tone[k] = clamp(tone[k] / Math.min(top, 1.02));
  const average = (p) => tone.reduce((s, x) => s + x ** (2.2 * p), 0) / tone.length;
  let soft = 1;
  if (average(1) < 0.9) for (let i = 0, step = 0.5; i < 12; i++, step /= 2) soft += average(soft) < 0.9 ? -step : step;
  const draw = (p, name) => { const map = tex(size, size, (u, v, x, y) => { const c = 255 * tone[y * size + x] ** p; return [c, c, c]; }); map.anisotropy = 8; map.name = name; return { map, mean: average(p) }; };
  const pitch = tile / size, h = (x, y) => field[whole(y, size) * size + whole(x, size)];
  const normalMap = tex(size, size, (u, v, x, y) => { const a = (h(x - 1, y) - h(x + 1, y)) / (2 * pitch), b = (h(x, y - 1) - h(x, y + 1)) / (2 * pitch), k = 127.5 / Math.hypot(a, b, 1); return [127.5 + a * k, 127.5 + b * k, 127.5 + k]; }, { color: false });
  normalMap.anisotropy = 8;
  normalMap.name = `Weave_${type}_relief`;
  const deep = draw(1, `Weave_${type}`);
  let pale;
  const mixed = new Map();
  // The same weave in two colours: `ground` between the stitches, `yarn` on top.
  const two = (yarn, ground) => {
    const key = yarn + ground;
    if (!mixed.has(key)) {
      const order = Float32Array.from(tone).sort(), lo = order[Math.floor(order.length * 0.06)], hi = order[Math.floor(order.length * 0.94)], a = new T.Color(ground), b = new T.Color(yarn), c = new T.Color();
      const map = tex(size, size, (u, v, x, y) => { c.copy(a).lerp(b, clamp((tone[y * size + x] - lo) / (hi - lo))).convertLinearToSRGB(); return [255 * c.r, 255 * c.g, 255 * c.b]; });
      map.anisotropy = 8; map.name = `Weave_${type}_two`;
      mixed.set(key, map);
    }
    return mixed.get(key);
  };
  const made = { normalMap, deep, two, get pale() { return (pale ??= soft === 1 ? deep : draw(soft, `Weave_${type}_pale`)); } };
  kept.set(type, made);
  return made;
}

// The nap catches light along the edge of a sleeve, in the cloth's own
// colour. White cloth keeps its folds in bright light.
const nap = `
  vec3 toLens = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);
  float turned = pow(1. - clamp(abs(dot(toLens, normal)), 0., 1.), 2.7), lamp = smoothstep(-.44, .96, dot(normal, mat3(viewMatrix) * normalize(vec3(-.91, .39, -.29))));
  outgoingLight += sqrt(max(diffuseColor.rgb, vec3(.001))) * turned * (.013 + .13 * lamp) * fuzz;
  float crest = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), past = max(crest - .68, 0.);
  outgoingLight *= 1. - past * past / ((past + .5) * max(.01, crest));`;

export function wovenCloth(name, colour, { weave, scale = 1, bold = false, ground, shadow, rough, sheen, side = T.FrontSide } = {}) {
  const kind = weaves[weave];
  if (!kind) throw Error(`There is no weave "${weave}". Use one of: ${Object.keys(weaves).join(', ')}.`);
  const cloth = print(weave), { normalMap } = cloth, dye = new T.Color(colour), brightest = Math.max(dye.r, dye.g, dye.b, 0.01);
  // `bold` keeps the full contrast of the weave; the cloth is then darker on
  // the whole than the colour it was given, which is that of its palest yarn.
  const { map, mean } = !bold && brightest > cloth.deep.mean ? cloth.pale : cloth.deep;
  const m = finish(name, ground ? new T.Color(0xffffff) : dye.clone().multiplyScalar(Math.min(1 / mean, 1 / brightest)), rough ?? kind.rough, weave === 'leather' ? 0.5 : 0.24, {
    map: ground ? cloth.two(colour, ground) : map, normalMap, sheen: sheen ?? kind.sheen, sheenRoughness: 0.6, sheenColor: dye.clone().lerp(new T.Color(0xffffff), 0.35), side,
  });
  // A repeat this many units long, see layout.mjs.
  Object.assign(m.userData, { cloth: true, tile: kind.tile * scale });
  // White cloth has coloured shadows. See ao.mjs.
  if (shadow) m.userData.shadow = new T.Color(shadow).toArray().map((c) => +(0.42 * c).toFixed(4));
  m.customProgramCacheKey = () => 'muzimo/woven/' + (weave === 'leather' ? 0 : 1);
  m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `const float fuzz = ${weave === 'leather' ? '.3' : '1.'};\n${nap}\n#include <opaque_fragment>`); };
  return m;
}
