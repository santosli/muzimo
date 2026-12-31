// Bare shoulders: chest, shoulders and upper arms in one skin. It is built in
// the pose the arms rest in and then follows the chest and both arms.
import { joint, profile, ramp, clamp, vec, signPow, sin, cos } from '../motion/shape.mjs';
import { melt, limb, trunk, moulded, hang } from './field.mjs';

export function makeBust(upper, arms, skin, { body, from = 380, to = 566, shoulder = 78, height = 533, size = 29.5, arm = 24, soft = 26, yoke = true, dip = 0, tint } = {}) {
  const group = joint(upper, 'Bust', 0, -488, 0);
  arms.rest();
  upper.updateWorldMatrix(true, true);
  // A shirt is cut lower in front; `dip` lowers the chest under it as much.
  const rows = Array.isArray(body) ? profile(body) : body, bare = trunk(rows), chest = dip ? (x, y, z) => bare(x, y + (z > 0 ? (dip * ramp(y, 505, 545) * z * z) / (x * x + z * z + 1) : 0), z) : bare, sides = [arms.right, arms.left].map((a) => {
    const s = Math.sign(a.shoulder.position.x), local = (o) => group.worldToLocal(o.getWorldPosition(vec())), pivot = local(a.arm), elbow = local(a.elbow);
    const cap = [s * shoulder, height, pivot.z - 2, size], end = [elbow.x, elbow.y, elbow.z, arm];
    return { s, a, pivot, elbow, reach: limb(cap, end), yoke: limb([0, height + 1, cap[2], size - 3], cap) };
  });
  // Without the yoke only the caps of the shoulders show, beside a plain top.
  const field = (x, y, z) => { const q = sides[x < 0 ? 0 : 1], arm = q.reach(x, y, z); return melt(chest(x, y, z), yoke ? melt(q.yoke(x, y, z), arm, 8) : arm, soft); };
  const wide = Math.max(...sides.map((q) => Math.abs(q.elbow.x))) + arm + 6, skinned = moulded(group, 'Bust_Skin', skin, field, [[-wide, from - 4, -84], [wide, to + 4, 84]], { cell: 4, tint });
  const bones = [upper, ...sides.flatMap(({ a }) => [a.shoulder, a.arm, a.elbow])];
  const mesh = hang(skinned, bones, (x, y, z) => {
    const i = x < 0 ? 0 : 1, { s, reach, pivot, elbow } = sides[i], w = [0, 0, 0, 0, 0, 0, 0];
    // How much more a point belongs to the arm than to the chest.
    const own = ramp(clamp(0.5 + (chest(x, y, z) - reach(x, y, z)) / 34), 0.12, 0.92) * ramp(s * x, 30, 74), shrug = ramp(s * x, 21, 99) * ramp(y, 408, 544);
    const along = ((x - pivot.x) * (elbow.x - pivot.x) + (y - pivot.y) * (elbow.y - pivot.y)) / ((elbow.x - pivot.x) ** 2 + (elbow.y - pivot.y) ** 2), low = own * ramp(along, 0.8, 1.14);
    w[0] = (1 - own) * (1 - shrug); w[1 + 3 * i] = (1 - own) * shrug; w[2 + 3 * i] = own - low; w[3 + 3 * i] = low;
    return w;
  });
  /** A point `lift` above this body, `a` round it from the front, for
      necklines and straps. It never climbs more than `most` onto an arm. */
  const at = (a, y, lift = 0, most = 9) => {
    const sx = sin(a), sz = cos(a), x = rows(y) * signPow(sx, 0.92), z = rows(y, sz > 0 ? 2 : 3) * signPow(sz, 0.92), l = Math.hypot(x, z) || 1;
    let d = 0;
    for (let i = 0; i < 6; i++) d = clamp(d - field(x + (x / l) * d, y, z + (z / l) * d), 0, most);
    return [x + (x / l) * (d + lift), y, z + (z / l) * (d + lift)];
  };
  return { mesh, at, field };
}
