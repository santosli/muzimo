import * as T from 'three';
import { vec, bone, clamp, ramp, DEG, mix, bell } from './shape.mjs';
import { goal, reach, seatFrames } from './contacts.mjs';
import { toeCurl } from '../figure/footing.mjs';
import { sewGrip, sewSupport } from '../figure/grips.mjs';
import { spanKeys } from './pose-keys.mjs';

const down = vec(0, -1, 0);
const rest = () => ({
  x: 0,
  y: 298,
  z: 0,
  yaw: 0,
  bank: 0,
  w: 0,
  feet: [-1, 1].map((s) => ({ x: s * 62, z: 0, lift: 0, pitch: 0, yaw: s * 0.226 })),
});
function pinsForFeet(p, keys, contact) {
  const sit = contact?.id === 'deskKeys' ? contact.w : 0;
  const shift = contact?.id === 'pocket' ? contact.w * 18 : contact?.id === 'timepiece' ? contact.w * -7 : 0;
  const hip = keys.Hips;
  if (!hip && !keys.Ankle_L && !keys.Ankle_R && !sit && !shift) return;
  const raw = p.gait || p.support || rest();
  const cfg = { ...raw, feet: raw.feet.map((f) => ({ ...f })) };
  const or = cfg.w;
  cfg.w = Math.max(
    or,
    0.7 * Math.max(sit, Math.abs(shift / 18), hip?.w || 0, keys.Ankle_R?.w || 0, keys.Ankle_L?.w || 0)
  );
  cfg.x += shift;
  cfg.y -= 79 * sit;
  cfg.z -= 38 * sit;
  cfg.bank += 0.002 * shift;
  if (hip) {
    const [x, y, z, yaw, bank] = hip.v,
      w = hip.w;
    cfg.x += w * x;
    cfg.y += y * w;
    cfg.z += w * z;
    cfg.yaw += w * yaw * DEG;
    cfg.bank += w * bank * DEG;
  }
  for (const [i, k] of ['Ankle_R', 'Ankle_L'].entries()) {
    const pin = keys[k],
      foot = cfg.feet[i];
    foot.z += sit * 42;
    if (!pin) continue;
    const [x, y, z, pitch, yaw] = pin.v,
      w = pin.w;
    foot.x = mix(foot.x, x, w);
    foot.z = mix(foot.z, z - (p.route?.z || 0), w);
    foot.lift = mix(foot.lift, y - 60, w);
    foot.pitch = mix(foot.pitch, pitch * DEG, w);
    foot.yaw = mix(foot.yaw, yaw * DEG, w);
  }
  if (p.gait) p.gait = cfg;
  else p.support = cfg;
}

// Split the old forearm skin weights without rebinding the hand in a
// posed frame. The roll node drives only the central band of the radius.
function armature(upper, a, s) {
  const id = s < 0 ? 'R' : 'L';
  const clav = bone(upper, 'Clavicle_' + id, s * 17, 24, 0);
  clav.add(a.shoulder);
  const twist = bone(a.elbow, 'ForearmRoll_' + id, 0, -45, 0);
  const h = a.hand,
    g = h.geometry,
    sw = g.attributes.skinWeight,
    si = g.attributes.skinIndex;
  const sk = h.skeleton;
  const inv = new T.Matrix4().makeTranslation(0, 45, 0).multiply(sk.boneInverses[0]);
  h.skeleton = new T.Skeleton([...sk.bones, twist], [...sk.boneInverses, inv]);
  for (let i = 0; i < sw.count; i++) {
    const mix = sw.getX(i) * bell(g.attributes.position.getY(i) + 53, 26);
    si.setZ(i, 2);
    sw.setZ(i, mix);
    sw.setX(i, sw.getX(i) - mix);
  }
  si.needsUpdate = sw.needsUpdate = true;
  a.twist = twist;
  a.clavicle = clav;
  a.chest = upper;
  return a;
}
// Articulate the toe box and its seams about the same transverse axis.
// The calibrated heel/sole rocker in footing.mjs still owns floor contact.
function toeRig({ foot }, s) {
  const shoe = foot.children[0];
  const toe = bone(foot, s < 0 ? 'Toe_R' : 'Toe_L', 0, -56, 60);
  toe.position.applyQuaternion(shoe.quaternion);
  const panels = [];
  shoe.traverse((part) => {
    if (!part.isMesh) return;
    const g = part.geometry,
      attr = g.attributes.position;
    part.updateMatrix();
    const m = part.matrix.clone(),
      inv = m.clone().invert();
    const rest = attr.array.slice(),
      ids = [];
    for (let i = 0; i < attr.count; i++) {
      const p = vec()
        .fromArray(rest, i * 3)
        .applyMatrix4(m);
      if (p.z > 44) ids.push([i, p, ramp(p.z, 44, 76)]);
    }
    if (ids.length) panels.push({ attr, inv, ids, part, prior: 0 });
  });
  return (ankle) => {
    const bent = toeCurl(ankle?.pitch, ankle?.float);
    toe.rotation.x = -bent;
    const q = vec();
    for (const panel of panels) {
      const { attr, inv, ids, part } = panel;
      if (!part.visible || !part.parent?.visible || panel.prior === bent) continue;
      panel.prior = bent;
      for (const [i, p, k] of ids) {
        const a = toe.rotation.x * k,
          c = Math.cos(a),
          r = Math.sin(a);
        q.set(p.x, 4 + (p.y - 4) * c - (p.z - 60) * r, 60 + (p.y - 4) * r + (p.z - 60) * c).applyMatrix4(inv);
        attr.setXYZ(i, q.x, q.y, q.z);
      }
      attr.needsUpdate = true;
    }
  };
}
function rotateKey(node, key) {
  if (!key) return;
  const [yaw, pitch, bank, x, z] = key.v,
    w = key.w;
  node.rotateY(yaw * DEG * w);
  node.rotateX(pitch * DEG * w);
  node.rotateZ(bank * DEG * w);
  node.position.x += x * w;
  node.position.z += z * w;
}
export function installRig(model, props) {
  const old = model.update;
  const { root, spine, upper, neck, pivot } = model;
  const ribs = bone(spine, 'Thoracic', 0, 74, 0);
  ribs.add(upper);
  upper.position.y = 74;
  const arms = [armature(upper, model.arms.right, -1), armature(upper, model.arms.left, 1)];
  arms.forEach((a, i) => sewGrip(a, i ? 1 : -1));
  sewSupport(arms[0]);
  const toes = model.legs.bones.map((o, i) => toeRig(o, i ? 1 : -1));
  const state = {
    frame: root.getObjectByName('Frame_R'),
    grip: { '-1': vec(18, -76, 26), 1: vec(-18, -76, 26) },
    targets: {},
  };
  model.control = state;
  model.update = (input, view = {}) => {
    const keys = spanKeys(view.pins, input.clock || 0);
    const p = { ...input };
    const c =
      p.contact ||
      (p.mime?.name === 'typing' && view.lockDesk !== false && !p.gait
        ? { id: 'typing', t: p.mime.at, d: 2.75, amount: p.mime.amount ?? 1 }
        : null);
    const drive = view.drive ?? 0.75;
    const w = c?.w || 0;
    state.routeZ = p.route?.z || 0;
    state.cup = null;
    state.keys = keys;
    state.targets = {};
    state.contact = c;
    if (c?.fixation) {
      const [x, y] = c.fixation;
      p.ParamEyeBallX = mix(p.ParamEyeBallX, x, c.gaze);
      p.ParamEyeBallY = mix(p.ParamEyeBallY, y, c.gaze);
      p.focusNear = 0.82 * c.gaze;
      const tighten = (c.id === 'timepiece' ? 0.108 : 0.049) * c.focus;
      const pulse = (c.id === 'timepiece' ? 0.79 : c.id === 'lapels' ? 0.62 : 0) * bell(c.t - 0.24, 0.065);
      const open = clamp(1 - tighten - pulse);
      p.ParamEyeLOpen *= open;
      p.ParamEyeROpen *= open;
      if (c.id === 'timepiece') p.micro = { ...p.micro, brows: [-0.39 * c.focus, 0.23 * c.focus] };
    }
    pinsForFeet(p, keys, c);
    // All cloth responses are sampled from the same finite history as the
    // pose, so they agree on a reverse seek. Soft knits settle later.
    const softness = model.pack.outfit?.softness ?? 1;
    const chest = keys.Chest;
    const tilt = chest ? chest.v[1] * chest.w * DEG : 0;
    const yaw = chest ? chest.v[0] * chest.w * DEG : 0;
    const waist = (p.ParamBodyAngleX || 0) * 0.019 + yaw;
    const forward = (p.ParamBodyAngleY || 0) * 0.0095 + tilt;
    const shrug = Math.max(p.ParamShoulderLiftR || 0, p.ParamShoulderLiftL || 0);
    p.drape = { turn: -waist * 0.68, lean: Math.max(0, forward) * 0.85 };
    p.follow = {
      crownX: 0,
      crownY: 0,
      fringeX: 0,
      fringeY: 0,
      ...p.follow,
      hem: (p.follow?.hem || 0) * softness,
      lift: (p.follow?.lift || 0) * softness + 5.2 * shrug + 6 * Math.abs(forward),
    };
    upper.position.set(0, 74, 0);
    upper.quaternion.identity();
    pivot.position.set(0, 66, 0);
    ribs.quaternion.identity();
    old(p);
    // The chest and pelvis counter-turn. The additional thoracic bend is
    // continuous across a hold and settles when the action releases.
    const lift = (p.ParamShoulderLiftR || 0) - (p.ParamShoulderLiftL || 0);
    const entry = p.gait?.twist || 0;
    const wind = drive * (0.028 * lift + 0.18 * entry + 0.0022 * (p.ParamBodyAngleX || 0));
    const bend = drive * (0.017 * w + 0.12 * (p.gait?.lean || 0) + 0.0016 * (p.ParamBodyAngleY || 0));
    const spineQ = spine.quaternion.clone();
    spine.quaternion.identity().slerp(spineQ, 0.69);
    ribs.quaternion.copy(spine.quaternion).invert().multiply(spineQ);
    ribs.rotateY(wind);
    ribs.rotateX(bend);
    ribs.rotateZ(lift * drive * 0.016);
    upper.rotateX(0.013 * drive * (p.ParamBreath || 0));
    neck.rotateY(-wind * 0.49);
    neck.rotateX(-bend * 0.55);
    rotateKey(upper, keys.Chest);
    rotateKey(pivot, keys.Head);
    toes.forEach((fn, i) => fn((p.gait || p.support)?.feet?.[i]));
    for (const [i, a] of arms.entries()) {
      const s = i ? 1 : -1,
        side = i ? 'L' : 'R';
      const sh = keys['Shoulder_' + side],
        lift = clamp(p['ParamShoulderLift' + side] || 0);
      a.shoulder.position.sub(a.clavicle.position);
      a.clavicle.rotation.set(0.055 * lift * drive, -s * 0.11 * lift * drive, s * 0.145 * lift * drive, 'YXZ');
      if (sh) {
        a.shoulder.position.addScaledVector(vec(...sh.v.slice(0, 3)), sh.w);
        a.clavicle.rotateY(sh.v[3] * DEG * sh.w);
        a.clavicle.rotateZ(sh.v[4] * DEG * sh.w);
      }
    }
    const specs = model.face.glasses;
    seatFrames(specs, c);
    root.updateMatrixWorld(true);
    for (const [i, a] of arms.entries()) {
      const s = i ? 1 : -1,
        key = i ? 'Wrist_L' : 'Wrist_R';
      const pin = keys[key];
      const target = c ? goal(model, s, c, state) : null;
      if (target) {
        reach(a, s, target);
        state.targets[key] = target;
      }
      if (pin) {
        const [x, y, z, guide, turn] = pin.v;
        const wrist = upper.worldToLocal(vec(x, y, z));
        const rot = upper
          .getWorldQuaternion(new T.Quaternion())
          .invert()
          .multiply(a.wrist.getWorldQuaternion(new T.Quaternion()));
        rot.multiply(new T.Quaternion().setFromAxisAngle(down, turn * DEG));
        const origin = upper.worldToLocal(a.arm.getWorldPosition(vec()));
        const pole = upper.worldToLocal(a.elbow.getWorldPosition(vec())).sub(origin);
        const axis = upper.worldToLocal(a.wrist.getWorldPosition(vec())).sub(origin).normalize();
        pole.projectOnPlane(axis);
        if (pole.lengthSq() < 0.01) pole.set(s * 0.65, -0.18, -1);
        const aim = wrist.clone().sub(origin).normalize();
        pole.normalize().applyQuaternion(new T.Quaternion().setFromUnitVectors(axis, aim));
        pole.applyAxisAngle(aim, guide * DEG * s);
        const next = { wrist, rot, weight: pin.w, elbow: pole.toArray(), flex: 64, pin: true };
        reach(a, s, next);
        state.targets[key] = next;
      }
      const q = a.wrist.quaternion;
      a.twist.rotation.y = clamp(2 * Math.atan2(q.y, q.w) * 0.39, -0.39, 0.39);
    }
    props?.(state);
    root.updateMatrixWorld(true);
  };
  return state;
}
