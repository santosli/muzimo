// The face from numbers: skin, two eyes, brows, a mouth and ears. Every
// moving part is a morph on one sheet, driven by the same speech and mood
// channels for every character.
import {
  PI, TAU, abs, sin, cos, sqrt, hypot, bell, mix, clamp, ramp, profile, coat, joint, sideName, tex, oval,
} from '../motion/shape.mjs';
import * as T from 'three';
import { morphs, morphStrip } from './surface.mjs';
import { skinMaterial, plain, linear, blend } from './pigment.mjs';
import { fineSkin, deepTone } from './complexion.mjs';
import { combBrow } from './browhair.mjs';
import { sweptLashes } from './lashes.mjs';
import { finish } from '../motion/shape.mjs';

const closure = (open) => 1 - clamp(open / 0.6);
const rgb255 = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export const faceDefaults = {
  skin: { finish: 'smooth', color: '#ffd9c2', blush: '#ff8f86', blushAmount: 0.5, blushSize: 1, blushX: 0, blushY: 0, bright: 0, depth: 0 },
  eyes: {
    x: 60, y: 108, width: 32, up: 29, down: 23, tilt: 1.5, white: '#fbf6f3', round: 0, crease: 0,
    iris: { finish: 'silk', rx: 22, ry: 26, dx: 0, top: '#3a2a3f', bottom: '#a5678f', pupil: '#1d1420', rim: '#2b1c30', glow: 0.5, spark: 1 },
    lash: { style: 'drawn', color: '#2a1d22', inner: undefined, weight: 1, wing: 1, lower: 0.35, spikes: 0, point: 1, tips: undefined },
  },
  brows: { finish: 'solid', color: '#4a3734', y: 0, weight: 1, length: 1, tilt: 0, airy: 0 },
  mouth: { y: 42, width: 1, line: 1, color: '#b06a58', lip: '#eba793', inside: '#6d2f35', tongue: '#e08a86' },
  ears: { style: 'human', size: 1 },
  nose: { tint: 0.5, shine: 0, ball: 0, color: '#f08a78' },
};
export function fillFace(spec = {}) {
  const out = {};
  for (const [k, v] of Object.entries(faceDefaults)) out[k] = { ...v, ...spec[k] };
  out.eyes.iris = { ...faceDefaults.eyes.iris, ...spec.eyes?.iris };
  out.eyes.lash = { ...faceDefaults.eyes.lash, ...spec.eyes?.lash };
  return out;
}

export function makeFace(head, skull, input) {
  const spec = fillFace(input);
  const group = joint(head, 'Face');
  const E = spec.eyes, M = spec.mouth;
  const front = skull.front, tipSize = input.head?.noseSize ?? 1, tipY = input.head?.noseY ?? 0;
  const fine = spec.skin.finish === 'fine', skin = fine ? fineSkin(spec.skin.color, 'Skin', { eyes: E, mouth: M, glasses: input.glasses, bright: spec.skin.bright, shine: spec.nose.shine, noseSize: tipSize, noseY: tipY }) : skinMaterial(spec.skin.color);
  const sheen = fine ? skin.variant('face') : skin, warm = deepTone(spec.skin.color);

  // --- shared measurements -------------------------------------------------
  function lidDepth(x, y, z, s) {
    const w = ramp(s * x, 1, 31) * ramp(z, 53, 102);
    return w * (3.4 * bell(s * x - E.x, 38) * bell(y - E.y, 28) - 1.4 * bell(s * x - 61, 42) * bell(y - 146, 12));
  }
  function openJaw(x, y, z, jaw) {
    const w = ramp(y, 95, 19.5) * ramp(z, -22, 68) * jaw;
    return [x * (1 - 0.016 * w), y - 10.5 * w, z - 3.2 * w];
  }

  // --- head ----------------------------------------------------------------
  const blush = linear(spec.skin.blush), flesh = linear(spec.skin.color);
  const stain = blush.map((v, i) => v / Math.max(0.02, flesh[i]));
  function tone(x, y, z) {
    const face = ramp(z, 19, 110);
    const cheek = bell(abs(x) - (E.x + 18 + spec.skin.blushX), 25 * spec.skin.blushSize) * bell(y - (E.y - 38 + spec.skin.blushY), 15 * spec.skin.blushSize) * face * spec.skin.blushAmount;
    const tip = bell(x, 9 * tipSize) * bell(y - 81 - tipY, 8 * tipSize) * face * spec.nose.tint * spec.skin.blushAmount;
    const k = clamp(0.62 * cheek + 0.34 * tip);
    const socket = 1 - 0.05 * bell(abs(x) - E.x, 40) * bell(y - (E.y + 24), 12) * face;
    const under = 1 - 0.06 * ramp(y, 22, 0);
    if (!fine) return stain.map((s) => mix(1, s, k) * socket * under);
    // Where blood is close to the skin: the nose, the rims of the eyes.
    const near = (0.4 * spec.nose.tint * bell(x, 11 * tipSize) * bell(y - 82 - tipY, 10 * tipSize) + 0.12 * bell(x, 12 * tipSize) * bell(y - 82 - tipY + 7 * tipSize, 7 * tipSize) + 0.08 * bell(abs(x) - 90, 22) * bell(y - 60, 40) + 0.06 * bell(abs(x) - E.x, 42) * bell(y - (E.y + 20), 15)) * face;
    return stain.map((s, i) => mix(1, s, k) * mix(1, warm[i], near) * mix(1, socket, 0.6) * under);
  }
  const dome = coat(group, 'Head_Sculpt', sheen, 220, 156, (u, v) => {
    const az = (u - 0.5) * TAU, h0 = skull.base + (315.2 - skull.base) * (0.5 - 0.5 * cos(PI * v));
    const a = az - 0.65 * az * bell(az, 0.265), y = h0 - 0.52 * (h0 - 78) * bell(h0 - 78, 24);
    const x = skull.at(y, 1) * sin(a);
    const z = cos(a) >= 0 ? front(x, y) : mix(skull.at(y, 4), skull.at(y, 3), -cos(a));
    return [x, y, z, tone(x, y, z), 0.5 + a / TAU, y / 315.2];
  }, { wrap: true });
  morphs(dome, [
    (x, y, z) => openJaw(x, y, z, 1),
    (x, y, z) => {
      const w = bell(abs(x) - 71, 45) * bell(y - 69, 23) * ramp(z, 28, 87);
      return [x * (1 + 0.02 * w), y + 3 * w, z + 2.75 * w];
    },
    ...[-1, 1].map((s) => (x, y, z) => [x, y, z + lidDepth(x, y, z, s)]),
  ], ['jawOpen', 'cheekRaise', 'lidClose_R', 'lidClose_L']);

  // --- eyes ----------------------------------------------------------------
  const spanX = E.width * 3.1, spanY = (E.up + E.down) * 1.45, midY = E.y + (E.up - E.down) * 0.5;
  function eyePoint(xVal, v, s, open, half = false) {
    const t = -cos(xVal * PI), f = Math.max(0, sin(xVal * PI));
    const x = s * (E.x + E.width * t);
    const slant = E.tilt * t;
    const shut = E.y - E.down * 0.42 + 9 * f ** 1.5 * -0.2 + slant * 0.6;
    const low = E.y + slant - (half ? 0.86 : 1) * E.down * f ** (0.8 + 0.2 * E.round);
    const high = E.y + slant + (half ? 0.42 : 1) * E.up * f ** (0.74 + 0.16 * E.round);
    const y = mix(shut + 7 * f, mix(low, high, v), open);
    const sheet = front(x, y);
    const z = sheet + (1 - open) * (lidDepth(x, y, sheet, s) - 0.65) + open * (1.1 + 0.8 * E.round + 6.6 * f ** 0.96 * (0.26 + 0.74 * sin(v * PI)));
    return [x, y, z];
  }
  const I = E.iris;
  const paint = Object.fromEntries(['top', 'bottom', 'pupil', 'rim'].map((k) => [k, rgb255(I[k])]));
  const white = rgb255(E.white);
  // A glass eye: one long gradient under a clear dome. Dark below the lid,
  // the light collects at the far side of the dome, at the bottom.
  function glass(x, y, r, sclera) {
    const down = clamp(0.5 - y / I.ry / 2), pit = hypot(x / (I.rx * 0.4), (y - 0.5) / (I.ry * 0.42));
    let c = blend(paint.top, paint.bottom, ramp(down, 0.24, 0.9));
    const pool = I.glow * bell(hypot(x / I.rx / 1.5, (y + I.ry * 0.84) / I.ry), 0.42), pale = paint.bottom.map((n) => n + (255 - n) * 0.72);
    c = blend(c, pale, pool);
    c = blend(c, blend(paint.pupil, paint.bottom, 0.3 * ramp(down, 0.42, 0.75)), ramp(pit, 1.05, 0.93));
    c = blend(c, paint.rim, ramp(r, 0.9, 0.985) * mix(0.95, 0.24, ramp(down, 0.5, 1)));
    c = c.map((n) => n * (1 - 0.42 * ramp(y, I.ry * 0.12, I.ry * 0.8)));
    const spot = I.rx * 0.25, light = ramp(hypot((x + I.rx * 0.34) / spot, (y - I.ry * 0.53) / spot), 1.1, 0.92), small = 0.8 * I.spark * ramp(hypot((x - I.rx * 0.36) / (I.rx * 0.12), (y + I.ry * 0.46) / (I.ry * 0.11)), 1.2, 0.85);
    return blend(blend(sclera, c, ramp(r, 1.012, 0.988)), [255, 255, 255], Math.max(light, small));
  }
  function irisSheet(s) {
    return tex(512, 512, (u, v) => {
      const x = (u - 0.5) * spanX + s * I.dx, y = (v - 0.5) * spanY + (I.dy ?? -1);
      const r = hypot(x / I.rx, y / I.ry);
      const lidShade = ramp(y, E.up * 0.15, E.up * 1.02);
      const sclera = white.map((c, i) => c * (1 - lidShade * [0.17, 0.2, 0.15][i]));
      const cover = ramp(r, 1.03, 0.97);
      if (!cover) return sclera;
      const a = Math.atan2(y / I.ry, x / I.rx), low = ramp(-y, -I.ry * 0.5, I.ry * 0.86);
      if (I.finish === 'glass') return glass(x, y, r, sclera);
      const silk = (0.6 * sin(a * 41 + 1.7 * sin(17 * a)) + 0.4 * cos(113 * a)) * bell(r - 0.72, 0.2);
      let c = blend(paint.top, paint.bottom, low);
      const caustic = I.glow * bell(r - 0.74, 0.2) * ramp(-y, -2, I.ry * 0.7);
      c = c.map((n) => n + (255 - n) * 0.5 * caustic + 12 * silk * (0.3 + 0.7 * low));
      c = blend(c, paint.pupil, ramp(hypot(x / (I.rx * 0.44), (y - 0.5) / (I.ry * 0.46)), 1.12, 0.9));
      c = blend(c, paint.rim, 0.92 * ramp(r, 0.84, 0.99));
      c = c.map((n) => n * (1 - 0.32 * ramp(y, I.ry * 0.2, I.ry * 0.95)));
      // Both catchlights sit towards the viewer's left, so the pair reads
      // as one window rather than two crossed eyes.
      const hx = x;
      const big = ramp(hypot((hx + I.rx * 0.34) / (I.rx * 0.25), (y - I.ry * 0.42) / (I.ry * 0.25)), 1.12, 0.92);
      const small = 0.8 * I.spark * ramp(hypot((hx - I.rx * 0.36) / (I.rx * 0.12), (y + I.ry * 0.46) / (I.ry * 0.11)), 1.2, 0.85);
      return blend(blend(sclera, c, cover), [255, 255, 255], Math.max(big, small));
    }, { repeat: false });
  }
  const lashM = finish('Lashes', new T.Color(E.lash.color), 0.68, 0.2);
  const foldM = plain('Eyelid_Fold', '#' + new T.Color(spec.skin.color).multiply(E.crease ? new T.Color(0.68, 0.36, 0.27) : new T.Color(0.78, 0.5, 0.44)).getHexString(), 0.75);
  function makeEye(s) {
    const n = sideName(s), map = irisSheet(s), nu = 64, nv = 28;
    const m = finish('Iris_' + n, 0xffffff, 0.26, I.finish === 'glass' ? 0.05 : 0.2, { map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 });
    const point = (u, v, k) => {
      const [x, y, z] = eyePoint(u, v, s, k === 'blink' ? 0.001 : 1, k === 'lowerLid');
      const a = 1 - 0.26 * ramp(v, 0.72, 1) - 0.12 * (1 - sin(PI * u));
      return [x, y, z, [a, a, a], 0.5 + (s * x - E.x) * s / spanX, 0.5 + (y - midY) / spanY];
    };
    const ball = morphStrip(group, 'Eye_' + n, m, nu, nv, ['blink', 'lowerLid'], point, s < 0);
    const uv = ball.geometry.attributes.uv, rest = uv.array.slice(), shut = [], half = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      shut.push(point(i / nu, j / nv, 'blink')[5]);
      half.push(point(i / nu, j / nv, 'lowerLid')[5]);
    }
    const L = E.lash;
    // The upper lash: a ribbon wrapped round the lid that thickens towards
    // the outer corner and leaves the eye with a small upturned wing.
    const swept = L.style === 'swept' ? sweptLashes({ group, name: n, s, eyes: E, eyePoint, lidDepth, front }) : null;
    const upper = swept ? swept[0] : morphStrip(group, 'Lashes_' + n, lashM, 60, 12, ['blink', 'lowerLid'], (u, v, key) => {
      const closed = key === 'blink', low = key === 'lowerLid';
      const tail = clamp((u - 0.8) / 0.2), t = Math.min(1, u / 0.93);
      const f = Math.max(0, sin(PI * t));
      const [px, py] = eyePoint(t, 1, s, closed ? 0 : 1, low);
      const x = px + s * (6.6 * L.wing * tail ** 1.6);
      const y0 = py + (closed ? -1.4 * tail : 1.6 * f + 3.2 * L.wing * tail ** 1.3);
      const w = L.weight * (closed ? 4.6 : 7.4) * (0.2 + 0.72 * sqrt(f) + 0.5 * t ** 4) * (1 - 0.97 * tail ** 1.4);
      const inner = 0.03 + 0.97 * sqrt(ramp(u, 0, 0.08));
      const y = y0 + sin(TAU * v) * w * 0.5 * inner;
      const sheet = front(x, y), lid = closed ? lidDepth(x, y, sheet, s) : 0;
      return [x, y, sheet + lid + (closed ? 1.2 : 1.6 + 2.6 * f) + cos(TAU * v) * (0.6 + f) * inner * (1 - 0.9 * tail)];
    }, s < 0);
    // Drawn lashes: a few points fanned out from the outer corner. They ride
    // on the lid and turn downwards when the eye shuts.
    const spikes = swept ? swept.slice(1) : Array.from({ length: Math.round(L.spikes) }, (_, i) => {
      const at = 0.985 - 0.105 * i, long = (20 - 2 * i) * L.wing ** 0.5 * L.point, up = -0.02 + 0.3 * i;
      return morphStrip(group, `Lash_Point_${i}_` + n, lashM, 14, 10, ['blink', 'lowerLid'], (u, v, key) => {
        const closed = key === 'blink', [px, py] = eyePoint(at, 1, s, closed ? 0 : 1, key === 'lowerLid');
        const turn = (closed ? -0.55 + 0.25 * i : up) + 0.5 * u, reach = long * u - 2.5;
        const thick = 4.8 * L.point * L.weight ** 0.5 * (1 - u) ** 0.8 + 0.15;
        const x = px + s * (cos(turn) * reach - sin(turn) * thick * sin(TAU * v)), y = py + 1.5 + sin(turn) * reach + cos(turn) * thick * sin(TAU * v);
        const sheet = front(x, y);
        return [x, y, sheet + (closed ? lidDepth(x, y, sheet, s) + 1 : 2.4) + 2.2 * u + cos(TAU * v) * 0.9 * (1 - u)];
      }, s < 0);
    });
    const lower = morphStrip(group, 'Lower_Lash_' + n, lashM, 40, 8, ['blink', 'lowerLid'], (u, v, key) => {
      const t = 0.46 + 0.5 * u, [x, y0] = eyePoint(t, 0, s, key === 'blink' ? 0 : 1, key === 'lowerLid');
      const w = key === 'blink' ? 0.05 : 3.4 * L.lower * sin(PI * clamp(u * 0.94)) ** 0.7 * (0.4 + 0.6 * u);
      const y = y0 - 0.4 + sin(TAU * v) * w * 0.5, sheet = front(x, y);
      return [x, y, sheet + (key === 'blink' ? lidDepth(x, y, sheet, s) - 1.4 : 1.1) + cos(TAU * v) * 0.5];
    }, s < 0);
    const fold = morphStrip(group, 'Eyelid_' + n, foldM, 36, 7, ['blink', 'lowerLid'], (u, v, k) => {
      const closed = k === 'blink', [x, y0] = eyePoint(0.1 + 0.76 * u, 1, s, closed ? 0 : 1, k === 'lowerLid');
      const y = y0 + (closed ? 0 : 6.5 + E.crease + 2 * sin(PI * u)) + sin(v * TAU) * (closed ? 0.04 : E.crease ? 0.7 : 0.8) * sin(PI * u);
      const sheet = front(x, y);
      return [x, y, sheet + (closed ? lidDepth(x, y, sheet, s) - 0.91 : 1.1) + cos(v * TAU) * 0.7];
    }, s < 0);
    let was = '';
    return (open, gx, gy) => {
      const key = open + ' ' + gx + ' ' + gy;
      if (was === key) return;
      was = key;
      const c = closure(open), low = clamp((1 - open) / 0.4) - c;
      for (const o of [ball, upper, lower, fold, ...spikes]) {
        o.morphTargetInfluences[0] = c;
        o.morphTargetInfluences[1] = low;
      }
      ball.visible = open > 0.049;
      for (let i = 0; i < uv.count; i++) {
        uv.array[2 * i] = rest[2 * i] - gx * 0.1;
        uv.array[2 * i + 1] = mix(rest[2 * i + 1], shut[i], c) + low * (half[i] - rest[2 * i + 1]) - gy * 0.1;
      }
      uv.needsUpdate = true;
    };
  }

  // --- brows ---------------------------------------------------------------
  const B = spec.brows;
  const browM = finish('Brows', new T.Color(B.color), 0.7, 0.2);
  const browLift = E.y + E.up - 139 + B.y;
  const browStyles = {
    rest: [158, 167, 154], high: [167, 180, 164], low: [148, 151, 153], angry: [146, 166, 186],
    sad: [180, 163, 149], arch: [166, 188, 157], flat: [157, 155, 151],
  };
  function makeBrow(s) {
    const keys = Object.keys(browStyles).slice(1), hairs = B.finish === 'combed', thick = hairs ? 0.7 : 1;
    const locate = (u, v, k) => {
      const [inner, mid, outer] = browStyles[k];
      const x = s * (E.x - 37 * B.length + 72 * B.length * u + (k === 'angry' ? -5 : k === 'sad' || k === 'high' ? -8 * (1 - u) : 0));
      const y0 = mix(mix(inner, mid, u), mix(mid, outer, u), u) + browLift + B.tilt * (u - 0.5) * 12 + 3.4 * sin(PI * u);
      const taper = sqrt(clamp(u / 0.16)) * (0.2 + 0.8 * sqrt(clamp((1 - u) / 0.45)));
      const a = v * TAU - PI, y = y0 + sin(a) * taper * 4.6 * B.weight;
      return [x, y, front(x, y) + 1.2 + cos(a) * 2.4 * thick * taper];
    };
    const m = morphStrip(group, 'Eyebrow_' + sideName(s), browM, 48, 14, keys, locate, s < 0);
    if (hairs) combBrow(m, 'Eyebrow_Hairs_' + sideName(s), s, { colour: B.color, flesh: spec.skin.color, weight: B.weight, length: B.length, airy: B.airy, locate });
    return (styles) => {
      const a = m.morphTargetInfluences;
      a.fill(0);
      for (const [style, w] of styles) if (keys.includes(style)) a[keys.indexOf(style)] += w;
    };
  }

  // --- mouth ---------------------------------------------------------------
  const poses = {
    rest: [25.5, 0.38, 7.25, 0, 0], flat: [23, 0.34, 0, 0, 0], frown: [24, 0.38, -7, 1, 0], grin: [29, 1.2, 8.8, 1, 0],
    aa: [24, 23, 2, 0, 1], ee: [31, 14, 6, 0, 0.69], closedRound: [10, 0.34, 1, 0, 0], oh: [14, 23, 0, 0, 1],
    purse: [10.85, 12.85, 0, 1, 0.54], smile: [32, 23, 10, 1, 1], leftLift: [25.5, 0.38, 7.25, 0, 0, 1],
    rightLift: [25.5, 0.38, 7.25, 0, 0, -1], tucked: [20, 0.38, 1.2, -0.8, 0],
  };
  const visemes = Object.keys(poses).slice(1), strips = [];
  const piece = (id, m, w, d, f) => strips.push(morphStrip(group, id, m, w, d, visemes, (u, v, key) => {
    const [w0, h, bend, off, jaw, side = 0] = poses[key];
    const wide = w0 * M.width;
    const [t, dy, z, k = 1] = f(u, v, h);
    const lift = side ? Math.max(0, t * side) ** 1.68 : 0, curve = 1 - t * t;
    const x = wide * t + 2.2 * side * lift;
    const y = M.y + off + bend * (t * t - 0.43) + h * 0.2 * curve + dy + lift * 5.32;
    return [...openJaw(x, y, front(x, y) + z, jaw), [k, k, k]];
  }));
  const gape = (t, h) => Math.max(0, 1 - t * t) ** 0.66 * h;
  piece('Oral_Cavity', plain('Mouth_Inside', M.inside, 0.95), 38, 9, (u, v, h) => {
    const t = -cos(u * PI);
    return [t, (v - 0.56) * gape(t, h), 0.82, 1.3 - v * 0.6];
  });
  piece('Upper_Teeth', plain('Teeth', '#fffaf2', 0.43), 32, 3, (u, v, h) => {
    const t = (2 * u - 1) * 0.9, k = ramp(h, 2, 11);
    return [t, (0.44 - (1 - v) * 0.2 * k) * gape(t, h), 1.02, 0.95 - 0.25 * t * t];
  });
  piece('Tongue', plain('Tongue', M.tongue, 0.8), 32, 6, (u, v, h) => {
    const t = (2 * u - 1) * 0.82;
    return [t, (-0.56 + v * 0.44 * ramp(h, 2, 18) * (1 - t * t * 1.42)) * gape(t, h), 1.05, 0.95 - 0.25 * t * t + 0.12 * v];
  });
  for (const up of [true, false])
    piece(up ? 'Upper_Lip' : 'Lower_Lip', plain(up ? 'Lip_Line' : 'Lip_Soft', up ? M.color : M.lip, 0.72), 44, 10, (u, v, h) => {
      const t = u * 2 - 1, k = 1 - 0.74 * abs(t) ** 12, thick = (up ? 1.04 : 0.72) * M.line * k, r = TAU * v;
      return [t, (up ? 0.44 : -0.56) * gape(t, h) + sin(r) * thick, 1.18 + cos(r) * thick - (up ? 0 : 0.38 * ramp(h, 3.2, 0.6)), 0.95 + 0.14 * cos(r)];
    });
  function mouth(gap, shape, curve, mood, rawMood, line, micro) {
    const f = clamp(gap), round = clamp(-shape), smile = clamp(shape), on = {};
    if (mood === 3) on.smile = f;
    else {
      const p = clamp(round * 1.22) * ramp(f, 0.022, 0.173), pucker = clamp(f / 0.54), wide = ramp(f, 0.31, 0.72);
      on.purse = p * pucker * (1 - wide);
      on.oh = p * f * wide;
      on.closedRound = p * (1 - pucker) * (1 - wide) + p * (1 - f) * wide;
      on.ee = f * smile;
      on.aa = f * (1 - p - smile);
    }
    const still = clamp(1 - Object.values(on).reduce((a, b) => a + b, 0));
    if (line != null) {
      on.frown = still * clamp(-line - 0.54);
      on.flat = still * clamp(-line * 1.85) - on.frown;
      on.grin = still * clamp(line);
    } else if (curve < -0.06) {
      const k = clamp(-curve * 1.3);
      on.frown = k * still;
      on.flat = (1 - k) * still;
    } else if (curve > 0.07) on.grin = still * curve;
    else if (rawMood < 0 || mood === 4) on.flat = still * (mood === 4 ? 1 : clamp(-rawMood));
    if (micro) {
      const seal = micro.press * ramp(f, 0.21, 0.018), lift = micro.smile * (1 - seal), side = micro.corner;
      for (const k of ['flat', 'frown', 'grin']) on[k] = (on[k] || 0) * (1 - seal) * (1 - lift);
      on.grin += lift * still;
      on.tucked = seal * still;
      on[side > 0 ? 'leftLift' : 'rightLift'] = abs(side) * (1 - seal) * (1 - 0.38 * round);
    }
    for (const o of strips) visemes.forEach((name, i) => (o.morphTargetInfluences[i] = on[name] || 0));
  }

  // --- ears ----------------------------------------------------------------
  function makeEar(s) {
    const size = spec.ears.size, ear = joint(group, 'Ear_' + sideName(s), s * 127 * skull.width, 88, 5);
    ear.rotation.set(0, s * 0.66, -s * 0.22);
    ear.scale.setScalar(size);
    const line = profile([[0, 13.6], [0.22, 14.2], [0.4, 16.4], [0.6, 20.6], [0.75, 22.8], [0.86, 20.4], [0.96, 13], [1, 2], [1.15, -5]]);
    coat(ear, 'Pinna_' + sideName(s), fine ? skin.variant('ear') : sheen, 68, 48, (u, v) => {
      const a = TAU * u, t = PI * (1 - v), fr = cos(t) > 0, r = sin(t);
      const x = 36 * r * cos(a), y = 36 * r * sin(a);
      const bowl = 2.3 * bell(s * x - 1, 12.8) * bell(y + 1, 14.2);
      const z = fr ? line(r) - bowl : 2 + 24 * cos(t);
      const k = clamp(0.5 * (fr ? 1 - ramp(r, 0.16, 1.02) : 0) * Math.min(0.7, spec.skin.blushAmount) + 0.04);
      return [x, y, z, stain.map((c) => mix(1, c, k) * (1 - 0.1 * k)), x / 821, y / 314];
    }, { wrap: true });
  }
  // A round nose of another colour, for clay, felt and clown faces.
  if (spec.nose.ball) oval(group, 'Nose_Ball', skinMaterial(spec.nose.color, 'Nose'), [0, 77, front(0, 77) - spec.nose.ball * 0.12], [spec.nose.ball * 1.15, spec.nose.ball * 0.92, spec.nose.ball * 0.8], 32, 22);
  if (spec.ears.style === 'human') for (const s of [-1, 1]) makeEar(s);

  const eyes = [-1, 1].map(makeEye), brows = [-1, 1].map(makeBrow);
  const browKeys = {
    '-1': [['angry', 0.49], ['angry', 0.49]], 1: [['high', 0.84], ['high', 0.84]], 2: [['low', 0.69], ['arch', 0.86]],
    3: [['arch', 0.62], ['arch', 0.62]], 4: [['sad', 0.28], ['low', 0.53]], 5: [['sad', 1], ['sad', 1]],
    6: [['sad', 0.66], ['flat', 0.58]], 7: [['angry', 0.56], ['high', 1]], 8: [['angry', 1], ['angry', 1]],
  };
  return {
    group, skin, spec, front,
    update(p) {
      const mood = Math.round(p.ParamMood), gap = clamp(p.ParamMouthOpenY);
      const w = dome.morphTargetInfluences;
      w[0] = clamp(0.5 * gap + p.ParamMouthJaw);
      w[1] = clamp(clamp(p.ParamMouthCheek * 0.68 + 0.1 * gap) + 0.25 * (p.micro?.smile || 0));
      mouth(gap, p.ParamMouthForm, p.ParamLipCurve, mood, p.ParamMood, p.lineCurve, p.micro);
      for (let i = 0; i < 2; i++) {
        const open = i ? p.ParamEyeLOpen : p.ParamEyeROpen;
        w[2 + i] = closure(open);
        eyes[i](open, p.ParamEyeBallX + (i ? -1 : 1) * (p.focusNear || 0) * 0.098, p.ParamEyeBallY);
        const styles = [];
        const add = (m, amount) => {
          const target = browKeys[Math.round(m)]?.[i];
          if (target) styles.push([target[0], amount * target[1]]);
        };
        const reacting = p.ParamReaction != null && p.ParamRestMood <= 2;
        const calm = reacting ? p.ParamRestMood : p.ParamMood, weight = reacting ? p.ParamEmotionWeight : 0;
        if (abs(calm) < 1) add(Math.sign(calm), abs(calm) * (1 - weight));
        else add(calm, 1 - weight);
        if (weight) add(p.ParamReaction, weight);
        if (p.micro) {
          const v = p.micro.brows[i], sad = p.micro.sad * (i ? 0.56 : 0.85), gain = abs(v) * (1 - sad);
          for (const st of styles) st[1] *= clamp(1 - gain - sad);
          if (gain) styles.push([v < 0 ? 'low' : i ? 'arch' : 'high', gain]);
          if (sad) styles.push(['sad', sad]);
        }
        brows[i](styles);
      }
    },
  };
}
