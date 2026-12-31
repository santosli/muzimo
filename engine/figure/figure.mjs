// Put a character together: one shared skeleton, a face and hair from the
// pack's numbers, an outfit, then whatever the pack builds for itself.
import * as T from 'three';
import { joint, bone, normalizeAttributes, clamp, lathe, ramp } from '../motion/shape.mjs';
import { neutral } from '../motion/performance.mjs';
import { runNow } from '../stage/slices.mjs';
import { makeSkull } from './skull.mjs';
import { makeFace } from './face.mjs';
import { makeHair } from './hair.mjs';
import { makeArms } from './arms.mjs';
import { shirtMotion } from './drape.mjs';
import { makeTop, makeSleeve, makeLegs, fillOutfit, skirtPoint, topSurface, trunkUnder, legPoint } from './outfit.mjs';
import { makeKit } from './kit.mjs';
import { makeBust } from './bust.mjs';
import { hang, melt, limb, trunk, moulded } from './field.mjs';
import { makeGlasses } from './glasses.mjs';
import { layOut } from './layout.mjs';

export const createFigure = (pack) => runNow(figureSteps(pack));
export function* figureSteps(pack) {
  const root = new T.Group();
  root.name = 'Figure';
  const outfit = fillOutfit(pack.outfit);
  const hips = bone(root, 'Hips', 0, 298, 0), spine = bone(hips, 'Spine', 0, 42, 0);
  const upper = bone(spine, 'Chest', 0, 148, 0), neck = bone(upper, 'Neck', 0, 68, 0);
  const pivot = bone(neck, 'Head', 0, 66, 0), head = joint(pivot, 'Cranium', 0, -32, 0);

  const skull = makeSkull(pack.head);
  const face = makeFace(head, skull, pack);
  const slim = pack.head?.neck ?? 1;
  lathe(neck, 'Throat', face.skin, [[-57, 0.1, 0.1, 0.1], [-54, 40, 39, 42], [0, 37, 38, 39], [22, 35, 36, 38], [49, 36, 37, 38], [92, 48, 50, 43], [100, 0.1, 0.1, 0.1]].map(([y, ...r]) => [y, ...r.map((q) => q * slim)]), {
    nu: 48, nv: 28,
    modify: (x, y, z, a, u) => { const deep = face.spec.skin.depth, k = (0.34 + 0.2 * deep) * clamp((y + 6) / 40); return [x, y, z, [1 - k * (0.8 - 0.36 * deep), 1 - k, 1 - k * (1 + 0.1 * deep)], u, y / 314]; },
  });
  yield;
  const hair = makeHair(head, pack.hair ?? {}, pack.head);
  yield;
  const chest = joint(upper, 'Clothing', 0, -488, 0);
  makeTop(chest, outfit);
  yield;
  const legs = makeLegs(hips, face.skin, outfit);
  const arms = makeArms(upper, face.skin, (arm, elbow, roll, s) => makeSleeve(arm, elbow, roll, s, outfit));
  yield;
  face.glasses = makeGlasses(head, pack.glasses);
  // Handles for the pack's own parts.
  const pelvis = joint(hips, 'Pelvis_Parts', 0, -298, 0), crown = joint(head, 'Head_Parts');
  const anchors = {
    head: crown, chest, hips: pelvis, hair: hair.group, skirt: legs.skirt?.group ?? pelvis,
    handR: arms.right.wrist, handL: arms.left.wrist, armR: arms.right.arm, armL: arms.left.arm, forearmR: arms.right.elbow, forearmL: arms.left.elbow,
    footR: legs.bones[0].foot.children[0], footL: legs.bones[1].foot.children[0], calfR: legs.bones[0].calf, calfL: legs.bones[1].calf, thighR: legs.bones[0].thigh, thighL: legs.bones[1].thigh,
  };
  let bust = null;
  const kit = makeKit(anchors, { skull, hairShell: hair.shell, outfit, torso: topSurface(outfit.top), skirtPoint: (a, v, lift = 0) => skirtPoint(a, v, outfit.bottom, lift), skin: face.skin, hairMaterial: hair.material, lock: hair.lock, fur: hair.fur, // Round a bare leg, in the space of the thigh or the calf it is sewn to.
    leg: (s, a, y, lift = 0, on = 'calf') => { const [px, py, pz] = legPoint(outfit, s, a, y, lift), { calf } = legs.bones[0], j = on === 'hips' ? [0, 0, 0] : on === 'thigh' ? [46, 283, 0] : [56, 283 + calf.position.y, 3]; return [px - s * j[0], py - j[1], pz - j[2]]; },
    // Let a finished part, drawn in the space of `hips`, bend with the legs.
    withLegs: (o) => { const [r, l] = legs.bones, J = 283 + r.calf.position.y; return hang(o, [hips, upper, r.thigh, r.calf, r.foot, l.thigh, l.calf, l.foot], (x, y, z) => {
      const seam = ramp(Math.abs(x), 34, 2) * ramp(y, 239, 277), still = Math.max(seam, ramp(y + z * 0.107, 243, 314)), wide = 35 + 14 * ramp(z, -39, 41), low = Math.min(1 - still, ramp(y, J + wide, J - wide)), chestward = still * ramp(y, 340, 392);
      const boot = Math.min(low, ramp(y - 4.2 * ramp(z, -39, 41), 125, 75)), leg = [1 - still - low, low - boot, boot];
      return [still - chestward, chestward, ...(x < 0 ? leg : [0, 0, 0]), ...(x < 0 ? [0, 0, 0] : leg)];
    }); },
    shoe: (s, a, t, lift = 0) => legs.bones[s < 0 ? 0 : 1].foot.children[0].userData.place?.(a, t, lift),
    melt, limb, trunk, moulded, bust: (o) => (bust = makeBust(upper, arms, face.skin, { body: trunkUnder, ...o })) });
  const cut = new Set(legs.skirt?.parts);
  const movers = [pack.parts?.(kit)].flat().filter((fn) => typeof fn === 'function');
  if (outfit.sleeve.type === 'none' && !bust) kit.bust({ shoulder: 76, height: 519, size: 28, yoke: false, dip: 17, soft: 12, arm: 25.5 });
  // Pockets, badges and straps are cut from the same cloth as the top.
  const clothes = { update: shirtMotion(chest) };
  legs.skirt?.group.traverse((o) => { if (o.isMesh && !cut.has(o)) legs.skirt.sew(o); });
  yield;
  layOut(root);
  normalizeAttributes(root);

  function update(p = { ...neutral, ParamGestureR: -0.62, ParamGestureL: -0.26 }) {
    const yaw = clamp(p.ParamNeckTurn * 0.415 + p.ParamAngleX * 0.0047, -0.66, 0.66);
    const pitch = clamp(-p.ParamAngleY * 0.0096, -0.3, 0.33), roll = p.ParamAngleZ * 0.006;
    spine.rotation.set(p.ParamBodyAngleY * 0.0095, p.ParamBodyAngleX * 0.019, p.ParamBodyAngleZ * 0.01, 'YXZ');
    spine.position.set(p.ParamBodyAngleX * 0.56, 42 + p.ParamBreath * 2.2, 0);
    neck.rotation.set(pitch * 0.15, yaw * 0.29, roll * 0.23, 'YXZ');
    pivot.rotation.set(pitch * 0.85, yaw * 0.71, roll * 0.77, 'YXZ');
    const gait = p.gait;
    legs.update(gait || p.support);
    if (!gait && p.support) spine.quaternion.premultiply(hips.quaternion.clone().invert());
    hips.position.z += p.route?.z || 0;
    if (gait) {
      // The rib cage counter-rotates over the pelvis. Keep speech, gaze and
      // expression live while the balance of the head follows the step.
      const { lean, twist, roll, nod, w } = gait;
      const chestQ = new T.Quaternion().setFromEuler(new T.Euler(lean, twist, roll, 'YXZ'));
      spine.quaternion.premultiply(chestQ).premultiply(hips.quaternion.clone().invert());
      neck.rotateX(-lean * 0.38);
      neck.rotateY(-twist * 0.37);
      pivot.rotateX(-lean * 0.53 + nod);
      pivot.rotateY(-twist * 0.44);
      pivot.rotateZ(-roll * 0.6);
      p = { ...p, ParamHairFront: p.ParamHairFront + gait.hair };
      for (const [i, side] of ['R', 'L'].entries()) p['ParamShoulderLift' + side] += w * gait.arms[i].shrug;
    }
    face.update(p);
    hair.update(p, { x: pitch, y: yaw, z: roll });
    clothes.update(p, legs.bones);
    legs.follow(p);
    arms.update(p);
    for (const move of movers) move(p);
    root.updateMatrixWorld(true);
  }
  update();
  return { root, head, hips, spine, upper, neck, pivot, arms, hair, face, legs, clothes, kit, pack, update };
}
