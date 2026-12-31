// Two extra hand shapes for touching things: a thumb-and-finger pinch and a
// finger resting under a glasses rim. Appended to the hand's own shapes.
import { ramp } from '../motion/shape.mjs';
import { morphs } from './surface.mjs';
import { rimShape } from './hand.mjs';

export function appendShapes(o, offsets, names) {
  const g = o.geometry;
  const old = g.morphAttributes.position || [],
    normals = g.morphAttributes.normal || [],
    start = old.length;
  morphs(o, offsets, names);
  g.morphAttributes.position = [...old, ...g.morphAttributes.position];
  g.morphAttributes.normal = [...normals, ...g.morphAttributes.normal];
  o.updateMorphTargets();
  return start;
}

export function sewSupport(arm) {
  appendShapes(arm.hand, [rimShape(arm.wrist.position.y)], ['SupportRim']);
}

// A single connected surface. Bring the thumb pad around the turned
// edge rather than allowing it to pass through the front of the torso.
export function sewGrip(arm, s) {
  const h = arm.hand;
  const delta = h.geometry.morphAttributes.position[h.morphTargetDictionary.Pinch];
  const cuff = arm.wrist.position.y;
  appendShapes(
    h,
    [
      (x, y, z, i) => {
        const distal = ramp(z, 16, 27) * ramp(-x * s, 10, 24) * ramp(cuff - y, 20, 43);
        const index = ramp(z, 14, 22) * ramp(cuff - y, 54, 75) * ramp(-x * s, 18, 10);
        return [
          x + 0.94 * delta.getX(i) + s * (9.9 * distal - 2.32 * index),
          y + 0.94 * delta.getY(i) - 6.91 * distal + 2.1 * index,
          z + 0.94 * delta.getZ(i) - 1.22 * distal,
        ];
      },
    ],
    ['TailorGrip']
  );
}
