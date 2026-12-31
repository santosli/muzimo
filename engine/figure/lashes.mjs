// Sculpted lashes. One soft band follows the lid, runs round the outer
// corner and thins out under it; a few long points leave the band, dip a
// little and curl up again. The points are written the way they are measured
// on a picture: [outwards, upwards] from the middle of the eye to each tip.
import * as T from 'three';
import { finish, sin, cos, TAU, PI, hypot, mix, clamp, ramp, profile } from '../motion/shape.mjs';
import { morphStrip } from './surface.mjs';

const keys = ['blink', 'lowerLid'];
// How thick the band is on its way: along the upper lid from 0 at the nose to
// 1 at the outer corner, then on under the eye.
const swell = profile([[0, 0.01], [0.1, 0.02], [0.17, 0.12], [0.24, 0.46], [0.33, 0.78], [0.5, 1], [0.8, 1.02], [1, 0.98], [1.06, 0.62], [1.13, 0.2], [1.18, 0.02]]);

export function sweptLashes({ group, name, s, eyes: E, eyePoint, lidDepth, front }) {
  const L = E.lash, thick = 8.4 * L.weight, inner = L.inner ?? L.color;
  // Both colours are painted on one material, and paint can only darken.
  const a = new T.Color(L.color), b = new T.Color(inner), top = new T.Color(Math.max(a.r, b.r, 1e-3), Math.max(a.g, b.g, 1e-3), Math.max(a.b, b.b, 1e-3));
  const share = (c) => [c.r / top.r, c.g / top.g, c.b / top.b], dark = share(a), warm = share(b), ink = finish('Lashes', top, 0.5, 0.42);
  const lid = (q, key) => { const [x, y] = eyePoint(clamp(q <= 1 ? q : 2 - q), q <= 1 ? 1 : 0, s, key === 'blink' ? 0 : 1, key === 'lowerLid'); return [s * x, y]; };
  // Outwards from the eye. A shut lid is almost a line, so there it is up.
  const away = (q, key) => {
    if (key === 'blink') return [0, 1];
    const [x0, y0] = lid(Math.max(0, q - 0.03), key), [x1, y1] = lid(q + 0.03, key), l = hypot(x1 - x0, y1 - y0) || 1;
    return [-(y1 - y0) / l, (x1 - x0) / l];
  };
  const place = (x, y, z) => [s * x, y, z];
  const skin = (x, y, key) => { const z = front(s * x, y); return z + (key === 'blink' ? lidDepth(s * x, y, z, s) : 0); };

  const band = morphStrip(group, 'Lashes_' + name, ink, 84, 14, keys, (u, v, key) => {
    const q = 1.18 * u, shut = key === 'blink', w = thick * swell(q) * (shut ? 0.55 : 1), [x, y] = lid(q, key), [nx, ny] = away(q, key);
    const c = 0.5 - 0.5 * cos(TAU * v), up = -0.9 + (shut ? -0.3 * w : 0) + w * c, X = x + nx * up, Y = y + ny * up;
    const round = sin(TAU * v) * (0.7 + 1.7 * swell(q)), brown = ramp(q, 0.6, 0.96) * ramp(c, 0.95, 0.25);
    // A few shallow furrows, as if several lashes lay side by side.
    const comb = 1 - 0.16 * (0.5 + 0.5 * sin(q * 41 + c * 3)) * ramp(c, 0.2, 0.7);
    return [...place(X, Y, skin(X, Y, key) + 1.7 + 1.5 * sin(PI * clamp(q)) + round), dark.map((d, i) => mix(d, warm[i], brown) * comb)];
  }, s < 0);

  // The middle line of the band.
  const core = (q, key) => { const [x, y] = lid(q, key), [nx, ny] = away(q, key), w = thick * swell(q) * (key === 'blink' ? 0.55 : 1), k = key === 'blink' ? -0.2 * w : 0.42 * w; return [x + nx * k, y + ny * k]; };
  const points = (L.tips ?? []).map(([dx, dy], i) => {
    const tip = [E.x + dx, E.y + dy];
    // It leaves the band where the band comes nearest, and starts well inside
    // it, running along: no root is ever seen.
    let near = 0, best = Infinity;
    for (let q = 0.4; q <= 1.08; q += 0.01) { const [x, y] = core(q), d = hypot(tip[0] - x, tip[1] - y); if (d < best) best = d, near = q; }
    const root = near - 0.15, base = 4.7 * L.weight ** 0.5 * L.point, home = core(near);
    return morphStrip(group, `Lash_Point_${i}_` + name, ink, 30, 12, keys, (u, v, key) => {
      const shut = key === 'blink', q = shut ? Math.min(root, 0.9) - 0.02 * i : root, from = core(q, key), leave = shut ? core(Math.min(near, 0.99), key) : core(near, key);
      const to = shut ? [leave[0] + 0.7 * (tip[0] - home[0]) + 3, leave[1] - 5 - 0.2 * best] : [tip[0] + leave[0] - home[0], tip[1] + (leave[1] - home[1]) * 1.1];
      const d = [to[0] - leave[0], to[1] - leave[1]], turn = Math.atan2(d[1], d[0]) + (shut ? 0.35 : 0.62), hook = 0.42 * hypot(...d), p2 = [to[0] - cos(turn) * hook, to[1] - sin(turn) * hook];
      const at = (t) => [0, 1].map((k) => (1 - t) ** 3 * from[k] + 3 * t * (1 - t) ** 2 * leave[k] + 3 * t * t * (1 - t) * p2[k] + t ** 3 * to[k]);
      const p = at(u), e = at(Math.min(1, u + 0.02)), o = at(Math.max(0, u - 0.02)), tl = hypot(e[0] - o[0], e[1] - o[1]) || 1, side = [-(e[1] - o[1]) / tl, (e[0] - o[0]) / tl];
      const full = mix(0.5, 1, ramp(u, 0, 0.42)) * ramp(u, -0.01, 0.03) * clamp((1 - u) / 0.62) ** 0.86, w = (shut ? 0.55 : 1) * base * full, X = p[0] + side[0] * w * cos(TAU * v), Y = p[1] + side[1] * w * cos(TAU * v);
      // Past the cheekbone the face falls away; a lash carries on, a little forwards.
      const reach = ramp(u, 0.25, 1) * hypot(p[0] - leave[0], p[1] - leave[1]), z0 = skin(from[0], from[1], key) + 2.2;
      const z = Math.max(skin(X, Y, key) + 1.8, z0 + 0.4 * reach) + sin(TAU * v) * 2 * full;
      return [...place(X, Y, z), dark];
    }, s > 0);
  });
  return [band, ...points];
}
