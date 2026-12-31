// Eyebrows made of short hairs. Each hair is laid on the painted brow shape
// once for every expression, so a frown combs them as well as moving them.
import * as T from 'three';
import { vec, mesh, finish, tex, seed, sin, PI, TAU, mix, ramp, clamp } from '../motion/shape.mjs';

// Hairs stand up near the nose and lie almost flat at the tail.
const rake = (u) => 2.41 * (1 - Math.exp(-6.1 * u)) + 0.34 * u - 0.77 * u * u;

let print;
function brushed() {
  if (print) return print;
  const rand = seed(8352), field = Array.from({ length: 440 }, () => rand() - 0.5);
  const at = (x) => mix(field[Math.floor(x) % 440], field[(Math.floor(x) + 1) % 440], ramp(x % 1, 0, 1));
  return (print = tex(512, 128, (u, v) => {
    const h = sin(v * TAU - PI), f = 5 + h - rake(u) + 0.041 * sin(4 * h + 3 * u), y = 212 + 52 * at(f * 37.1) + 30 * at(f * 11.3);
    return [y, y, y];
  }, { repeat: false }));
}

// `locate(u, v, key)` is the brow's own surface: u from the nose outwards,
// v around it. `flesh` shows a little between the hairs.
export function combBrow(brow, name, s, { colour, flesh, weight = 1, length = 1, airy = 0, locate }) {
  const rand = seed(18771 + s * 41), keys = ['rest', ...brow.geometry.morphAttributes.position.map((a) => a.name)], steps = 7, count = Math.round(330 * clamp(0.55 + 0.45 * weight, 0.6, 1.6) * length * (1 - 0.62 * airy));
  brow.material.map = brushed();
  brow.material.color.set(colour).lerp(new T.Color(flesh), 0.16 + 0.74 * airy);
  const ink = finish('Brow_Hairs', new T.Color(colour), 0.7, 0.25, { side: T.DoubleSide });
  const n = 2 * (steps + 1) * count, p = new Float32Array(3 * n), normal = new Float32Array(3 * n), rgb = new Float32Array(3 * n), index = new Uint16Array(6 * steps * count), moved = keys.slice(1).map(() => new Float32Array(3 * n));
  let at = 0, cell = 0;
  for (let j = 0; j < count; j++) {
    const u0 = 0.002 + (0.965 * (j + rand())) / count, level = 0.09 + 0.91 * ramp(u0, 0, 0.43), tail = ramp(u0, 0.67, 0.97), rim = j % 4 === 1;
    const low = rim ? (rand() < 0.57 ? 1 : -1) * (0.56 + 0.39 * rand()) : -0.99 + 1.8 * rand(), u1 = Math.min(1.028, u0 + (0.081 + 0.086 * rand()) * (0.84 + 0.46 * level));
    const high = rim ? Math.sign(low) * (0.985 + 0.18 * rand()) : clamp(low + rake(u1) - rake(u0) + 0.23 * (rand() - 0.44), -1.05, 1.045);
    const curl = rand() * 0.14 + 0.04 - 0.093 * tail, speed = 0.73 + 0.24 * rand(), rise = 0.35 + 0.5 * rand(), shade = 0.66 + 0.34 * rand() ** 0.7, wide = (1 + 1.5 * airy) * (0.1 + 0.13 * rand()) * (1 - 0.35 * tail) * mix(0.8, 1.1, clamp(weight));
    const line = (key, t) => {
      const u = mix(u0, u1, t * (speed + (1 - speed) * t)), h = mix(low, high, t) + sin(PI * t) * curl, inside = clamp(h, -0.94, 0.94), [x, y, z] = locate(clamp(u), 0.5 + Math.asin(inside) / TAU, key);
      return vec(x + s * 72 * length * Math.max(0, u - 1), y + (h - inside) * 7.5 * weight * (0.33 + 0.67 * (1 - ramp(u, 0.78, 1))), z + rise * sin(PI * t) + 0.25 - 0.35 * ramp(t, 0.21, 0));
    };
    const paths = keys.map((key) => Array.from({ length: steps + 1 }, (_, i) => line(key, i / steps)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, across = paths.map((path) => { const d = path[Math.min(steps, i + 1)].clone().sub(path[Math.max(i - 1, 0)]); return vec(-d.y * s, d.x * s, 0).normalize(); });
      const c = paths[0][i], out = vec(c.x / 164, (c.y - 121) * 0.002, 1).normalize(), k = shade * (0.8 + 0.2 * ramp(t, 0, 0.41)), w = wide * (0.1 + 0.9 * (1 - t * t) ** 0.76) * (0.64 + 0.36 * ramp(t, 0, 0.25));
      for (const side of [-1, 1]) {
        const q = c.clone().addScaledVector(across[0], side * w), m = out.clone().addScaledVector(across[0], side * 0.21).normalize();
        p.set([q.x, q.y, q.z], 3 * at); normal.set([m.x, m.y, m.z], 3 * at); rgb.set([k, k, k], 3 * at);
        for (let e = 1; e < keys.length; e++) { const r = paths[e][i].clone().addScaledVector(across[e], side * w).sub(q); moved[e - 1].set([r.x, r.y, r.z], 3 * at); }
        at++;
      }
      if (i) index.set(s > 0 ? [at - 4, at - 2, at - 3, at - 3, at - 2, at - 1] : [at - 4, at - 3, at - 2, at - 3, at - 1, at - 2], cell), cell += 6;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3)); g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = moved.map((d, i) => Object.assign(new T.BufferAttribute(d, 3), { name: keys[i + 1] }));
  const hairs = mesh(brow, name, g, ink);
  // One list of weights for both, so they can never part.
  hairs.morphTargetInfluences = brow.morphTargetInfluences;
  return hairs;
}
