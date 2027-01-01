// Follow-through for anything worn on the trunk: shoulders lift the cloth,
// the hem swings after a turn. Works on every mesh hung from the chest.
import * as T from 'three';
import { abs, sin, cos, clamp, ramp, vec } from '../motion/shape.mjs';
import { morphs } from './surface.mjs';

export function shirtMotion(root) {
  const draped = [],
    tails = [],
    hems = [];
  // Local deformation around the shoulder seam, preserving the collar.
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || o.geometry.attributes.position.count < 55) return;
    const box = new T.Box3().setFromObject(o);
    const top = box.max.y >= 420,
      waist = box.min.y < 401;
    if (!top && !waist) return;
    const invert = o.matrixWorld.clone().invert();
    // Up to nine shapes read the same vertices, and most of them leave most
    // of the cloth alone. Place every vertex once, and keep the round trip
    // for the ones that stay put.
    const { array: local, count } = o.geometry.attributes.position;
    const placed = new Float64Array(3 * count),
      still = Array.from({ length: count });
    for (let i = 0; i < count; i++)
      vec(local[3 * i], local[3 * i + 1], local[3 * i + 2])
        .applyMatrix4(o.matrixWorld)
        .toArray(placed, 3 * i);
    const at = (i) => vec(placed[3 * i], placed[3 * i + 1], placed[3 * i + 2]);
    const back = (v) => {
      v.applyMatrix4(invert);
      return [v.x, v.y, v.z];
    };
    const rest = (i) => (still[i] ??= back(at(i)));
    const f = (s) => (x, y, z, i) => {
      // Near the neck the cloth has to rise as far as the arm does, or the
      // top of the sleeve comes up through the collar.
      const high = ramp(placed[3 * i + 1], 515, 545);
      const a = ramp(placed[3 * i] * s, 21 - 5 * high, 99 - 33 * high) * ramp(placed[3 * i + 1], 408, 544);
      if (a === 0) return rest(i);
      const v = at(i);
      v.y += (21 + 5 * high) * a;
      v.x -= 4 * s * a;
      v.z += a * 1.7;
      return back(v);
    };
    const changes = top ? [f(-1), f(1)] : [];
    const keys = top ? ['shoulderUpR', 'shoulderUpL'] : [];
    if (top) draped.push(o);
    if (waist) {
      // Keep the hem, its seams and the bottom of the button band with
      // the pelvis while the shoulders swing the other way. Fade back
      // into the chest above the waist instead of twisting the neckline.
      const hem = (yaw, lean) => (x, y, z, i) => {
        const w = ramp(placed[3 * i + 1], 401, 327);
        if (w === 0) return rest(i);
        const v = at(i);
        const angle = yaw * w,
          c = cos(angle),
          s = sin(angle);
        const bend = lean * w;
        const easeOut = 1 + 0.052 * bend;
        v.set(
          (c * v.x + s * v.z) * easeOut,
          v.y + 0.216 * v.z * bend,
          (c * v.z - s * v.x) * easeOut + (340 - v.y) * 0.215 * bend
        );
        return back(v);
      };
      hems.push([o, keys.length]);
      changes.push(hem(-0.32, 0), hem(0.32, 0), hem(0, 1));
      keys.push('waistRight', 'waistLeft', 'waistBend');
      // Apply one continuous field to the cloth, facing, border and
      // button band. Nothing detaches even for the reversible side pull.
      const trail = (side, rise) => (x, y, z, i) => {
        const free = ramp(placed[3 * i + 1], 389, 287);
        if (free === 0) return rest(i);
        const v = at(i);
        const flank = 0.51 + 0.49 * ramp(abs(v.x), 15, 82);
        const outward = ramp(v.z, 0, 52) - ramp(v.z, 0, -48);
        const lift = rise * (1.4 + 2.8 * flank) * free;
        const sweep = side * free;
        v.set(
          v.x + sweep * (0.74 + 0.46 * flank) + lift * v.x * 0.0056,
          v.y + lift + sweep * v.x * 0.0044,
          v.z + outward * abs(lift) * 0.66 - sweep * v.x * 0.0098
        );
        return back(v);
      };
      changes.push(trail(-6, 0), trail(6, 0), trail(0, 1), trail(0, -0.48));
      keys.push('hemR', 'hemL', 'hemLift', 'hemSettle');
      // A coat or tunic long enough to lie on the legs is carried by them.
      if (box.min.y < 284) {
        const carry = (s, dir) => (x, y, z, i) => {
          const px = placed[3 * i], py = placed[3 * i + 1], pz = placed[3 * i + 2];
          const w = clamp((308 - py) / 62) * ramp(s * px, -34, 34) * ramp(dir * pz, -34, 44);
          if (w === 0) return rest(i);
          const v = at(i);
          v.x += s * 5 * w;
          v.y += (dir > 0 ? 36 : 10) * w;
          v.z += dir * (dir > 0 ? 60 : 44) * w;
          return back(v);
        };
        tails.push([o, keys.length]);
        changes.push(carry(-1, 1), carry(1, 1), carry(-1, -1), carry(1, -1));
        keys.push('legFrontR', 'legFrontL', 'legBackR', 'legBackL');
      }
    }
    morphs(o, changes, keys);
  });
  const f = vec();
  return (p, legs = []) => {
    legs.forEach(({ thigh }, i) => {
      f.set(0, -1, 0).applyQuaternion(thigh.quaternion);
      for (const [o, k] of tails) {
        o.morphTargetInfluences[k + i] = clamp(f.z * 1.7, 0, 1.7);
        o.morphTargetInfluences[k + 2 + i] = clamp(-f.z * 1.6, 0, 1.2);
      }
    });
    const m = p.gait,
      turn = ((m ? m.yaw - m.twist : 0) + (p.drape?.turn ?? 0)) / 0.32;
    const sway = (p.follow?.hem ?? 0) / 6;
    const lift = (p.follow?.lift ?? 0) / 6.1;
    for (const [o, k] of hems) {
      o.morphTargetInfluences[k + 3] = clamp(-sway);
      o.morphTargetInfluences[k + 4] = clamp(sway);
      o.morphTargetInfluences[k + 5] = clamp(lift);
      o.morphTargetInfluences[k + 6] = clamp(-lift);
      o.morphTargetInfluences[k] = clamp(-turn);
      o.morphTargetInfluences[k + 1] = clamp(turn);
      o.morphTargetInfluences[k + 2] = clamp(
        (m ? m.lean / 0.22 + 0.28 * m.w : 0) + (p.drape?.lean ?? 0) / 0.22
      );
    }
    const r = clamp(p.ParamShoulderLiftR + 0.16 * p.ParamClothR);
    const l = clamp(p.ParamShoulderLiftL + 0.16 * p.ParamClothL);
    for (const n of draped) {
      n.morphTargetInfluences[0] = r;
      n.morphTargetInfluences[1] = l;
    }
  };
}
