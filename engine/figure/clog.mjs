// A foam clog: a thick lobed sole, a round toe box with real holes in it, a
// rolled collar, and a strap that swings on two buttons.
import { TAU, PI, sin, cos, abs, sqrt, coat, sweep, oval, joint, mix, ramp, clamp, bell, signPow, vec, sideName } from '../motion/shape.mjs';

// [round the shoe, up the shoe, half width, half height, square 0–1]
const holes = [[-0.52, 0.17, 4.9, 5.4, 1], [0, 0.16, 5.2, 5.6, 1], [0.52, 0.17, 4.9, 5.4, 1], [-1.18, 0.2, 4.6, 5.4, 1], [1.18, 0.2, 4.6, 5.4, 1],
  [-0.74, 0.37, 3.2, 2.4, 0], [-0.36, 0.35, 3.6, 2.6, 0], [0, 0.34, 3.8, 2.7, 0], [0.36, 0.35, 3.6, 2.6, 0], [0.74, 0.37, 3.2, 2.4, 0],
  [-0.9, 0.5, 3, 2, 0], [-0.45, 0.53, 3.2, 2, 0], [0.02, 0.53, 3.4, 2, 0], [0.45, 0.53, 3.2, 2, 0], [0.9, 0.5, 3, 2, 0]];

export function makeClog(g, s, { upper, sole, metal, turn = 0.17 }) {
  const n = sideName(s), co = cos(-s * turn), si = sin(-s * turn), one = [1, 1, 1];
  // Everything is drawn pointing straight ahead and then set on the foot.
  const set = ([x, y, z]) => [x * co + z * si + s * 4, y, z * co - x * si];
  const outline = (a, d = 0) => { const c = cos(a), z = 16 + ((c > 0 ? 76 : 76) + d) * signPow(c, 0.74); return [(50 - 6 * ramp(z, 20, -50) + d) * signPow(sin(a), 0.78), z]; };
  const top = (z) => 21 + 18 * clamp((94 - z) / 140) ** 0.85;
  // Lobes are spaced by length along the edge, so the toe and the sides match.
  const steps = 720, run = [0];
  for (let i = 1; i <= steps; i++) { const [x0, z0] = outline((TAU * (i - 1)) / steps - PI), [x1, z1] = outline((TAU * i) / steps - PI); run.push(run[i - 1] + Math.hypot(x1 - x0, z1 - z0)); }
  const lobes = Math.round(run[steps] / 27), groove = (a) => { const q = clamp((a + PI) / TAU) * steps, i = Math.min(steps - 1, Math.floor(q)), l = (mix(run[i], run[i + 1], q - i) / run[steps]) * lobes; return (1 - 2 * abs(l - Math.round(l))) ** 5; };
  coat(g, 'Sole_' + n, sole, 300, 34, (u, v) => {
    const a = TAU * (u - 0.5), t = Math.min(1, v * 1.22), over = Math.max(0, v * 1.22 - 1) / 0.22, [, z0] = outline(a);
    const rim = bell(t - 0.77, 0.035), cut = Math.max(groove(a) * ramp(t, 0.8, 0.7), 0.6 * rim), round = -11 * (1 - sqrt(1 - (1 - clamp(t / 0.5)) ** 2)) - 6 * ramp(t, 0.35, 0.95) - 3 * (1 - sqrt(1 - clamp((t - 0.86) / 0.14) ** 2));
    const [x, z] = outline(a, 6 + round - 3.2 * cut - 11 * over), k = 1 - 0.16 * cut;
    return [...set([x, 0.2 + top(z0) * t, z]), [k, k, k], u * 8, v];
  }, { wrap: true });
  coat(g, 'Tread_' + n, sole, 80, 5, (u, v) => { const [x, z] = outline(TAU * (u - 0.5), -7); return [...set([x * v, 0.25, 16 + (z - 16) * v]), one, u, v]; }, { wrap: true });

  // Up from the sole, over the toes and back to the opening.
  const shell = (a, t) => {
    const c = cos(a), q = sin(a), [x0, z0] = outline(a, -6), y0 = top(z0) - 3, f = c > 0;
    const xr = f ? 36.5 * signPow(q, 0.8) : 36 * q, zr = -8 + (f ? 40 : 46) * c, yr = f ? 49 + 28 * c ** 0.72 : 49 + 13 * (-c) ** 1.6;
    const x1 = x0 * (f ? 1.05 : 1.03), z1 = 16 + (z0 - 16) * (f ? 1.04 : 1.02), y1 = mix(y0, yr, f ? 0.74 - 0.16 * ramp(c, 0.2, 1) : 0.73), i = 1 - t;
    return vec(i * i * x0 + 2 * i * t * x1 + t * t * xr, i * i * y0 + 2 * i * t * y1 + t * t * yr, i * i * z0 + 2 * i * t * z1 + t * t * zr);
  };
  const facing = (a, t) => { const e = 0.004, r = clamp(t, e, 1 - e), da = shell(a + e, r).sub(shell(a - e, r)), dt = shell(a, r + e).sub(shell(a, r - e)); return { across: da.clone().normalize(), up: dt.clone().normalize(), out: vec().crossVectors(da, dt).normalize() }; };
  const cuts = holes.map(([a, t, w, h, square]) => ({ at: shell(a, t), ...facing(a, t), w, h, square }));
  const punched = (p) => cuts.reduce((m, { at, across, up, w, h, square }) => {
    const d = p.clone().sub(at), x = abs(d.dot(across)) / w, y = d.dot(up) / h;
    if (d.lengthSq() > 144) return m;
    // The big ones are arches: square at the foot, round on top.
    const r = square && y < 0 ? Math.max(x, -y) : Math.hypot(x, y);
    return Math.max(m, ramp(r, 1.14, 0.8));
  }, 0);
  const collar = 0.8;
  coat(g, 'Clog_' + n, upper, 220, 74, (u, v) => {
    const w = TAU * (u - 0.5), a = w - 0.42 * sin(w), t = Math.min(1, v * 1.12), over = Math.max(0, v * 1.12 - 1) / 0.12, p = shell(a, t), { out } = facing(a, t);
    const hole = t < 0.7 ? punched(p) : 0, band = 3.4 * ramp(t, collar - 0.01, collar + 0.03) - 1.4 * bell(t - collar + 0.02, 0.014), k = mix(1, 0.27, hole) * (1 - 0.34 * bell(t - collar + 0.016, 0.016));
    p.addScaledVector(out, band * (1 - over ** 2) - 3.6 * hole - 5 * over);
    p.y -= 7 * over ** 1.5;
    return [...set(p.toArray()), [k, k, k], a, t];
  }, { wrap: true });

  const button = [45.5, 53, -10];
  const strap = Array.from({ length: 17 }, (_, i) => { const a = mix(-PI / 2, PI / 2, i / 16), back = cos(a); return [...set([(button[0] + 0.5) * sin(a) * (1 + 0.03 * back), button[1] + 24 * back ** 0.9, button[2] - 53 * back ** 0.86]), 8.6, 3.4]; });
  const middle = set([0, 0, -20]);
  sweep(g, 'Clog_Strap_' + n, sole, strap, { axis: (p) => vec(p.x - middle[0], 0, p.z - middle[2]), ns: 60, nc: 16 });
  for (const q of [-1, 1]) {
    const b = joint(g, `Clog_Button_${n}_${q > 0 ? 'L' : 'R'}`, ...set([q * button[0], button[1], button[2]]));
    b.rotation.y = -s * turn;
    oval(b, `Clog_Hinge_${n}_${q}`, sole, [0, 0, 0], [6, 15, 15], 30, 20);
    oval(b, `Clog_Disc_${n}_${q}`, metal, [q * 3.6, 0, 0], [3.6, 8.6, 8.6], 26, 16);
  }
  /** A place on the toe box for a charm: where it is and which way it faces. */
  return (a, t, lift = 0) => { const p = shell(a, t), { out } = facing(a, t); p.addScaledVector(out, lift); return { at: set(p.toArray()), out: vec(...set(out.toArray())).sub(vec(s * 4, 0, 0)) }; };
}
