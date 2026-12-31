// Shapes that melt into each other. Describe a body as a distance (negative
// inside), join the pieces with `melt`, and get one closed skin back: no
// balls resting against a chest, no seam to open when a limb moves.
import * as T from 'three';
import { mesh, clamp, mix, vec } from '../motion/shape.mjs';

/** Join two distances. `k` is how far the hollow between them is filled. */
export const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6; };
/** A limb from `a` to `b`, each [x, y, z, radius]. */
export function limb(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => {
    const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l);
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - mix(a[3], b[3], t);
  };
}
/** A trunk from rows of [height, half width, front, back]. */
export function trunk(rows, p = 2.2) {
  const seen = new Map(), at = (y) => { const key = Math.round(y * 8); if (!seen.has(key)) seen.set(key, [rows(y), rows(y, 2), rows(y, 3)]); return seen.get(key); };
  return (x, y, z) => { const [w, f, b] = at(y), d = z > 0 ? f : b, q = (Math.abs(x / w) ** p + Math.abs(z / d) ** p) ** (1 / p); return (q - 1) * Math.min(w, d); };
}

/** Turn a distance into a mesh. `box` is [[x, y, z], [x, y, z]]; the skin is
    left open where it leaves the box. */
export function moulded(parent, name, m, field, box, { cell = 4, tint } = {}) {
  const [lo, hi] = box, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), value = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) value[at(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const slope = (x, y, z, e = 0.35) => { const g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
  const id = new Int32Array(value.length).fill(-1), points = [], normals = [], corners = Array.from({ length: 8 }, (_, c) => [c & 1, (c >> 1) & 1, c >> 2]), quads = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = corners.map(([a, b, c]) => value[at(i + a, j + b, k + c)]), sum = [0, 0, 0];
    let cuts = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit) && v[a] < 0 !== v[a | bit] < 0) { const t = v[a] / (v[a] - v[a | bit]); cuts++; corners[a].forEach((q, d) => (sum[d] += q + (bit === 1 << d ? t : 0))); }
    if (!cuts) continue;
    let p = [i, j, k].map((q, d) => lo[d] + (q + sum[d] / cuts) * cell);
    // Settle the point on the real surface instead of the grid's guess.
    for (let r = 0; r < 3; r++) { const [gx, gy, gz, l] = slope(...p), d = clamp(field(...p) / Math.max(0.4, l), -cell, cell); p = [p[0] - gx * d, p[1] - gy * d, p[2] - gz * d]; }
    id[at(i, j, k)] = points.length;
    points.push(p); normals.push(slope(...p));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const v = value[at(i, j, k)] < 0;
    [[at(i + 1, j, k), [0, -1, -1], [0, 0, -1], [0, 0, 0], [0, -1, 0]], [at(i, j + 1, k), [-1, 0, -1], [-1, 0, 0], [0, 0, 0], [0, 0, -1]], [at(i, j, k + 1), [-1, -1, 0], [0, -1, 0], [0, 0, 0], [-1, 0, 0]]].forEach(([next, ...around]) => {
      if (value[next] < 0 === v) return;
      const q = around.map(([a, b, c]) => id[at(i + a, j + b, k + c)]);
      if (q.every((e) => e >= 0)) quads.push(v ? q : q.reverse());
    });
  }
  // Weaves and pores are printed from three sides. Where two prints meet the
  // points are doubled; the light still runs across without a line.
  const xyz = [], nor = [], uv = [], rgb = [], index = [], made = new Map();
  for (const q of quads) {
    const s = [0, 1, 2].map((d) => Math.abs(q.reduce((a, e) => a + normals[e][d], 0))), side = s[1] > 1.6 * Math.max(s[0], s[2]) ? 1 : s[0] > s[2] ? 0 : 2;
    const v = q.map((e) => {
      const key = 3 * e + side;
      if (!made.has(key)) {
        const p = points[e], u = normals[e], c = tint?.(...p, u) ?? [1, 1, 1];
        made.set(key, xyz.length / 3);
        xyz.push(...p); nor.push(u[0], u[1], u[2]); rgb.push(...c);
        uv.push((side === 0 ? -p[2] * Math.sign(u[0]) : p[0]) / 100, (side === 1 ? -p[2] : p[1]) / 100);
      }
      return made.get(key);
    });
    index.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  const g = new T.BufferGeometry();
  for (const [key, data, size] of [['position', xyz, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', rgb, 3]]) g.setAttribute(key, new T.Float32BufferAttribute(data, size));
  g.setIndex(index);
  return mesh(parent, name, g, m);
}

/** Hang a finished part on several bones. `weigh(x, y, z)` gives one number
    per bone, in the pose the figure stands in now. */
export function hang(o, bones, weigh) {
  o.updateWorldMatrix(true, false);
  const p = o.geometry.attributes.position, ids = new Uint16Array(4 * p.count), weights = new Float32Array(4 * p.count), v = vec();
  for (let i = 0; i < p.count; i++) {
    const w = weigh(p.getX(i), p.getY(i), p.getZ(i), v).map((q, b) => [q, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = w.reduce((a, [q]) => a + q, 0) || 1;
    w.forEach(([q, b], j) => { ids[4 * i + j] = b; weights[4 * i + j] = q / sum; });
  }
  o.geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
  o.geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  const out = new T.SkinnedMesh(o.geometry, o.material);
  Object.assign(out, { name: o.name, frustumCulled: false });
  o.parent.add(out); out.position.copy(o.position); out.quaternion.copy(o.quaternion);
  o.removeFromParent();
  out.updateWorldMatrix(true, false);
  for (const b of bones) b.updateWorldMatrix(true, false);
  out.bind(new T.Skeleton(bones), out.matrixWorld);
  return out;
}
