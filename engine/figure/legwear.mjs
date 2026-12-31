// One leg of the trousers as a surface, and the skin weights that let any
// leg covering (bare skin, hose, denim) bend with the knee and the hip.
import * as T from 'three';
import { PI, TAU, abs, sin, cos, max, min, bell, mix, clamp, ramp, profile, signPow } from '../motion/shape.mjs';
import { morphs } from './surface.mjs';

// The inner leg becomes a shared centre seam at the top. Both sides meet
// on the crotch line instead of intersecting at a separate hip primitive.
const legShape = profile([
  [56, 63, 40.7, 44, 43],
  [77, 63, 42, 46, 43],
  [93, 62, 43.5, 46, 46],
  [116, 59.5, 40.6, 43, 44],
  [158, 56, 42.6, 45, 44],
  [181, 55, 43, 45.4, 45],
  [204, 53, 43.6, 46.7, 47],
  [248, 49, 46.1, 50, 49.2],
  [277, 47, 47, 52, 53],
  [325, 45.2, 45.2, 51, 52],
  [346, 44, 44, 49, 50],
]);
const hips = profile([
  [266, 95, 60, 64],
  [291, 94, 63, 66],
  [318, 94, 63, 66],
  [336, 90, 61, 62],
  [350, 85, 58, 59],
]);
export function trouserPoint(s, u, v, extra = 0, press = 1) {
  const t = u * TAU - PI / 2;
  const qa = sin(t),
    qz = cos(t);
  const baseY = mix(56, 348, v);
  const y = baseY + (10.3 * clamp(qz) - 2.8 * qa + 1.7 * s * sin(3 * t)) * bell(v, 0.146);
  const x0 = legShape(y),
    w = legShape(y, 2),
    r = legShape(y, qz > 0 ? 3 : 4);
  const x = signPow(qa, 0.925),
    z = signPow(qz, 0.92);
  const ankle = y - 91 + z * (8 + s * 2.6),
    knee = y - 163 - 3 * s - x * 21;
  const folds =
    4.28 * bell(ankle + 13.2 * x, 10) -
    2.6 * bell(ankle + 11.5 * x - 11, 8) +
    2.9 * bell(ankle - 13.7 * x - 26, 13) -
    1.87 * bell(ankle - 12.3 * x - 39, 12) +
    1.54 * bell(knee, 12) -
    1.26 * bell(knee - 14, 11) +
    2.12 * bell(y - 226 + z * 30 + x * 46, 13) * clamp(-x + 0.14) -
    0.74 * bell(y - 241 + z * 30 + x * 46, 15);
  const f = folds * press * (0.62 + 0.52 * abs(z)) + 1.08 * bell(qz, 0.091) - 0.61 * bell(qz + 0.09, 0.055);
  const h = ramp(y, 277, 318);
  const a = PI * u,
    fx = sin(a),
    fz = cos(a),
    d = hips(y, fz > 0 ? 2 : 3);
  const rad = f * (1 - h) + extra;
  const dx = (x0 - w) * ramp(y, 277, 260);
  let px = mix(dx + w * (1 + x), hips(y) * fx, h) + rad * mix(qa, fx, h);
  let pz = mix(z * r, d * signPow(fz, 0.935), h) + rad * mix(qz, fz, h);
  if (u < 0.23 || u > 0.77) px = max(0, px) * mix(1, ramp(min(u, 1 - u), 0, 0.036), ramp(y, 268, 277));
  const l = clamp(0.99 + 0.024 * f - 0.09 * bell(qz, 0.06), 0.78, 1.09);
  return [px * s, y, pz, [l, l, l], u * 5.2, v * 4.5];
}

export function skinLeg(piece, bones, knee = 166) {
  piece.updateWorldMatrix(true, true);
  const kneePanels = [];
  for (const mesh of [...piece.children]) {
    const g = mesh.geometry,
      position = g.attributes.position,
      count = position.count;
    const ids = new Uint16Array(count * 4),
      weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const y = position.getY(i);
      // Both sides share the centre seam. Anchor it to the pelvis even
      // when the two thighs move in opposite directions.
      const nearSeam = ramp(abs(position.getX(i)), 34, 2) * ramp(y, 239, 277);
      // A trouser leg slides over a round knee. Widen the blend on the
      // stretched front and let the rear crease fold nearer the joint.
      const z = position.getZ(i),
        front = ramp(z, -39, 41);
      const laterality = clamp((abs(position.getX(i)) - 55) / 43, -1, 1);
      const waist = max(nearSeam, ramp(y + z * 0.107, 243, 314));
      const joint = knee + 2.6 * laterality;
      const spread = 35 + 14 * front;
      const lower = ramp(y, joint + spread, joint - spread);
      const boot = ramp(y - 4.2 * front, 125, 75);
      // The lower blend can overlap the boot at the front crease.
      const shin = max(0, lower - boot);
      ids[4 * i + 1] = 1;
      ids[4 * i + 2] = 2;
      ids[4 * i + 3] = 3;
      weights.set([waist, 1 - waist - lower, shin, min(boot, lower)], 4 * i);
    }
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    const out = new T.SkinnedMesh(g, mesh.material);
    out.frustumCulled = false;
    out.name = mesh.name;
    piece.remove(mesh);
    piece.add(out);
    out.bind(new T.Skeleton(bones), mesh.matrixWorld);
    if (/^(Trouser|Hose)_/.test(out.name)) {
      // Recover some of the volume lost to linear skinning on a deeply
      // bent knee. The seams get the same correction as the denim.
      morphs(
        out,
        [
          (x, y, z) => {
            const d = (y - knee) / 37,
              f = Math.exp(-d * d);
            const stretched = ramp(z, -4, 38);
            return [
              x + (x - Math.sign(x) * 56) * 0.043 * f,
              y + 1.5 * f * stretched,
              z + 10.8 * f * stretched,
            ];
          },
        ],
        ['kneeEase']
      );
      kneePanels.push(out);
    }
  }
  return () => {
    const bend = 1 - Math.abs(bones[2].quaternion.w);
    for (const panel of kneePanels) panel.morphTargetInfluences[0] = clamp(2.31 * bend);
  };
}
