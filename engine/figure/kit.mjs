// What a character pack may build with. Shapes are plain functions of
// numbers; the kit owns naming, materials and where a part is attached.
import * as T from 'three';
import {
  PI, TAU, sin, cos, abs, sqrt, bell, mix, clamp, ramp, profile, vec, coat, oval, box, torus, tube, sweep, lathe, cylinder, joint, signPow, seed, mesh,
} from '../motion/shape.mjs';
import { clothMaterial, plain, linear, blend } from './pigment.mjs';
import { morphs } from './surface.mjs';

const curve = (points, closed = false) => new T.CatmullRomCurve3(points.map((p) => vec(...p)), closed, 'centripetal');

// A gathered strip along a path: lace, apron edges, hems, headbands.
export function frill(parent, name, m, points, { width = 16, out = [0, -1, 0], waves = 14, depth = 4, closed = false, rise = 0, steps = waves * 8 } = {}) {
  const line = curve(points, closed), aim = typeof out === 'function' ? out : () => vec(...out);
  return coat(parent, name, m, steps, 6, (u, v) => {
    const p = line.getPoint(Math.min(u, closed ? 1 : 0.9999)), t = line.getTangent(Math.min(u, 0.9999));
    const o = aim(p, u).clone().normalize(), n = vec().crossVectors(t, o).normalize();
    const w = sin(u * waves * TAU), end = closed ? 1 : sqrt(clamp(6 * u) * clamp(6 * (1 - u))) ** 0.6;
    const reach = v * width * (0.94 + 0.06 * abs(w)) * (0.35 + 0.65 * end);
    p.addScaledVector(o, reach).addScaledVector(n, depth * w * v ** 0.8 + rise * v);
    const k = 0.86 + 0.14 * (0.5 + 0.5 * w) - 0.12 * (1 - v);
    return [p.x, p.y, p.z, [k, k, k], u * waves, v];
  }, { wrap: closed });
}

// A bow: two pillowed loops, a knot and optional tails. Faces +Z.
export function bow(parent, name, m, { size = 30, tails = 0, droop = 0.2, knot = m } = {}) {
  const g = joint(parent, name);
  for (const s of [-1, 1]) {
    coat(g, name + (s < 0 ? '_LoopR' : '_LoopL'), m, 36, 20, (u, v) => {
      const a = TAU * u, r = v, w = size * r;
      const h = size * (0.13 + 0.46 * sin(PI * clamp(r * 0.62 + 0.02)) ** 1.1) * (1 - 0.1 * r);
      const fold = 1 + 0.12 * cos(a * 3) * ramp(r, 1, 0.1);
      const cap = sqrt(clamp((1 - r) / 0.16));
      const x = s * w * (1 + 0.05 * cos(a * 2)), y = h * sin(a) * cap * fold - droop * w * r;
      const z = size * 0.24 * cos(a) * cap * (0.4 + sin(PI * clamp(r))) * fold;
      const k = 0.82 + 0.18 * ramp(r, 0, 0.4) - 0.07 * (cos(a * 3) + 1) * ramp(r, 0.8, 0);
      return [x, y, z, [k, k, k], u * 2, v];
    }, { wrap: true, flip: s > 0 });
    if (tails) sweep(g, name + (s < 0 ? '_TailR' : '_TailL'), m, [
      [0, 0, -1, size * 0.06, 1], [s * size * 0.22, -tails * 0.35, 1, size * 0.17, 1.6], [s * size * 0.36, -tails * 0.7, 0, size * 0.22, 1.5], [s * size * 0.5, -tails, 2, size * 0.26, 1],
    ], { axis: [0, 0, 1], nc: 12, ns: 22 });
  }
  oval(g, name + '_Knot', knot, [0, 0, size * 0.08], [size * 0.16, size * 0.19, size * 0.17], 24, 16);
  return g;
}

// A flat, tapering blade that follows a spine: fins, leaves, feathers, ears.
// `edge(v)` gives the half width, `cup` bends it, `under` colours the back.
export function blade(parent, name, m, { spine, width, thick = 5, cup = 0, normal = [0, 0, 1], color, under, rim, scallop = 0, nu = 40, nv = 36 }) {
  const line = curve(spine), span = Array.isArray(width) ? profile(width.map((w, i) => [i / (width.length - 1), w])) : width;
  const up = vec(...normal), a0 = linear(color ?? '#ffffff'), b0 = linear(under ?? color ?? '#ffffff'), r0 = rim && linear(rim);
  const item = coat(parent, name, m, nu, nv, (u, v) => {
    const p = line.getPoint(Math.min(v, 0.9999)), t = line.getTangent(Math.min(v, 0.9999));
    const n = up.clone().addScaledVector(t, -up.dot(t)).normalize(), side = vec().crossVectors(t, n);
    const a = u * TAU, x = cos(a), w = span(v) * (1 + scallop * abs(sin(v * 9 * PI)) * ramp(abs(x), 0.7, 1));
    const front = sin(a) >= 0;
    const lift = signPow(sin(a), 0.8) * thick * sqrt(clamp(1 - x * x + 0.02)) * (0.35 + 0.65 * sin(PI * clamp(v * 0.94 + 0.03)));
    p.addScaledVector(side, x * w).addScaledVector(n, lift - cup * x * x * w);
    let c = blend(b0, a0, front ? 1 : 0);
    if (r0) c = blend(c, r0, ramp(abs(x), 0.62, 0.86) + ramp(v, 0.86, 0.97));
    const k = 0.9 + 0.1 * ramp(v, 0, 0.3);
    return [p.x, p.y, p.z, c.map((q) => q * k), u, v];
  }, { wrap: true, flip: true }); // the outline runs clockwise seen from the tip
  return item;
}

// A line of sewing: short threads that dip into the cloth at both ends.
// `points` run just above the surface; the thread is as thick as `r`.
export function stitches(parent, name, m, points, { length = 5.5, gap = 3, r = 0.7, closed = false } = {}) {
  const line = curve(points, closed), total = line.getLength(), count = Math.max(1, Math.floor(total / (length + gap))), rings = 5, sides = 6;
  const p = new Float32Array(3 * count * (rings + 1) * sides), index = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const from = (i + 0.5) / count - length / total / 2;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, q = clamp(from + (t * length) / total, 0, 0.99999), c = line.getPointAt(q), d = line.getTangentAt(q), side = vec(d.y, -d.x, 0.001).normalize(), up = vec().crossVectors(d, side), w = r * sin(PI * mix(0.12, 0.88, t)) ** 0.6;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * TAU, v = c.clone().addScaledVector(side, cos(a) * w).addScaledVector(up, sin(a) * w);
        if (j < rings) { const b = at + k, e = at + ((k + 1) % sides); index.push(b, e, b + sides, e, e + sides, b + sides); }
        p.set([v.x, v.y, v.z], 3 * (at + k));
      }
      at += sides;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(p.length).fill(1), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return mesh(parent, name, g, m);
}

export function makeKit(anchors, extra = {}) {
  const used = new Map();
  const cloth = (color, o = {}) => {
    const key = 'c' + color + JSON.stringify(o);
    if (!used.has(key)) used.set(key, clothMaterial('Cloth_' + used.size, color, { side: T.DoubleSide, ...o }));
    return used.get(key);
  };
  const solid = (color, rough = 0.5, metal = 0) => {
    const key = 's' + color + rough + metal;
    if (!used.has(key)) used.set(key, plain('Solid_' + used.size, color, rough, metal));
    return used.get(key);
  };
  return {
    T, PI, TAU, sin, cos, abs, sqrt, bell, mix, clamp, ramp, profile, vec, signPow, seed, linear, blend,
    coat, oval, box, torus, tube, sweep, lathe, cylinder, joint, morphs, frill, bow, blade, cloth, solid,
    /** A line of sewing in one colour, see `stitches`. */
    stitch: (parent, name, points, { color = '#ffffff', ...o } = {}) => stitches(parent, name, solid(color, 0.8), points, o),

    /** Attachment points. Head parts measure from the chin (y=0) up; chest,
     *  hips and hands use the standing figure's own coordinates. */
    on: (name) => {
      if (!anchors[name]) throw Error(`No anchor "${name}". Use one of: ${Object.keys(anchors).join(', ')}`);
      return anchors[name];
    },
    ...extra,
  };
}
