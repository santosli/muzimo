// All the measurements in this sculpt use one unit per millimetre on a
// one-metre maquette. +Y is up and +Z is the performer's forward direction.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PI = Math.PI,
  TAU = PI * 2,
  DEG = PI / 180;
export const { sin, cos, sqrt, abs, pow, tan, max, min, exp, hypot } = Math;
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}
export const ramp = (x, a, b) => ease((x - a) / (b - a));
export const bell = (x, r = 1) => {
  const t = x / r;
  return exp(-(t * t));
};
export const signPow = (x, r) => Math.sign(x) * abs(x) ** r;
export const sideName = (s) => (s > 0 ? 'L' : 'R');
export function joint(parent, name, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
export function bone(parent, name, x = 0, y = 0, z = 0) {
  const node = new T.Bone();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
export function mat(name, color, roughness = 0.62, metalness = 0, opts = {}) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness, ...opts });
  m.name = name;
  return m;
}
// Separate a broad diffuse response from the polish on top. All three
// finishes use glTF material properties, including in the offline player.
export function finish(name, color, roughness, specularIntensity, opts = {}) {
  const m = new T.MeshPhysicalMaterial({ color, roughness, specularIntensity, ...opts });
  m.name = name;
  return m;
}
export function mesh(parent, name, geo, material) {
  const at = geo.attributes.position.array;
  for (let i = 0; i < at.length; i++) if (at[i] !== at[i]) throw Error(`Part "${name}" has a point that is not a number. Check the numbers and the length of every list it is built from.`);
  const item = new T.Mesh(geo, material);
  item.name = name;
  item.frustumCulled = false;
  parent.add(item);
  return item;
}
export function oval(parent, name, m, pos, r, nu = 36, nv = 22) {
  const g = new T.SphereGeometry(1, nu, nv);
  g.scale(...r);
  const o = mesh(parent, name, g, m);
  o.position.set(...pos);
  return o;
}
export function box(parent, name, m, pos, dims, r = 1) {
  const o = mesh(parent, name, new RoundedBoxGeometry(...dims, 2, r), m);
  o.position.set(...pos);
  return o;
}
export function cylinder(parent, name, m, pos, r, h, n = 36) {
  const o = mesh(parent, name, new T.CylinderGeometry(r, r, h, n), m);
  o.position.set(...pos);
  return o;
}
export function torus(parent, name, m, pos, r, tube, scale = [1, 1, 1], segments = 72) {
  const g = new T.TorusGeometry(r, tube, 12, segments);
  g.scale(...scale);
  const o = mesh(parent, name, g, m);
  o.position.set(...pos);
  return o;
}
export function slope(x0, x1, y0, y1) {
  return (y1 - y0) / (x1 - x0);
}
// Shape preserving cubic interpolation. A zero tangent at a turning point
// keeps the sculpt's silhouettes within the measured cross sections.
export function profile(rows) {
  const last = rows.length - 1;
  const tangents = rows.map((r, i) =>
    r.map((y, j) => {
      const a = rows[max(0, i - 1)],
        b = rows[min(i + 1, last)];
      if (i === 0 || i === last) return slope(a[0], b[0], a[j], b[j]);
      const p = slope(a[0], r[0], a[j], y),
        q = slope(r[0], b[0], y, b[j]);
      return p * q > 0 ? (2 * p * q) / (p + q) : 0;
    })
  );
  return (x, j = 1) => {
    if (x <= rows[0][0]) return rows[0][j];
    if (x >= rows[last][0]) return rows[last][j];
    let i = 0;
    while (i + 1 < last && rows[i + 1][0] < x) i++;
    const a = rows[i],
      b = rows[i + 1],
      d = b[0] - a[0],
      t = (x - a[0]) / d;
    return (
      mix(a[j], b[j], t * t * (3 - 2 * t)) + d * t * (1 - t) * ((1 - t) * tangents[i][j] - t * tangents[i + 1][j])
    );
  };
}
// Area-weighted normals of a grid (or loose triangles without an index), straight on the arrays. The
// order of operations and the 32-bit accumulation follow Three's own
// computeVertexNormals so every stored bit is the same. A model has about
// 700 morph targets, and each needs a full pass.
export function gridNormals(p, ix, out = new Float32Array(p.length)) {
  const count = ix ? ix.length : p.length / 3;
  out.fill(0);
  for (let i = 0; i < count; i += 3) {
    const a = 3 * (ix ? ix[i] : i),
      b = 3 * (ix ? ix[i + 1] : i + 1),
      c = 3 * (ix ? ix[i + 2] : i + 2);
    const bx = p[b],
      by = p[b + 1],
      bz = p[b + 2];
    const cx = p[c] - bx,
      cy = p[c + 1] - by,
      cz = p[c + 2] - bz;
    const ax = p[a] - bx,
      ay = p[a + 1] - by,
      az = p[a + 2] - bz;
    const x = cy * az - cz * ay,
      y = cz * ax - cx * az,
      z = cx * ay - cy * ax;
    if (!ix) {
      // A rounded box keeps separate faces, each with its own flat normal.
      out[a] = out[b] = out[c] = x;
      out[a + 1] = out[b + 1] = out[c + 1] = y;
      out[a + 2] = out[b + 2] = out[c + 2] = z;
      continue;
    }
    // Read all three before writing. A pole's collapsed cell repeats a vertex.
    const a0 = out[a] + x,
      a1 = out[a + 1] + y,
      a2 = out[a + 2] + z;
    const b0 = out[b] + x,
      b1 = out[b + 1] + y,
      b2 = out[b + 2] + z;
    const c0 = out[c] + x,
      c1 = out[c + 1] + y,
      c2 = out[c + 2] + z;
    out[a] = a0;
    out[a + 1] = a1;
    out[a + 2] = a2;
    out[b] = b0;
    out[b + 1] = b1;
    out[b + 2] = b2;
    out[c] = c0;
    out[c + 1] = c1;
    out[c + 2] = c2;
  }
  for (let i = 0; i < out.length; i += 3) {
    const x = out[i],
      y = out[i + 1],
      z = out[i + 2];
    const k = 1 / (sqrt(x * x + y * y + z * z) || 1);
    out[i] = x * k;
    out[i + 1] = y * k;
    out[i + 2] = z * k;
  }
  return out;
}
export const gridIndex = (nu, nv) => {
  const count = (nu + 1) * (nv + 1);
  return new (count > 65535 ? Uint32Array : Uint16Array)(6 * nu * nv);
};
export function smoothEdge(g, nu, nv) {
  const a = g.attributes.normal.array,
    stride = 3 * (nu + 1);
  for (let j = 0; j <= nv; j++) {
    const l = stride * j,
      r = l + 3 * nu;
    const x = a[l] + a[r],
      y = a[l + 1] + a[r + 1],
      z = a[l + 2] + a[r + 2],
      m = 1 / (hypot(x, y, z) || 1);
    a[l] = a[r] = x * m;
    a[l + 1] = a[r + 1] = y * m;
    a[l + 2] = a[r + 2] = z * m;
  }
}
export function surface(nu, nv, point, { flip = false, wrap = false } = {}) {
  const g = new T.BufferGeometry();
  const count = (nu + 1) * (nv + 1),
    p = new Float32Array(3 * count),
    uv = new Float32Array(2 * count);
  const rgb = new Float32Array(3 * count).fill(1);
  const cells = gridIndex(nu, nv);
  let n = 0;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const k = j * (nu + 1) + i,
        u = i / nu,
        v = j / nv;
      const [x, y, z, color, s = u, t = v] = point(u, v, i, j);
      p[3 * k] = x;
      p[3 * k + 1] = y;
      p[3 * k + 2] = z;
      uv[2 * k] = s;
      uv[2 * k + 1] = t;
      if (color) {
        rgb[3 * k] = color[0];
        rgb[3 * k + 1] = color[1];
        rgb[3 * k + 2] = color[2];
      }
      if (j === nv || i === nu) continue;
      const a = k,
        b = a + 1,
        c = a + nu + 1,
        d = c + 1;
      cells[n++] = a;
      cells[n++] = flip ? c : b;
      cells[n++] = flip ? b : c;
      cells[n++] = b;
      cells[n++] = flip ? c : d;
      cells[n++] = flip ? d : c;
    }
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.setIndex(new T.BufferAttribute(cells, 1));
  g.setAttribute('normal', new T.BufferAttribute(gridNormals(p, cells), 3));
  if (wrap) smoothEdge(g, nu, nv);
  return g;
}
export function coat(parent, name, m, nu, nv, fn, options) {
  return mesh(parent, name, surface(nu, nv, fn, options), m);
}
// Cross sections in ascending Y. Columns: height, half width, front and
// rear extent measured from the seam, optional horizontal offset, seam Z.
export function lathe(parent, name, m, rows, opts = {}) {
  const { nu = 56, nv = 36, exponent = 1, modify } = opts;
  const path = profile(rows);
  const first = rows[0][0],
    last = rows.at(-1)[0];
  return coat(
    parent,
    name,
    m,
    nu,
    nv,
    (u, v) => {
      const y = mix(first, last, v),
        a = u * TAU - PI;
      const width = path(y),
        depth = path(y, cos(a) > 0 ? 2 : 3);
      const x = (rows[0].length >= 5 ? path(y, 4) : 0) + width * signPow(sin(a), exponent);
      const z = (rows[0].length >= 6 ? path(y, 5) : 0) + depth * signPow(cos(a), exponent);
      return modify ? modify(x, y, z, a, u, v) : [x, y, z];
    },
    { wrap: true }
  );
}
// Elliptical sweep along a 3D spline, using transported cross sections.
// Each section can taper, roll and have its own surface relief.
export function sweep(parent, name, m, knots, opts = {}) {
  const { ns = max(16, (knots.length - 1) * 6), nc = 12, axis, closed = false, detail, twist = 0 } = opts;
  const spine = new T.CatmullRomCurve3(
    knots.map(([x, y, z]) => vec(x, y, z)),
    closed,
    'centripetal'
  );
  const controls = knots.map((p, i) => [i, p[3], p[4] ?? p[3], p[5] ?? 0]);
  if (closed) controls.push([knots.length, ...controls[0].slice(1)]);
  const lookup = profile(controls);
  const frames = [];
  let last;
  for (let j = 0; j <= ns; j++) {
    const v = j / ns,
      p = spine.getPoint(v),
      t = spine.getTangent(v).normalize();
    let n;
    if (typeof axis === 'function') n = axis(p, v).clone();
    else if (axis) n = vec(...axis);
    else n = last?.clone() || vec(0, 0, 1);
    n.addScaledVector(t, -n.dot(t));
    if (n.lengthSq() < 1e-5) {
      n = last?.clone() || vec(1, 0, 0);
      n.addScaledVector(t, -n.dot(t));
      if (n.lengthSq() < 1e-5) n.crossVectors(t, vec(0, 1, 0));
    }
    n.normalize();
    if (last && n.dot(last) < 0) n.negate();
    last = n.clone();
    const f = v * (controls.length - 1);
    n.applyAxisAngle(t, lookup(f, 3) + twist * v);
    const w = vec().crossVectors(t, n).normalize();
    frames.push([p, w, n, lookup(f, 1), lookup(f, 2), t]);
  }
  // Each non-periodic strand has a short, rounded end. Without caps the
  // tip of a lock or eyeglass temple can look hollow when viewed end on.
  const trim = closed ? 0 : 3;
  return coat(
    parent,
    name,
    m,
    nc,
    ns + trim * 2,
    (u, _, i, j) => {
      const frame = clamp(j - trim, 0, ns),
        v = frame / ns;
      const [p, w, n, r, d, tangent] = frames[frame],
        a = TAU * (u - 0.5);
      const capAngle = trim ? ((j - trim - frame) * PI * 0.5) / trim : 0;
      const capR = cos(capAngle),
        advance = min(r, d) * sin(capAngle) * 0.71;
      const f = detail ? detail(a, v, p, r, d) : null;
      const flat = f?.flat ?? 1;
      const b = capR * signPow(sin(a), flat) * r * (f?.wr ?? 1);
      const c = capR * signPow(cos(a), flat) * d * (f?.dr ?? 1);
      return [
        p.x + w.x * b + n.x * c + tangent.x * advance,
        p.y + w.y * b + n.y * c + tangent.y * advance,
        p.z + w.z * b + n.z * c + tangent.z * advance,
        f?.rgb,
        f?.s ?? u,
        f?.t ?? v,
      ];
    },
    { wrap: true }
  );
}
export function tube(parent, name, material, pts, r, opts = {}) {
  return sweep(
    parent,
    name,
    material,
    pts.map((p) => [...p, r]),
    opts
  );
}
export function seed(s = 87) {
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function tex(w, h, sample, { color = true, repeat = true } = {}) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = sample((x + 0.5) / w, (y + 0.5) / h, x, y);
      const j = 4 * (x + w * y);
      data[j] = min(255, max(0, Math.round(a[0] ?? 255)));
      data[j + 1] = min(255, max(0, Math.round(a[1] ?? 255)));
      data[j + 2] = min(255, max(0, Math.round(a[2] ?? 255)));
      data[j + 3] = min(255, max(0, Math.round(a[3] ?? 255)));
    }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat);
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export function normalizeAttributes(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    if (!g.attributes.color)
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    o.material.vertexColors = true;
  });
}
