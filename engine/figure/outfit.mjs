// One body, dressed from a description. Arms and overall height never change
// between characters, so every gesture lands where it should. Only the knee
// may sit higher or lower on the leg.
import * as T from 'three';
import {
  PI, TAU, sin, cos, abs, sqrt, bell, mix, clamp, ramp, profile, vec, coat, joint, bone, oval, torus, sweep, tube, sideName, signPow,
} from '../motion/shape.mjs';
import { morphs } from './surface.mjs';
import { clothMaterial, plain } from './pigment.mjs';
import { frill } from './kit.mjs';
import { skinLeg, trouserPoint } from './legwear.mjs';
import { bindSteps } from './footing.mjs';
import { makeClog } from './clog.mjs';

export const outfitDefaults = {
  top: { color: '#5b6b8c', weave: null, trimWeave: null, trim: null, collar: 'round', length: 0, puffy: 0, buttons: 0, buttonColor: '#f4ead8', buttonSize: 5, stripe: null, stripeWidth: 17, collarSize: 1, piping: null },
  sleeve: { type: 'long', color: null, weave: null, cuff: null, stripe: null, wide: 0 },
  bottom: { type: 'trousers', color: '#3c3f4d', weave: null, trim: null, length: 118, flare: 62, pleats: 14 },
  legs: { type: 'bare', color: '#ffffff', weave: null, top: 190, form: 'straight', knee: 0 },
  shoes: { type: 'sneaker', color: '#f6f1e8', weave: null, sole: '#e9dfd0', accent: '#c9bfb2' },
};
export function fillOutfit(spec = {}) {
  const o = {};
  for (const [k, v] of Object.entries(outfitDefaults)) o[k] = { ...v, ...spec[k] };
  o.sleeve.color ??= o.top.color;
  o.sleeve.stripe ??= o.top.stripe;
  o.top.trim ??= o.top.color;
  // A knitted top has ribbed edges, a woven one is edged with itself.
  o.top.trimWeave ??= { jersey: 'rib', cable: 'rib', rib: 'rib', marled: 'rib' }[o.top.weave] ?? o.top.weave;
  o.sleeve.weave ??= o.top.weave;
  o.bottom.trim ??= o.bottom.color;
  // Over a skirt there is no room for a long top, so it is tucked in.
  if (o.bottom.type === 'skirt') o.top.length = Math.min(0, o.top.length);
  return o;
}
const cloth = (name, color, o) => clothMaterial(name, color, { side: T.DoubleSide, ...o });

// Half width, front and back of the clothed trunk, hem to collar.
const trunk = profile([
  [292, 95, 66, 66], [310, 94, 66, 66], [334, 89, 64, 64], [372, 79, 60, 58], [408, 78, 59, 57], [448, 84, 61, 59], [492, 91, 62, 60],
  [522, 92, 60, 58], [540, 79, 55, 54], [553, 57, 47, 50], [562, 39, 40, 42],
]);
/** The body inside the clothes, a little smaller than the shirt. */
export const trunkUnder = (y, column = 1) => trunk(y, column) - 3 - 8 * ramp(y, 545, 562);
export function torso(a, y, lift = 0) {
  const c = cos(a), s = sin(a);
  const w = trunk(y) + lift, d = trunk(y, c > 0 ? 2 : 3) + lift;
  const front = Math.max(0, c);
  return [w * signPow(s, 0.88), y - 17 * ramp(y, 520, 560) * front * front, d * signPow(c, 0.88)];
}

// How far this garment stands off the trunk: padding, then a few soft folds.
const looseness = (t, a, y) =>
  t.puffy * (9 * bell(y - 350, 60) + 5 * bell(y - 470, 50)) + 0.7 * sin(7 * a + y * 0.02) * bell(y - 372, 44) + 1.7 * bell(y - 366 - 12 * sin(a), 9) * abs(sin(a));
/** The outside of the top as worn. Pockets, badges and straps sit on this. */
export const topSurface = (t) => (a, y, lift = 0) => torso(a, y, lift + looseness(t, a, y));

export function makeTop(upper, o) {
  const group = joint(upper, 'Top');
  const t = o.top, m = cloth('Top_Cloth', t.color, { weave: t.weave }), trim = cloth('Top_Trim', t.trim, { weave: t.trimWeave });
  const hem = 300 - t.length;
  const soft = (a, y) => looseness(t, a, y);
  coat(group, 'Top_Body', m, 88, 66, (u, v) => {
    const a = (u - 0.5) * TAU, y = mix(hem, 562, v);
    const p = torso(a, Math.max(292, y), soft(a, y) + (y < 292 ? (292 - y) * 0.1 : 0));
    p[1] += y < 292 ? y - 292 : 0;
    const k = 0.93 + 0.07 * ramp(y, hem, hem + 60);
    return [...p, [k, k, k], a * 1.2, v * 4];
  }, { wrap: true });
  const ring = (name, y0, y1, lift) => coat(group, name, trim, 80, 8, (u, v) => {
    const a = (u - 0.5) * TAU, p = torso(a, mix(y0, y1, v), lift * sin(PI * v) ** 0.6 + 0.6 + soft(a, y0));
    const k = 0.97 + 0.03 * cos(a * 90);
    return [...p, [k, k, k], a, v];
  }, { wrap: true });
  if (t.length <= 0) ring('Top_Hem', hem, hem + 13, 1.6);
  if (t.collar === 'round') ring('Top_Neckband', 549, 563, 3);
  if (t.collar === 'high') coat(group, 'Top_Turtleneck', trim, 60, 16, (u, v) => {
    const a = (u - 0.5) * TAU, y = 548 + 34 * v, r = 44 + 4 * sin(PI * v) - 1.5 * v;
    return [r * sin(a) * 1.02, y - 6 * Math.max(0, cos(a)) ** 2 * (1 - v), r * cos(a), [1, 1, 1], a, v];
  }, { wrap: true });
  if (t.collar === 'hood') {
    ring('Top_Neckband', 545, 562, 5);
    coat(group, 'Top_Hood', m, 60, 26, (u, v) => {
      const a = PI * (0.42 + 1.16 * u), q = TAU * v, r = 58 + 20 * sin(PI * u) ** 0.7;
      const fat = 8 + 17 * sin(PI * u) ** 0.8;
      return [(r + fat * cos(q)) * sin(a), 552 - 22 * sin(PI * u) + fat * 1.25 * sin(q) + 8 * (1 - sin(PI * u)), (r * 0.86 + fat * cos(q)) * cos(a) - 4, [1, 1, 1], u, v];
    }, { wrap: false });
    for (const s of [-1, 1]) tube(group, 'Hood_Cord_' + sideName(s), trim, [[s * 17, 545, 52], [s * 21, 525, 62], [s * 20, 492, 66]], 2, { ns: 18, nc: 8 });
  }
  // Stripes are bands of their own, so their edges stay sharp.
  if (t.stripe) {
    const band = cloth('Top_Stripe', t.stripe, { weave: t.weave }), w = t.stripeWidth;
    for (let y = 545 - w * 1.5, i = 0; y > hem - w; y -= 2 * w, i++) {
      const lo = Math.max(hem, y - w / 2), hi = y + w / 2;
      if (hi - lo > 2) coat(group, 'Top_Stripe_' + i, band, 88, 5, (u, v) => {
        const a = (u - 0.5) * TAU, h = mix(lo, hi, v), p = torso(a, Math.max(292, h), soft(a, h) + 1.1 + (h < 292 ? (292 - h) * 0.1 : 0));
        p[1] += Math.min(0, h - 292);
        return [...p, [1, 1, 1], a * 1.2, v];
      }, { wrap: true });
    }
  }
  const flaps = t.collar === 'peter' || t.collar === 'shirt' ? [-1, 1] : [], big = t.collarSize > 1;
  // A large collar lies on the chest; a small one stands round the neck.
  const lie = (s) => (u, v, lift = 5) => {
    const a = s * (0.05 + 3.05 * u), f = Math.max(0, cos(a)), b = Math.max(0, -cos(a)), corner = t.collar === 'shirt' ? 0.4 : 0;
    const fall = t.collarSize * (7 + 25 * f ** 0.7 + 9 * b) * Math.max(corner, sqrt(1 - (1 - Math.min(1, u / 0.15 + 0.01)) ** 2)) * v;
    const p = torso(a, 561 - fall, lift + soft(a, 561 - fall)), m = ramp(v, 0, 0.35), top = [41 * sin(a), 562 - 17 * f * f, 41 * cos(a) + 3.5];
    return p.map((q, i) => mix(top[i], q, m) + (i === 1 ? 3 * sin(PI * v) : 0));
  };
  if (big) for (const s of flaps) coat(group, 'Top_Collar_' + sideName(s), trim, 44, 16, (u, v) => [...lie(s)(u, v), [1, 1, 1], u * 4, v], { flip: s < 0 });
  if (big && t.piping) for (const s of flaps) tube(group, 'Collar_Piping_' + sideName(s), cloth('Piping', t.piping), Array.from({ length: 30 }, (_, i) => lie(s)((i / 29) ** 1.9, 1, 5.5)), 2.9);
  if (!big) for (const s of flaps) coat(group, 'Top_Collar_' + sideName(s), trim, 34, 14, (u, v) => {
    const a = s * (0.06 + 2.98 * u), wide = (t.collar === 'peter' ? 27 : 24 + 9 * bell(u, 0.2)) * sqrt(clamp(u / 0.09 + (t.collar === 'shirt' ? 0.75 : 0.03))) * v;
    const r = 41 + wide * 0.86, y = 561 - wide * (0.42 + 0.4 * Math.max(0, cos(a))) + 3.4 * sin(PI * v) - 16 * Math.max(0, cos(a)) ** 2;
    return [r * sin(a), y, r * cos(a) + 3.5, [1, 1, 1], u, v];
  }, { flip: s < 0 });
  if (t.zip) {
    const placket = (x) => tube(group, 'Top_Zip_' + (x > 0 ? 'L' : 'R'), trim, Array.from({ length: 12 }, (_, i) => {
      const y = mix(hem + 2, 538, i / 11), p = torso(0, y, 1.4 + soft(0, y));
      return [x, p[1], p[2]];
    }), 1.3, { ns: 40, nc: 8 });
    placket(-1.6), placket(1.6);
  }
  const knob = plain('Buttons', t.buttonColor, 0.4, 0.1), hole = plain('Button_Holes', '#' + new T.Color(t.buttonColor).multiplyScalar(0.3).getHexString(), 0.8), r = t.buttonSize;
  if (t.piping && t.buttons) tube(group, 'Placket_Piping', cloth('Piping_Front', t.piping), Array.from({ length: 14 }, (_, i) => { const y = mix(543, hem + 3, i / 13); return torso(-0.1, y, 2 + soft(0, y)); }), 2.2);
  for (let i = 0; i < t.buttons; i++) {
    const y = mix(344, 516, t.buttons === 1 ? 0.5 : i / (t.buttons - 1)), p = torso(0, y, 2 + soft(0, y));
    oval(group, 'Button_' + i, knob, [0, p[1], p[2]], [r, r, 1.4 + r * 0.2], 24, 12);
    if (r >= 8) for (const q of [0, 1, 2, 3]) oval(group, `Button_${i}_Hole_${q}`, hole, [(q % 2 ? 0.26 : -0.26) * r, p[1] + (q > 1 ? 0.26 : -0.26) * r, p[2] + 1.3 + r * 0.18], [r * 0.13, r * 0.13, 0.7], 10, 6);
  }
  return group;
}

export function makeSleeve(arm, elbow, roll, s, o) {
  const v0 = o.sleeve, side = sideName(s), panels = [];
  if (v0.type === 'none') return panels;
  const m = cloth('Sleeve_Cloth', v0.color, { weave: v0.weave }), cuff = cloth('Sleeve_Cuff', v0.cuff ?? v0.color, { weave: v0.weave === o.top.weave ? o.top.trimWeave : v0.weave });
  const puff = v0.type === 'puff', wide = v0.wide ?? 0;
  const upper = profile(puff
    ? [[-101, 28.4, 29.4], [-92, 28.4, 29.4], [-78, 29, 30], [-62, 34, 36], [-40, 45, 47], [-12, 50, 53], [10, 46, 50], [26, 36, 41], [37, 21, 25], [43, 8, 9], [45, 0.2, 0.2]]
    : [[-104, 28.4 + wide, 29.4 + wide], [-78, 28.6 + wide, 29.6 + wide], [-45, 30 + wide, 33 + wide], [-10, 32.5, 38], [6, 32.5, 38], [18, 28, 33], [27, 19, 23], [32, 9.5, 11.5], [34, 0.2, 0.2]]);
  const crown = puff ? 45 : 34;
  const end = v0.type === 'short' ? -46 : -103;
  const topPoint = (a, y, lift = 0) => {
    const x = sin(a), z = cos(a);
    const pleat = puff ? 1.7 * sin(a * 9) * bell(y + 20, 40) : 0.9 * bell(y + 66 - 9 * s * x + z * 6, 9) - 0.5 * bell(y + 50, 9);
    const cap = !puff && v0.type !== 'short' && y < -99 ? 1 - 0.12 * ramp(y, -96, -103) : 1;
    const k = 1 + 0.03 * (puff ? sin(a * 9) : 0);
    // On the side of the neck the cap stays low, out of the way of a collar.
    const neck = puff ? 1 : 1 - 0.5 * ramp(-s * x, 0.05, 0.8) * ramp(y, -50, 10);
    return [(upper(y) + pleat + lift) * x * cap * neck, y, (upper(y, 2) + pleat + lift) * z * cap, [k, k, k], a, y * 0.02];
  };
  const top = coat(arm, 'Sleeve_' + side, m, 48, 44, (u, v) => topPoint(TAU * (u - 0.5), mix(end, crown, 0.5 - 0.5 * cos(PI * v))), { wrap: true });
  // Bands run on from the shoulder over the elbow to the cuff.
  const band = v0.stripe && cloth('Sleeve_Stripe', v0.stripe, { weave: v0.weave }), w = o.top.stripeWidth;
  const bands = (from, to, offset, make) => {
    if (band) for (let d = w, i = 0; d < 220; d += 2 * w, i++) {
      const hi = Math.min(from, offset - d), lo = Math.max(to, offset - d - w);
      if (hi - lo > 2.5) make(i, lo, hi);
    }
  };
  const flex = (item) => morphs(item, [
    (x, y, z) => { const e = ramp(y, -98, -81) * ramp(y, -46, -74) * ramp(z, -18, 29); return [x * (1 + 0.03 * e), y + e * 3, z - 2.2 * e]; },
    (x, y, z) => { const e = ramp(y, 8, 41); const q = puff ? 0 : ramp(-s * x, -14, 20) * ramp(y, -60, 0); return [x * (1 + 0.058 * e) + s * 3 * q, y - 4.2 * e, z * (1 + 0.044 * e) - 22 * q * ramp(z, 2, 30)]; },
  ], ['elbowFold', 'capEase']);
  flex(top);
  panels.push(top);
  bands(26, end + 4, 30, (i, lo, hi) => { const b = coat(arm, `Sleeve_Stripe_${side}_${i}`, band, 48, 6, (u, v) => topPoint(TAU * (u - 0.5), mix(lo, hi, v), 1.1), { wrap: true }); flex(b); panels.push(b); });
  if (v0.type === 'short') {
    torus(arm, 'Sleeve_Hem_' + side, cuff, [0, -45, 0], 31.5 + wide, 2.3, [1, 1.07, 1], 48).rotation.x = PI / 2;
    return panels;
  }
  // The forearm half rides on the elbow and tucks into a round joint.
  oval(elbow, 'Sleeve_Elbow_' + side, m, [0, 0, 0], [28.4 + wide, 28, 29.4 + wide], 32, 20);
  const fore = profile([[-72, 23 + wide * 1.4, 23], [-60, 23.6 + wide * 1.2, 23], [-30, 26 + wide, 25.4], [-12, 28 + wide, 28.4], [0, 28.4 + wide, 29.4]]);
  const lowPoint = (a, y, lift = 0) => { const r = fore(y) + lift + 0.7 * bell(y + 16 + 5 * cos(a), 7); return [r * sin(a), y, r * cos(a), [1, 1, 1], a, y / 72 + 1]; };
  coat(elbow, 'Forearm_' + side, m, 40, 22, (u, v) => lowPoint(TAU * (u - 0.5), mix(-72, 0, v)), { wrap: true });
  bands(-6, -60, 130, (i, lo, hi) => coat(elbow, `Forearm_Stripe_${side}_${i}`, band, 40, 5, (u, v) => lowPoint(TAU * (u - 0.5), mix(lo, hi, v), 1.1), { wrap: true }));
  coat(elbow, 'Cuff_' + side, cuff, 40, 12, (u, v) => {
    const a = TAU * (u - 0.5), t = v, y = -76 + 17 * t, r = fore(-66) + 1.2 + 2.4 * sin(PI * clamp(t)) ** 0.5 - (t < 0.08 ? 5 * (1 - t / 0.08) : 0);
    return [r * sin(a), y, r * cos(a), [1, 1, 1], a, v];
  }, { wrap: true });
  return panels;
}

const bareLeg = profile([[52, 60, 23], [70, 60, 24], [100, 59, 29], [130, 58, 32], [160, 56, 32], [185, 55, 34], [220, 52, 39], [255, 49, 43.5], [290, 46, 46], [330, 42, 46]]);
// A leg with a knee, a calf and a hollow behind the joint. Columns: height,
// distance from the middle, half width, front, back. Drawn for a knee at 206.
const shapedLeg = profile([[52, 60, 27, 24, 30], [90, 61, 30, 25, 36], [120, 62, 32, 25.5, 41], [147, 63, 34.5, 26.5, 44], [176, 62.5, 38.3, 29.5, 46], [199, 60, 38, 32.5, 42.5], [219, 56.5, 37.6, 39, 34.5], [235, 55, 39.5, 44, 34], [262, 53.5, 42.6, 50, 37], [290, 50, 46, 52, 42.5], [330, 43, 47, 48, 47]]);
const kneeRise = (o) => (o.bottom.type === 'trousers' ? 0 : o.legs.knee);
/** A point on a bare leg, `a` round it from the front. */
export function legPoint(o, s, a, y, lift = 0) {
  if (o.legs.form !== 'shaped') return slimLeg(s, (a + PI) / TAU, (y - 52) / 274, lift);
  const J = 166 + kneeRise(o), h = y < J ? 52 + ((y - 52) * 154) / (J - 52) : 330 - ((330 - y) * 124) / (330 - J), c = cos(a), q = sin(a), f = clamp(c * 1.15) ** 1.5, side = 21 * q;
  // The cap sits a little above the joint, with a smile-shaped fold below.
  const cap = bell(y - J - 13, 11) * bell(side, 14) * f, fold = bell(y - J + 1 - side * side * 0.01, 8) * bell(side, 18) * f, r = lift + 3.2 * cap - 1.9 * fold;
  const x = s * shapedLeg(h) + (shapedLeg(h, 2) + r) * q, z = (shapedLeg(h, c > 0 ? 3 : 4) + r) * c;
  return [x, y, z, [1 - 0.01 * cap - 0.03 * fold, 1 - 0.09 * cap - 0.1 * fold, 1 - 0.1 * cap - 0.11 * fold], a / 2, y / 55];
}
function slimLeg(s, u, v, lift = 0) {
  const a = u * TAU - PI, y = mix(52, 326, v), r = bareLeg(y, 2) + lift + 1.6 * bell(y - 112, 26) * Math.max(0, -cos(a)) + 1.1 * bell(y - 168, 13) * Math.max(0, cos(a));
  return [s * bareLeg(y) + r * sin(a), y, r * cos(a) * 1.02 - 2 * bell(y - 112, 40), [1, 1, 1], u * 3, v * 5];
}
function shoe(foot, s, o) {
  const side = sideName(s), g = joint(foot, 'Shoe_' + side, 0, -60, 0), k = o.shoes;
  g.rotation.y = s * 0.226;
  if (k.type === 'clog') {
    const foam = (name, c, w) => cloth(name, c, w ? { weave: w, scale: 0.42, rough: 0.56 } : { rough: 0.56, sheen: 0 });
    g.userData.place = makeClog(g, s, { upper: foam('Shoe_Upper', k.color, k.weave), sole: foam('Shoe_Sole', k.sole, k.weave), metal: plain('Shoe_Button', k.accent, 0.45, 0.3) });
    return g;
  }
  const m = cloth('Shoe_Upper', k.color, k.weave ? { weave: k.weave } : { rough: k.type === 'maryjane' ? 0.34 : 0.66, sheen: 0 }), sole = plain('Shoe_Sole', k.sole, 0.8), accent = cloth('Shoe_Accent', k.accent);
  const covered = o.bottom.type === 'trousers';
  const chunky = k.type === 'maryjane' ? 0.86 : 1, tall = k.type === 'maryjane' ? 16 : 21;
  const base = (a, y, d = 0) => {
    const f = cos(a) > 0, e = 1 - 0.09 * bell(y, 3) - 0.05 * bell(y - tall, 3), len = (f ? 78 : 74) * (chunky === 1 ? 1 : 0.92);
    const z = (len * e + d) * signPow(cos(a), 0.66) + 20;
    return [(45 * chunky * e + d) * signPow(sin(a), 0.72) * (1 - 0.065 * ramp(z, 14, -45)), y + 3 * bell(z - 104, 21), z];
  };
  coat(g, 'Sole_' + side, sole, 60, 14, (u, v) => {
    const a = TAU * (u - 0.5), t = v * 1.25, inner = t > 1 ? 1 - (t - 1) * 3.9 : 1, p = base(a, 0.2 + tall * Math.min(1, t));
    return [p[0] * inner, p[1], 20 + (p[2] - 20) * inner];
  }, { wrap: true });
  coat(g, 'Tread_' + side, sole, 60, 6, (u, v) => { const p = base(TAU * (u - 0.5), 0.2); return [p[0] * v, p[1] * v + 0.05, 20 + (p[2] - 20) * v]; }, { wrap: true, flip: false });
  const rows = { sneaker: [[0, tall - 2, 42, 96, -49], [0.28, 37, 41, 91, -48], [0.45, 46, 39, 76, -46], [0.62, 55, 37, 58, -43], [0.8, 68, 33, 42, -39], [1, 82, 29, 31, -34]],
    // Under long trousers the shaft would push through the cloth.
    boot: covered ? [[0, tall - 2, 42, 96, -49], [0.3, 38, 41, 90, -48], [0.55, 52, 38, 66, -45], [0.8, 68, 33, 42, -40], [1, 82, 29, 31, -34]]
      : [[0, tall - 2, 42, 96, -49], [0.25, 38, 41, 90, -48], [0.42, 52, 38, 66, -45], [0.58, 70, 34, 42, -41], [0.8, 98, 34, 36, -38], [1, 122, 36, 37, -39]],
    maryjane: [[0, tall - 2, 36, 89, -45], [0.3, 25, 36.5, 87, -45], [0.6, 36, 34, 77, -44], [0.85, 45, 29, 62, -41], [1, 48, 24, 54, -38]] }[k.type] ?? null;
  if (!rows) throw Error(`shoes.type "${k.type}": use sneaker, boot, maryjane or clog`);
  const last = profile(rows);
  const skin = (a, v, d = 0) => {
    const f = last(v, 3), b = last(v, 4), z = (f + b) / 2 + signPow(cos(a), 0.8) * (0.5 * (f - b) + d);
    return [signPow(sin(a), 0.82) * (last(v, 2) + d) * (1 - 0.047 * ramp(z, 8, -40)), last(v), z];
  };
  coat(g, 'Shoe_Body_' + side, m, 64, 30, (u, v) => {
    const t = v * 1.12, p = skin(TAU * (u - 0.5), Math.min(1, t)), q = t > 1 ? 1 - (t - 1) * (k.type === 'maryjane' ? 1.5 : 2.4) : 1;
    const mid = (last(1, 3) + last(1, 4)) / 2;
    return [p[0] * q, p[1] - (t > 1 ? (t - 1) * 30 : 0), mid * (1 - q) + p[2] * q, [1, 1, 1], u * 4, v * 2];
  }, { wrap: true });
  if (k.type === 'maryjane') {
    const strap = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = mix(-1.5, 1.5, t); return [26 * sin(a), 47 + 24 * cos(a) ** 0.9 * 0.7 + 1, 18 + 11 * cos(a), 5, 1.7]; });
    sweep(g, 'Strap_' + side, m, strap, { axis: (p) => vec(p.x, 14, p.z - 6), ns: 30, nc: 10 });
    oval(g, 'Buckle_' + side, accent, [s * 24, 52, 21], [4.5, 4.5, 3], 16, 10);
  }
  if (k.type === 'sneaker') {
    coat(g, 'Toe_Cap_' + side, sole, 40, 10, (u, v) => skin(mix(-1.05, 1.05, u), 0.02 + 0.27 * v * (1 - 0.25 * (2 * u - 1) ** 2), 1.2));
    coat(g, 'Heel_Tab_' + side, accent, 24, 10, (u, v) => skin(PI + (u - 0.5) * 1.1, 0.05 + 0.5 * v, 1.2));
    for (let i = 0; i < 4; i++) {
      const v = 0.42 + 0.1 * i, r = 0.5 - 0.03 * i;
      tube(g, `Lace_${side}_${i}`, accent, Array.from({ length: 9 }, (_, j) => { const p = skin(mix(-r, r, j / 8), v, 1.6 + 1.2 * sin((PI * j) / 8)); return [p[0], p[1] + 1.4 * sin((PI * j) / 8), p[2]]; }), 1.9, { ns: 14, nc: 8 });
    }
  }
  if (k.type === 'boot' && !covered) torus(g, 'Boot_Rim_' + side, accent, [0, 121, -1], 36.5, 3, [1, 1.04, 1], 48).rotation.x = PI / 2;
  return g;
}

export function makeLegs(hips, skin, o) {
  const group = joint(hips, 'Lower_Body', 0, -298, 0), bones = [], fit = [], b = o.bottom;
  const wear = cloth('Bottom_Cloth', b.color, { weave: b.weave }), trim = cloth('Bottom_Trim', b.trim, { weave: b.weave });
  // Whatever the top covers is drawn in, or the waistband pokes through it.
  const hem = 300 - o.top.length;
  const looseLeg = (s, u, v, extra) => {
    const p = trouserPoint(s, u, v, extra), k = 1 - 0.1 * ramp(p[1], hem + 1, hem + 15);
    p[0] *= k; p[2] *= k;
    return p;
  };
  const rise = kneeRise(o), shaped = o.legs.form === 'shaped', bare = (s, u, v, lift = 0) => (shaped ? legPoint(o, s, u * TAU - PI, mix(52, 326, v), lift) : slimLeg(s, u, v, lift));
  const long = b.type === 'trousers', hose = o.legs.type === 'stockings' || o.legs.type === 'socks' ? cloth('Hosiery', o.legs.color, { rough: 0.9, weave: o.legs.weave }) : null;
  for (const s of [-1, 1]) {
    const n = sideName(s), thigh = bone(hips, 'UpperLeg_' + n, s * 46, -15, 0), calf = bone(thigh, 'Knee_' + n, s * 10, -117 + rise, 3), foot = bone(calf, 'Ankle_' + n, s * 6, -106 - rise, -3);
    bones.push({ thigh, calf, foot });
    const piece = joint(group, 'Leg_' + n);
    if (long) {
      coat(piece, 'Trouser_' + n, wear, 60, 59, (u, v) => looseLeg(s, u, v), { flip: s < 0 });
      coat(piece, 'Ankle_Hem_' + n, trim, 60, 6, (u, v) => looseLeg(s, u, 0.05 * v, 0.9 + 0.8 * sin(v * PI)), { flip: s < 0 });
    } else {
      coat(piece, 'Trouser_Leg_' + n, skin, shaped ? 64 : 44, shaped ? 96 : 60, (u, v) => bare(s, u, v), { wrap: true });
      if (hose) {
        const top = (o.legs.top - 52) / 274;
        coat(piece, 'Hose_' + n, hose, 44, 46, (u, v) => bare(s, u, v * top, 1.5), { wrap: true });
        coat(piece, 'Hose_Band_' + n, hose, 44, 8, (u, v) => bare(s, u, top - 0.045 * (1 - v), 1.8 + 1.7 * sin(PI * v) ** 0.6), { wrap: true });
      }
      if (b.type === 'shorts') {
        const cut = b.length > 100 ? 0.32 : 0.47 + (100 - b.length) * 0.00375;
        coat(piece, 'Trouser_Short_' + n, wear, 60, 34, (u, v) => { const t = mix(cut, 1, v); return looseLeg(s, u, t, 4 * ramp(t, cut + 0.36, cut)); }, { flip: s < 0 });
        coat(piece, 'Short_Hem_' + n, trim, 60, 6, (u, v) => { const t = cut + 0.05 * v; return looseLeg(s, u, t, 4.6 + sin(v * PI)); }, { flip: s < 0 });
      }
    }
    shoe(foot, s, o);
    foot.updateWorldMatrix(true, true);
    fit.push(skinLeg(piece, [hips, thigh, calf, foot], 166 + rise));
  }
  const stride = bindSteps(hips, bones);
  let skirt = null;
  if (b.type === 'skirt') skirt = makeSkirt(group, b, wear, trim);
  return {
    group, bones, skirt,
    update(gait) { stride(gait); for (const ease of fit) ease(); skirt?.update(bones, gait); },
    follow(p) { skirt?.follow(p); },
  };
}

// A pleated bell on the pelvis. Each thigh pushes its own side of the hem,
// and the hem trails behind a turn with the same spring as the hair.
export function skirtPoint(a, v, b, lift = 0) {
  const y = 340 - v * b.length, open = b.flare * v ** 0.72;
  const w = 88 + open + lift, d = 63 + open * 0.94 + lift;
  const pleat = 4.8 * cos(a * b.pleats) * ramp(v, 0.08, 0.7);
  return [(w + pleat) * sin(a), y + 3.4 * cos(a * b.pleats) * v * v, (d + pleat) * cos(a)];
}
function makeSkirt(group, b, wear, trim) {
  const g = joint(group, 'Skirt'), parts = [];
  parts.push(coat(g, 'Skirt_Body', wear, 168, 26, (u, v) => {
    const a = TAU * (u - 0.5), k = 0.86 + 0.14 * (0.5 + 0.5 * cos(a * b.pleats)) * v + 0.0;
    return [...skirtPoint(a, 1 - v, b), [k, k, k], a, v];
  }, { wrap: true }));
  if (b.frill) {
    const at = (v, lift) => Array.from({ length: 48 }, (_, i) => skirtPoint((TAU * i) / 48, v, { ...b, pleats: 0 }, lift));
    parts.push(frill(g, 'Skirt_Frill', trim, at(0.94, 3), { width: b.frill, waves: b.pleats * 2, depth: 5, closed: true, out: (p) => vec(p.x * 0.5, -70, p.z * 0.5), steps: 260 }));
    parts.push(frill(g, 'Skirt_Petticoat', trim, at(0.9, -16), { width: b.frill * 1.25, waves: b.pleats * 2 + 5, depth: 6, closed: true, out: (p) => vec(p.x * 0.4, -70, p.z * 0.4), steps: 260 }));
  }
  const push = (s, dir) => (x, y, z) => {
    const v = clamp((340 - y) / b.length), side = ramp(s * x, -30, 40), face = ramp(dir * z, -30, 50), w = v * side * face;
    return [x + s * 5 * w, y + (dir > 0 ? 40 : 14) * w, z + dir * 46 * w];
  };
  const drag = (dx, dz) => (x, y, z) => { const v = clamp((340 - y) / b.length) ** 1.4; return [x + dx * v, y, z + dz * v]; };
  const keys = ['frontR', 'frontL', 'backR', 'backL', 'swayR', 'swayL', 'lift'];
  const bell = (x, y, z) => { const v = clamp((340 - y) / b.length) ** 1.2; return [x * (1 + 0.16 * v), y + 16 * v, z * (1 + 0.16 * v)]; };
  // Anything sewn on (an apron, a bow at the hem) moves as the skirt does.
  const sew = (m) => { morphs(m, [push(-1, 1), push(1, 1), push(-1, -1), push(1, -1), drag(-16, 0), drag(16, 0), bell], keys); if (!parts.includes(m)) parts.push(m); };
  for (const m of [...parts]) sew(m);
  const f = vec();
  return {
    group: g, parts, sew,
    update(bones) {
      bones.forEach(({ thigh }, i) => {
        f.set(0, -1, 0).applyQuaternion(thigh.quaternion);
        for (const m of parts) { m.morphTargetInfluences[i] = clamp(f.z * 1.7, 0, 1.6); m.morphTargetInfluences[2 + i] = clamp(-f.z * 1.6, 0, 1.2); }
      });
    },
    follow(p) {
      const h = (p.follow?.hem ?? 0) / 6, l = (p.follow?.lift ?? 0) / 6;
      for (const m of parts) { m.morphTargetInfluences[4] = clamp(-h); m.morphTargetInfluences[5] = clamp(h); m.morphTargetInfluences[6] = clamp(l, -0.4, 1); }
    },
  };
}
