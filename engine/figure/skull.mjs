// The head's cross sections, chin to crown. A pack bends these with a few
// ratios instead of redrawing them, so eyes, hair and hats always agree on
// where the surface is.
import { profile, vec, bell, ramp, abs, sin, cos, mix, clamp } from '../motion/shape.mjs';

const sections = [
  [0, 0.08, 89, 88, 88.5], [1, 17, 103, 64, 80], [4, 35, 114, 36, 71], [10, 54, 124, 3, 52],
  [19, 76, 132, -25, 34], [31, 94, 138, -47, 24], [43, 105, 142, -68, 17], [60, 114, 144.6, -87, 10],
  [80, 119.6, 144, -104, 6], [101, 122, 141, -117, 4], [126, 125, 140.4, -123, 3], [157, 128, 141.4, -126, 3],
  [185, 128.4, 141, -125, 3], [215, 124, 132, -121, 4], [245, 114, 118, -112, 4], [269, 99, 102, -99, 4],
  [288, 80, 81, -83, 3], [302, 56, 59, -54, 4], [310, 34, 36, -32, 3], [314, 15, 16, -13, 3], [315.2, 0.06, 3.1, 2.9, 3],
];

export function makeSkull({ width = 1, cheeks = 0, chin = 0, jaw = 0, short = 0, flat = 0, nose = 1, noseSize = 1, noseY = 0 } = {}) {
  // `short` lifts the tip of the chin; from the eyes up nothing moves.
  const lifted = (y) => (y < 90 ? short + y * (1 - short / 90) : y);
  const at = profile(
    sections.map(([y, w, f, b, z]) => [
      lifted(y),
      w * width * (1 + 0.1 * cheeks * bell(y - 62, 34) - 0.3 * chin * ramp(y, 84, 6) - 0.17 * jaw * ramp(y, 128, 56)),
      f - flat * 6 * bell(y - 110, 60),
      b,
      z,
    ])
  );
  // One row of the face. Cheeks, sockets, muzzle and a button nose are all
  // relief on the same sheet, so a morph can never open a seam.
  function row(y) {
    const r = at(y, 1),
      f = at(y, 2),
      z = at(y, 4),
      p = 2.16 + 0.39 * bell(y - 104, 91),
      root = 1 / p;
    const cheekY = bell(y - 72, 25), socketY = bell(y - 111, 29), ridgeY = bell(y - 146, 12);
    const muzzleY = bell(y - 47, 14), bridgeY = bell(y - 92 - noseY, 17), tipY = (y - 82 - noseY) / (10 * noseSize);
    const chinY = bell(y - 20, 12);
    return (x) => {
      const u = abs(x);
      const sheet = z + (f - z) * Math.max(0, 1 - Math.pow(Math.min(1, u / r), p)) ** root;
      const d = Math.hypot(x / (11 * noseSize), tipY);
      const relief =
        (3.6 + 2 * cheeks) * bell(u - 68, 31) * cheekY - 3.6 * bell(u - 60, 40) * socketY +
        2.2 * bell(u - 61, 42) * ridgeY + 1.6 * bell(x, 30) * muzzleY + 1.2 * bell(x, 30) * chinY +
        nose * (2.4 * bell(x, 9.5) * bridgeY + 9 * Math.exp(-0.62 * d * d - 0.42 * d ** 4));
      return sheet + relief * ramp(u / r, 1, 0.79);
    };
  }
  const front = (x, y) => row(y)(x);
  return { at, row, front, width, base: short, rear: (y, a) => vec(at(y, 1) * sin(a), y, mix(at(y, 4), at(y, 3), cos(a))) };
}

// Where hair rests: a rounder shell just outside the skull that carries on
// down past the jaw to the shoulder blades, for hair of any length.
// Azimuth is in degrees: 0 faces the viewer, +90 is the figure's left ear.
export function hairShell({ width = 1, volume = 1, top = 338 } = {}) {
  return (az, y, out = 0) => {
    const a = (az * Math.PI) / 180, c = cos(a);
    const dome = y > 178 ? Math.sqrt(Math.max(0, 1 - ((y - 178) / (top - 178)) ** 2)) : 1;
    const lower = ramp(y, 178, 40);
    const rx = (143 * width - 9 * lower) * dome,
      rz = (c > 0 ? 150 - 6 * lower : 147 - 14 * lower) * dome;
    const lift = out * volume;
    return vec(sin(a) * (rx + lift), y + (y > 178 ? lift * (1 - dome) : 0), c * (rz + lift) - 5);
  };
}
export const degrees = (a) => (clamp(a, -360, 360) * Math.PI) / 180;
