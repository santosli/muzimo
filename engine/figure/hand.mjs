import * as T from 'three';
import { bakeHands, handShapes } from './hand-forms.mjs';
import { morphs } from './surface.mjs';
import { mix, clamp, bell, sqrt, ramp, min, max, sideName, profile } from '../motion/shape.mjs';

// The whole hand, including the curved fingers, is one closed surface. Its
// handedness comes from the local X axis. +Z points toward the thumb; +X
// points out of the back of the performer's left hand in the bind pose.
function softUnion(a, b, r) {
  const h = max(0, r - Math.abs(a - b)) / r;
  return min(a, b) - h * h * r * 0.25;
}
function pad(x, y, z, a, b, c) {
  return (sqrt((x * x) / (a * a) + (y * y) / (b * b) + (z * z) / (c * c)) - 1) * a;
}
// Sweep one tapered volume per finger. A soft union at *each* phalanx
// adds material at the joint, making a row of little beads. Interpolate
// the centreline and thickness independently, then use a plain envelope.
// Only the webbing between digits and the transition to the palm blend.
function chain(path) {
  const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, y, z)));
  const radius = profile(path.map((p, i) => [i, p[3]]));
  const steps = 5;
  const samples = curve
    .getPoints((path.length - 1) * steps)
    .map(({ x, y, z }, i) => [x, y, z, radius(i / steps)]);
  const sections = samples.slice(1).map(([x, y, z, r], i) => {
    const [a, b, c, w] = samples[i],
      u = x - a,
      v = y - b,
      h = z - c,
      K = 1 / (u * u + v * v + h * h),
      extent = max(w, r) + 14;
    return (X, Y, Z) => {
      if (Y > b + extent || Y < y - extent || Math.abs(Z - c) > extent) return 14;
      const p = X - a,
        q = Y - b,
        j = Z - c;
      const t = clamp((p * u + q * v + j * h) * K);
      return sqrt((p - u * t) ** 2 + (q - v * t) ** 2 + (j - h * t) ** 2) - mix(w, r, t);
    };
  });
  return (x, y, z) => {
    let d = 14;
    for (const sample of sections) d = min(d, sample(x, y, z));
    return d;
  };
}
const paths = [
  [
    [4, -31, 18, 9.5],
    [6.4, -48, 21, 8.42],
    [4.45, -61, 22.7, 7.95],
    [-1.1, -73, 24.4, 7.21],
    [-8.9, -80, 24, 7.29],
  ],
  [
    [4, -35, 6, 9.9],
    [6.1, -50, 6.7, 8.42],
    [2.8, -66, 7.18, 7.98],
    [-4, -78, 7.6, 7.55],
    [-12.65, -84, 7.7, 7.4],
  ],
  [
    [3, -34, -7.5, 9.36],
    [4.45, -49, -7.9, 8.2],
    [0.28, -63, -8.5, 7.8],
    [-6.6, -73, -9.25, 7.27],
    [-15, -79, -9, 7.12],
  ],
  [
    [1.5, -31, -19, 8.5],
    [1.47, -44, -21.6, 7.34],
    [-4.5, -55, -22.5, 6.9],
    [-11, -63, -23.8, 6.81],
    [-18.5, -67, -23.61, 6.31],
  ],
  [
    [-3, -12, 10, 13],
    [-9.7, -25, 21, 11.64],
    [-17.8, -35, 29.4, 9.91],
    [-24.6, -44, 34, 8.47],
    [-28, -52, 34.25, 8.3],
  ],
];
const digits = paths.map(chain);
const armContour = profile([
  [-12, 16.2, 17.8],
  [0, 16.68, 18.34],
  [12, 17.4, 18.85],
  [25, 19.15, 20.29],
  [53, 24.2, 24.1],
  [69, 25.61, 25.56],
  [90, 25.7, 26.2],
  [101, 22.1, 23.7],
  [109, 15, 15.65],
  [114, 1, 1],
]);
function field(x, y, z) {
  if (y > 114) return y - 114;
  let arm = 100;
  if (y > -13) {
    const w = armContour(y),
      r = armContour(y, 2);
    arm = (sqrt((x * x) / (w * w) + (z * z) / (r * r)) - 1) * w;
    if (y > 16) return arm;
    arm = max(arm, -12 - y);
  }
  const heel = pad(x, y + 5, z + 0.3, 16.6, 18.3, 18.52);
  const palm = pad(x - 1, y + 24, z, 18.18, 29.7, 28.65);
  let d = softUnion(softUnion(heel, palm, 7.84), arm, 2.7);
  d = softUnion(d, pad(x - 3.7, y + 36, z, 13.2, 16, 28), 6);
  d = softUnion(d, pad(x + 6, y + 21, z - 10, 13, 18, 15), 4.5);
  if (y > -1) return d;
  let f = 80;
  for (let n = 0; n < digits.length; n++) {
    const dd = digits[n](x, y, z);
    if (n === 4) d = softUnion(d, dd, 6.4);
    else f = softUnion(f, dd, 1.43);
  }
  return softUnion(d, f, 10.1);
}

// Surface nets. One vertex per cell crossed by the zero iso-surface, plus
// consistently wound quads around edges that cross it. No skinned finger
// joints, interpenetrating finger primitives, or negative mesh scales.
function sculpt() {
  const step = 1.59,
    nx = 50,
    ny = 137,
    nz = 52,
    row = nx * ny;
  const count = row * nz,
    level = new Float32Array(count),
    nodes = new Int32Array(count).fill(-1);
  const xs = -45,
    ys = -97,
    zs = -38;
  const xy = [],
    tri = [];
  const strides = [1, nx, row];
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        level[i + j * nx + k * row] = field(i * step + xs, j * step + ys, k * step + zs);
  const offsets = [0, 1, nx, nx + 1, row, row + 1, row + nx, row + nx + 1];
  const edges = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) if ((i & (1 << j)) === 0) edges.push([i, j]);
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const i = x + nx * y + row * z;
        const sign = level[i] < 0;
        let crossing = false;
        for (let j = 1; j < 8; j++)
          if (level[i + offsets[j]] < 0 !== sign) {
            crossing = true;
            break;
          }
        if (!crossing) continue;
        const p = [0, 0, 0];
        let n = 0;
        for (const [c, a] of edges) {
          const s = i + offsets[c],
            l = level[s],
            r = level[s + strides[a]];
          if (l < 0 === r < 0) continue;
          n++;
          p[0] += c & 1;
          p[1] += (c >> 1) & 1;
          p[2] += (c >> 2) & 1;
          p[a] += l / (l - r);
        }
        nodes[i] = xy.length / 3;
        xy.push((x + p[0] / n) * step + xs, (y + p[1] / n) * step + ys, (z + p[2] / n) * step + zs);
        for (let a = 0; a < 3; a++) {
          if (level[i + strides[a]] < 0 === sign) continue;
          const u = strides[(a + 1) % 3],
            v = strides[(a + 2) % 3];
          const j = nodes[i - u],
            k = nodes[i - v],
            l = nodes[i - u - v],
            m = nodes[i];
          if (j < 0 || k < 0 || l < 0) throw new Error('Hand contour reached grid boundary');
          if (sign) tri.push(m, j, l, m, l, k);
          else tri.push(m, k, l, m, l, j);
        }
      }
  const vertices = Float32Array.from(xy),
    neighbors = new Float32Array(vertices.length);
  const degree = new Int32Array(vertices.length);
  for (let pass = 0; pass < 7; pass++) {
    neighbors.fill(0);
    degree.fill(0);
    for (let j = 0; j < tri.length; j += 3)
      for (let p = 0; p < 3; p++) {
        const a = 3 * tri[j + p],
          b = 3 * tri[j + ((p + 1) % 3)];
        for (let h = 0; h < 3; h++) {
          neighbors[a + h] += vertices[b + h];
          neighbors[b + h] += vertices[a + h];
          degree[a + h]++;
          degree[b + h]++;
        }
      }
    for (let j = 0; j < vertices.length; j++)
      if (degree[j]) vertices[j] += (neighbors[j] / degree[j] - vertices[j]) * (pass % 2 ? -0.245 : 0.73);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(vertices, 3));
  const color = new Float32Array(vertices.length);
  const uv = new Float32Array((vertices.length / 3) * 2);
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    const pink = 0.077 * ramp(y, -49, -78) + 0.048 * bell(x + 14, 12) * bell(y + 26, 18);
    uv[(i / 3) * 2] = (z + 0.69 * x) / 821;
    uv[(i / 3) * 2 + 1] = (y - 0.35 * x) / 314;
    color[i] = 1;
    color[i + 1] = 1 - pink;
    color[i + 2] = 1 - pink * 0.95;
  }
  geo.setAttribute('color', new T.BufferAttribute(color, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  return geo;
}
// Evaluate nail coordinates in the rest hand. Geometry and every pose
// share the same vertices, so the edge cannot jump when the fingers curl.
function nailBeds(g) {
  const { position: p, color } = g.attributes;
  const field = new Float32Array(3 * p.count);
  const v = new T.Vector3(),
    tangent = v.clone(),
    back = v.clone(),
    width = v.clone();
  for (const [digit, path] of paths.entries()) {
    const tip = new T.Vector3(...path.at(-1));
    tangent.subVectors(tip, new T.Vector3(...path.at(-2))).normalize();
    const r = path.at(-1)[3];
    if (digit === 4) back.set(0.25, 0, 1);
    else back.set(1, 0, 0);
    back.addScaledVector(tangent, -back.dot(tangent)).normalize();
    width.crossVectors(tangent, back);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).sub(tip);
      if (v.lengthSq() > r * r * 4.6) continue;
      const depth = v.dot(back) / r;
      const x = v.dot(width) / (r * 0.59);
      const y = (v.dot(tangent) + r * 0.19) / (r * 0.78);
      if (depth > 0.37 && Math.abs(x) < 2 && Math.abs(y) < 2) {
        field[3 * i] = x;
        field[3 * i + 1] = y;
        field[3 * i + 2] = depth;
        const bed = ramp(Math.hypot(x, y), 1.14, 0.69);
        color.setY(i, color.getY(i) * (1 - 0.054 * bed));
        color.setZ(i, color.getZ(i) * (1 + 0.023 * bed));
      }
      if (depth < -0.46) {
        const distal = bell(v.dot(tangent) + r * 1.34, 1.27) * ramp(Math.abs(x), 1.45, 0.3);
        color.setY(i, color.getY(i) * (1 - 0.11 * distal));
        color.setZ(i, color.getZ(i) * (1 - 0.105 * distal));
      }
    }
  }
  g.setAttribute('nailUv', new T.BufferAttribute(field, 3));
}
let source, sculpts, support;
export function rimShape(origin) {
  support ??= bakeHands(source, paths, ['SupportRim']);
  return handShapes(-1, origin, support).SupportRim;
}
export function makeHand(lower, wrist, s, skin) {
  source ??= sculpt();
  sculpts ??= bakeHands(source, paths);
  const g = source.clone();
  if (skin.variant) {
    skin = skin.variant('hand');
    nailBeds(g);
  }
  if (s < 0) {
    const a = g.index.array;
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    g.scale(-1, 1, 1);
  }
  // The arm and wrist own different transforms, but share vertices in
  // a narrow transition band so a rotating hand cannot open a seam.
  const pos = g.attributes.position,
    count = pos.count;
  const ids = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // Bias the palm saddle toward the thumb pad while distributing
    // pronation up the forearm. The watch and cuff still fit the wrist.
    const thumb = ramp(pos.getZ(i), -17, 22);
    const pad = clamp((s * pos.getX(i)) / 16, -1, 1);
    const w = ramp(pos.getY(i) + 1.7 * pad - 2.1 * thumb, 21.6, -17.8);
    ids[4 * i + 1] = 1;
    weights[4 * i] = 1 - w;
    weights[4 * i + 1] = w;
  }
  g.translate(0, wrist.position.y, 0);
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  const o = new T.SkinnedMesh(g, skin);
  const targets = handShapes(s, wrist.position.y, sculpts);
  morphs(o, Object.values(targets), Object.keys(targets));
  o.frustumCulled = false;
  o.name = 'Forearm_Hand_' + sideName(s);
  lower.add(o);
  lower.updateWorldMatrix(true, true);
  o.bind(new T.Skeleton([lower, wrist]), o.matrixWorld);
  return o;
}
