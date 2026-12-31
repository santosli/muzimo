import * as T from 'three';
import { mesh, gridIndex, gridNormals } from '../motion/shape.mjs';

// Build relative morphs directly on the sculpt so the native model and
// the embedded player can share exactly the same poses.
export function morphs(node, shapes, names) {
  const g = node.geometry,
    base = g.attributes.position;
  g.morphTargetsRelative = true;
  const positions = [],
    normals = [];
  const rest = base.array,
    ori = g.attributes.normal.array,
    cells = g.index?.array;
  const moved = new Float32Array(rest.length);
  for (const [index, shape] of shapes.entries()) {
    const delta = new Float32Array(rest.length);
    for (let i = 0, k = 0; k < rest.length; i++, k += 3) {
      const x = rest[k],
        y = rest[k + 1],
        z = rest[k + 2];
      const to = shape(x, y, z, i);
      delta[k] = to[0] - x;
      delta[k + 1] = to[1] - y;
      delta[k + 2] = to[2] - z;
    }
    for (let k = 0; k < rest.length; k++) moved[k] = rest[k] + delta[k];
    const att = new T.BufferAttribute(delta, 3);
    att.name = names[index];
    positions.push(att);
    const turned = gridNormals(moved, cells);
    for (let k = 0; k < turned.length; k++) turned[k] -= ori[k];
    const nd = new T.BufferAttribute(turned, 3);
    nd.name = names[index];
    normals.push(nd);
  }
  g.morphAttributes.position = positions;
  g.morphAttributes.normal = normals;
  node.updateMorphTargets();
  return node;
}

export function morphStrip(parent, name, material, nu, nv, types, locate, flip = false) {
  const n = (nu + 1) * (nv + 1);
  const buf = new Float32Array(3 * n),
    col = new Float32Array(3 * n).fill(1),
    uv = new Float32Array(2 * n);
  const g = new T.BufferGeometry(),
    idx = gridIndex(nu, nv);
  let at = 0;
  const xy = (k) => [(k % (nu + 1)) / nu, Math.floor(k / (nu + 1)) / nv];
  for (let k = 0; k < n; k++) {
    const [u, v] = xy(k),
      [x, y, z, rgb, s = u, t = v] = locate(u, v, 'rest');
    buf.set([x, y, z], 3 * k);
    uv.set([s, t], 2 * k);
    if (rgb) col.set(rgb, 3 * k);
    if (u === 1 || v === 1) continue;
    const a = k,
      b = a + 1,
      c = k + nu + 1,
      d = c + 1;
    idx[at++] = a;
    idx[at++] = flip ? c : b;
    idx[at++] = flip ? b : c;
    idx[at++] = b;
    idx[at++] = flip ? c : d;
    idx[at++] = flip ? d : c;
  }
  g.setAttribute('position', new T.BufferAttribute(buf, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setIndex(new T.BufferAttribute(idx, 1));
  g.setAttribute('normal', new T.BufferAttribute(gridNormals(buf, idx), 3));
  const item = mesh(parent, name, g, material);
  return morphs(
    item,
    types.map((shape) => (x, y, z, i) => locate(...xy(i), shape)),
    types
  );
}
