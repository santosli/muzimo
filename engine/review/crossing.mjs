// Where two moving surfaces cut through each other. It only looks at
// triangles: no camera, no picture, no part names. Lengths are in figure units,
// about a millimetre each.
import { Box3, Triangle, Vector3 } from 'three';

const v = () => new Vector3(), eps = 1e-5;
const e1 = v(), e2 = v(), normal = v(), axis = v(), delta = v(), a0 = v(), a1 = v(), b0 = v(), b1 = v();
// The stretch of `other`'s plane that runs through `face`.
function cut(face, other, p, q) {
  normal.crossVectors(e1.subVectors(other.b, other.a), e2.subVectors(other.c, other.a));
  const size = normal.length();
  if (size < 1e-9) return false;
  normal.divideScalar(size);
  const { a, b, c } = face, at = normal.dot(other.a), da = normal.dot(a) - at, db = normal.dot(b) - at, dc = normal.dot(c) - at;
  // Both sides have to be crossed: a shared edge or a touch is not a hole.
  if (Math.min(da, db, dc) >= -eps || Math.max(da, db, dc) <= eps) return false;
  const [x, y, z, dx, dy, dz] = da >= 0 === db >= 0 ? [c, a, b, dc, da, db] : da >= 0 === dc >= 0 ? [b, a, c, db, da, dc] : [a, b, c, da, db, dc];
  p.lerpVectors(x, y, dx / (dx - dy));
  q.lerpVectors(x, z, dx / (dx - dz));
  return true;
}
/** Length of the line where two triangles pass through each other, or 0. */
export function crossing(a, b, from, to) {
  if (!cut(a, b, a0, a1) || !cut(b, a, b0, b1)) return 0;
  axis.subVectors(a1, a0);
  const size = axis.length();
  if (size <= eps) return 0;
  axis.divideScalar(size);
  const s = delta.subVectors(b0, a0).dot(axis), t = delta.subVectors(b1, a0).dot(axis);
  const low = Math.max(0, Math.min(s, t)), high = Math.min(size, Math.max(s, t));
  if (high - low <= eps) return 0;
  from.copy(a0).addScaledVector(axis, low);
  to.copy(a0).addScaledVector(axis, high);
  return high - low;
}

function tree(list) {
  const box = new Box3();
  if (list.length <= 6) return { box, list };
  for (const t of list) box.expandByPoint(t.centre);
  const d = box.getSize(v()), key = d.x > d.y && d.x > d.z ? 'x' : d.y > d.z ? 'y' : 'z';
  list.sort((a, b) => a.centre[key] - b.centre[key]);
  const half = list.length >> 1;
  return { box, left: tree(list.slice(0, half)), right: tree(list.slice(half)) };
}
function refit({ box, left, right, list }) {
  if (left) return box.copy(refit(left)).union(refit(right));
  box.makeEmpty();
  for (const t of list) box.union(t.box.setFromPoints(t.points));
  return box;
}
function build(o) {
  const g = o.geometry, points = Array.from({ length: g.attributes.position.count }, v), index = g.index?.array ?? points.map((_, i) => i), faces = [];
  for (let i = 0; i + 2 < index.length; i += 3) {
    const t = new Triangle(points[index[i]], points[index[i + 1]], points[index[i + 2]]);
    faces.push(Object.assign(t, { box: new Box3(), points: [t.a, t.b, t.c], centre: v() }));
  }
  return { points, faces, tree: null, rough: new Box3() };
}
function descend(a, b, found) {
  if (!a.box.intersectsBox(b.box)) return;
  if (a.left) return descend(a.left, b, found), descend(a.right, b, found);
  if (b.left) return descend(a, b.left, found), descend(a, b.right, found);
  const p = found.p, q = found.q;
  for (const s of a.list) for (const t of b.list) {
    if (!s.box.intersectsBox(t.box)) continue;
    const length = crossing(s, t, p, q);
    if (length) found.length += length, found.lines.push([p.x, p.y, p.z, q.x, q.y, q.z]);
  }
}
// Is this point inside a body? Count the skins a level ray passes through.
function skins(node, p) {
  const { min, max } = node.box;
  if (p.y < min.y || p.y > max.y || p.z < min.z || p.z > max.z || p.x > max.x) return 0;
  if (node.left) return skins(node.left, p) + skins(node.right, p);
  let n = 0;
  for (const { a, b, c } of node.list) {
    const d = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
    if (!d) continue;
    const u = ((p.y - a.y) * (c.z - a.z) - (p.z - a.z) * (c.y - a.y)) / d, w = ((b.y - a.y) * (p.z - a.z) - (b.z - a.z) * (p.y - a.y)) / d;
    if (u >= 0 && w >= 0 && u + w < 1 && a.x + u * (b.x - a.x) + w * (c.x - a.x) > p.x) n++;
  }
  return n;
}
const near = v();
function closest(node, p, best) {
  if (node.box.distanceToPoint(p) ** 2 >= best) return best;
  if (node.left) {
    const [one, two] = node.left.box.distanceToPoint(p) < node.right.box.distanceToPoint(p) ? [node.left, node.right] : [node.right, node.left];
    return closest(two, p, closest(one, p, best));
  }
  for (const t of node.list) best = Math.min(best, t.closestPointToPoint(p, near).distanceToSquared(p));
  return best;
}
/** Remembers each mesh, so that a pose costs only the points that moved. */
export function tester() {
  const known = new WeakMap();
  let pose = 0;
  const surface = (o) => {
    let s = known.get(o);
    if (!s) known.set(o, (s = build(o)));
    if (s.pose !== pose) {
      for (let i = 0; i < s.points.length; i++) o.getVertexPosition(i, s.points[i]).applyMatrix4(o.matrixWorld);
      if (!s.tree) {
        for (const t of s.faces) t.getMidpoint(t.centre);
        s.tree = tree(s.faces);
      }
      refit(s.tree);
      s.pose = pose;
    }
    return s.tree;
  };
  // A few points are enough to tell that two parts are nowhere near each other.
  const roughly = (o) => {
    const s = known.get(o) ?? (surface(o), known.get(o));
    if (s.roughPose !== pose) {
      s.roughPose = pose;
      s.rough.makeEmpty();
      for (let i = 0; i < s.points.length; i += Math.ceil(s.points.length / 60)) s.rough.expandByPoint(o.getVertexPosition(i, near).applyMatrix4(o.matrixWorld));
      s.rough.expandByScalar(18);
    }
    return s.rough;
  };
  return {
    /** Call after every change of pose. */
    moved: () => void pose++,
    close: (a, b) => roughly(a).intersectsBox(roughly(b)),
    /** How far the deepest point of `a` has sunk into the solid `b`. */
    sunk(a, b) {
      const own = surface(a), body = surface(b), step = Math.max(1, Math.floor(known.get(a).points.length / 1600));
      let depth = 0, at = null;
      if (!own.box.intersectsBox(body.box)) return { depth, at };
      const { points } = known.get(a);
      for (let i = 0; i < points.length; i += step) {
        const p = points[i];
        if (!body.box.containsPoint(p) || skins(body, p) % 2 === 0) continue;
        const d = closest(body, p, Infinity) ** 0.5;
        if (d > depth) depth = d, at = p.toArray();
      }
      return { depth, at };
    },
    /** { length, lines } of the cut between two meshes. */
    cut(a, b) {
      const found = { length: 0, lines: [], p: v(), q: v() };
      descend(surface(a), surface(b), found);
      return { length: found.length, lines: found.lines };
    },
  };
}
