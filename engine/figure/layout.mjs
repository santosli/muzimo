// Prints and weaves have a real size. Every part is built with whatever
// surface numbers suited its shape, so measure how far one step of them
// reaches on the finished part and rescale: a stitch is then as large on a
// pocket as it is on a coat, in the studio and in an exported model.
export function spread(g, size) {
  const { position: p, uv } = g.attributes;
  if (!uv) return;
  const ix = g.index, count = ix ? ix.count : p.count, a = p.array, t = uv.array;
  let U = 0, V = 0, A = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < count; i += 3) {
    const [i0, i1, i2] = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
    const x1 = a[3 * i1] - a[3 * i0], y1 = a[3 * i1 + 1] - a[3 * i0 + 1], z1 = a[3 * i1 + 2] - a[3 * i0 + 2], x2 = a[3 * i2] - a[3 * i0], y2 = a[3 * i2 + 1] - a[3 * i0 + 1], z2 = a[3 * i2 + 2] - a[3 * i0 + 2];
    const u1 = t[2 * i1] - t[2 * i0], v1 = t[2 * i1 + 1] - t[2 * i0 + 1], u2 = t[2 * i2] - t[2 * i0], v2 = t[2 * i2 + 1] - t[2 * i0 + 1], det = u1 * v2 - u2 * v1;
    const area = Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2);
    if (Math.abs(det) < 1e-10 || area < 1e-6) continue;
    U += (area * Math.hypot(x1 * v2 - x2 * v1, y1 * v2 - y2 * v1, z1 * v2 - z2 * v1)) / Math.abs(det);
    V += (area * Math.hypot(x2 * u1 - x1 * u2, y2 * u1 - y1 * u2, z2 * u1 - z1 * u2)) / Math.abs(det);
    A += area;
  }
  if (!A) return;
  for (let i = 0; i < t.length; i += 2) lo = Math.min(lo, t[i]), hi = Math.max(hi, t[i]);
  // A whole number of repeats around, so a closed shape shows no seam.
  const wide = ((hi - lo) * U) / A / size, across = wide >= 0.75 ? Math.round(wide) / (hi - lo) : U / A / size, along = V / A / size;
  for (let i = 0; i < t.length; i += 2) t[i] *= across, t[i + 1] *= along;
  uv.needsUpdate = true;
}
export function layOut(root) {
  const done = new Set();
  root.traverse((o) => {
    const size = o.isMesh && o.material.userData.tile;
    if (!size || done.has(o.geometry)) return;
    done.add(o.geometry);
    spread(o.geometry, size);
  });
}
