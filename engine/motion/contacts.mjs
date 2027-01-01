import * as T from 'three';
import { vec, clamp, mix, bell, ramp, DEG } from './shape.mjs';
import { hold } from './layers.mjs';
import { signPose } from './signs.mjs';

// Gestures that end on the body or on a prop, so the hand is placed by a goal
// rather than by joint angles. Index 3 is the frame used for thumbnails.
// `needs` names something the character must have; see `offered` below.
export const interactions = {
  timepiece: ['看手表', '抬左腕，翻转表盘，视线落到表面再回正', 2.52, 1.33],
  adjust: ['推眼镜', '右手食指轻托镜框外缘，镜框随手指上移', 2.59, 1.31],
  lapels: ['理衣领', '双手先后贴上翻领，向外抚平后松手', 2.64, 1.34],
  chinRest: ['托下巴', '手背轻触下巴，低头思考', 3.08, 1.54],
  pocket: ['插兜', '身体压向一侧，右手滑入外套口袋', 3.42, 1.76],
  folded: ['抱臂', '左臂托底，右臂交叠，肩膀略微向前', 3.68, 1.93],
  sip: ['喝咖啡', '握杯抬到唇边，略微仰头，再把杯子放下', 3.94, 2.01],
  deskKeys: ['坐姿打字', '沉髋落座，双手停在固定桌面，交替敲键', 4.34, 2.22],
};
export const activeInteraction = (n) => Object.hasOwn(interactions, n);
const needs = { timepiece: 'watch', adjust: 'glasses', lapels: 'collar', pocket: 'pocket' };
// Leave out what this character cannot do: no glasses, nothing to push up.
export const offered = (name, has) => !needs[name] || has.includes(needs[name]);

export function intent(p, id, t, amount = 1) {
  const d = interactions[id][2];
  const out = { ...p };
  if (t <= 0 || t >= d || amount <= 0) return out;
  const w = amount * hold(t, 0.055, 0.87, d - 0.88, d - 0.035);
  const focus = amount * hold(t, 0.22, 0.96, d - 0.84, d - 0.19);
  const gaze = amount * hold(t, 0.14, 0.58, d - 0.76, d - 0.36);
  const shoulder = amount * hold(t, 0.01, 0.72, d - 0.95, d - 0.07);
  const shift = (key, offset) => {
    out[key] = (p[key] || 0) + offset;
  };
  let fixation = null;
  const aim = (pitch, yaw, gx, gy) => {
    fixation = [gx, gy];
    shift('ParamAngleY', pitch * focus);
    shift('ParamNeckTurn', yaw * focus);
    out.ParamEyeBallX = mix(p.ParamEyeBallX, gx, gaze);
    out.ParamEyeBallY = mix(p.ParamEyeBallY, gy, gaze);
    out.focusNear = gaze * 0.72;
  };
  const lift = (s, r, open, turn, shrug) => {
    const a = (id, value) => {
      const key = 'Param' + id + s;
      out[key] = mix(p[key], value, w);
    };
    a('Gesture', r);
    a('ArmOpen', open);
    a('Wrist', turn);
    shift('ParamShoulderLift' + s, shoulder * shrug);
    shift('ParamCloth' + s, 0.26 * shoulder);
    out['armMask' + s] = w;
  };
  if (id === 'timepiece') {
    lift('L', 0.89, -0.49, 0.62, 0.19);
    aim(-26, 0.179, 0.035, -0.98);
    shift('ParamBodyAngleX', 2.42 * w);
    shift('ParamBodyAngleY', 5.12 * w);
    shift('ParamAngleZ', -3.7 * focus);
  } else if (id === 'adjust') {
    Object.assign(out, signPose(p, 'pointUp', (t * 2.18) / d, amount));
    aim(-6.2, -0.084, -0.21, -0.105);
    shift('ParamAngleZ', 2.7 * focus);
    shift('ParamBodyAngleX', -1.93 * w);
  } else if (id === 'lapels') {
    lift('R', 0.963, -0.112, -0.34, 0.195);
    lift('L', 0.962, -0.119, -0.31, 0.181);
    aim(-14.2, 0.044, 0.04, -0.68);
    shift('ParamBodyAngleY', 1.6 * w);
    shift('ParamBodyAngleZ', -0.88 * w);
  } else if (id === 'chinRest') {
    lift('R', 0.99, -0.45, 0.48, 0.2);
    aim(-8.3, 0.147, 0.42, 0.24);
    shift('ParamAngleZ', 6.4 * w);
  } else if (id === 'pocket') {
    lift('R', -0.51, -0.03, 0.2, 0.04);
    shift('ParamBodyAngleZ', -4.8 * w);
    shift('ParamBodyAngleX', -4 * w);
  } else if (id === 'folded') {
    lift('R', 0.64, -0.63, 0.3, 0.26);
    lift('L', 0.48, -0.65, 0.26, 0.22);
    aim(3, 0.04, 0, 0);
  } else if (id === 'sip') {
    lift('R', 1, -0.31, 0.07, 0.37);
    aim(-7, -0.14, -0.23, -0.44);
    shift('ParamAngleY', 15.3 * amount * hold(t, 1.4, 1.95, 2.26, 2.73));
  } else if (id === 'deskKeys') {
    Object.assign(out, signPose(p, 'typing', (2.75 * t) / d, amount));
    aim(-17.4, 0, 0, -0.6);
    shift('ParamBodyAngleY', 5.5 * w);
  }
  out.contact = { id, t, d, amount, w, focus, gaze, shoulder, fixation };
  return out;
}
// The frames rock about the tips of the temples. Keep the index pad under
// the hinge through the whole upward stroke, including the short overshoot.
export function seatFrames(specs, c) {
  const t = c?.t || 0;
  const dy =
    c?.id === 'adjust'
      ? c.amount * (-9.6 * hold(t, 0.035, 0.79, 0.969, 1.432) + 2.35 * bell(t - 1.44, 0.122))
      : 0;
  const a = -dy / 147;
  specs.rotation.x = a;
  specs.position.set(
    0,
    110 * (1 - Math.cos(a)) + 9 * Math.sin(a),
    9 * (1 - Math.cos(a)) - 110 * Math.sin(a) - 0.34 * dy
  );
  return dy;
}
export function tug(c, s) {
  if (c?.id !== 'lapels') return 0;
  const t = c.t - (s > 0 ? 0.085 : 0);
  return (
    c.amount * (hold(t, 0.845, 1.25, 1.377, 1.898) - 0.115 * bell(t - 1.86, 0.12)) * hold(t, 0.72, 0.9, 2, 2.25)
  );
}
const Y = vec(0, -1, 0);
export function palm(s, fingers, inner) {
  const y = vec(...fingers)
    .normalize()
    .negate();
  const x = vec(...inner)
    .projectOnPlane(y)
    .normalize()
    .multiplyScalar(-s);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, vec().crossVectors(x, y)));
}
const blend = (a, b, w) => a.clone().lerp(b, w);
const v = (x, y, z) => vec(x, y - 488, z);
export function goal(model, s, c, ctx) {
  const R = s < 0,
    { id, t, w, d, amount } = c;
  const side = R ? 'R' : 'L';
  const chest = model.upper;
  const relative = (node, off) => chest.worldToLocal(node.localToWorld(off));
  const at = (wrist, rot, shape, elbow, weight = w) => ({ wrist, rot, shape, elbow, weight });
  const sway = (t, land, leave) => hold(t, 0.015, land, leave, d - 0.015);
  if (id === 'timepiece' && !R) {
    const turn = hold(t, 0.26, 0.97, 1.68, 2.38),
      tilt = bell(t - 1.22, 0.34);
    const pos = v(101 - 83 * turn, 404 + 85 * turn + 5 * tilt, 124 + 26 * turn);
    const normal = vec(0.21, 0.98, 0.55 - 0.115 * tilt);
    const rot = palm(s, [-0.93, 0.25 + 0.072 * tilt, 0.24], [0.05, -1, -0.26]);
    const result = at(pos, rot, { Loose: 0.85, Cradle: 0.14 }, [0.81, -0.88, -0.58]);
    result.dial = normal;
    return result;
  }
  if (id === 'adjust' && R && ctx.frame) {
    const lock = hold(t, 0.371, 0.875, 1.652, 2.158);
    const roll = hold(t, 0.38, 1.06, 1.459, 2.23);
    const angle = 0.67;
    const rot = palm(s, [0.245 + 0.105 * roll, 1, 0.642 - 0.072 * roll], [1, 0, -0.77]);
    // Fit the soft radius of the posed index pad to the lower outside
    // quadrant of the actual tilted, elliptical rim. The tangent rotates
    // with the frame while the other three fingers turn into the palm.
    const co = Math.cos(angle),
      si = Math.sin(angle);
    const { r = 44.8, tall = 0.961, wire = 1.83 } = ctx.frame.userData;
    const onFrame = vec(-r * co, -r * tall * si, 0);
    const surface = vec(-co, -si / tall, 0)
      .normalize()
      .multiplyScalar(0.73);
    surface.z = 0.68345;
    const contact = relative(ctx.frame, onFrame.clone().addScaledVector(surface, wire));
    const normal = contact.clone().sub(relative(ctx.frame, onFrame)).normalize();
    const tip = vec(10.55, -80.78, 24.28).addScaledVector(normal.applyQuaternion(rot.clone().invert()), -7.01);
    const target = contact.clone().sub(tip.clone().applyQuaternion(rot));
    const pos = blend(v(-159, 472, 108), target, lock);
    pos.x -= 7.5 * Math.sin(Math.PI * lock);
    pos.z += 11 * Math.sin(Math.PI * lock);
    const support = hold(t, 0.49, 0.797, 1.73, 2.088);
    const shape = { SupportRim: support, Loose: 0.67 * (1 - support) };
    return { ...at(pos, rot, shape, [-0.31, -1, -0.2], amount * sway(t, 0.792, 1.798)), contact, tip };
  }
  if (id === 'lapels') {
    const m = t - (R ? 0 : 0.085),
      pull = tug(c, s),
      holdPoint = hold(m, 0.43, 0.85, 1.65, 2.02);
    const pinch = hold(m, 0.68, 0.98, 1.49, 1.8);
    const rot = palm(s, [-s * 0.48, 0.86, 0.01], [s * 0.1, -0.06, -1]);
    const tip = ctx.grip[s];
    const target = vec(s * (44 + 7 * pull), 46 + 4.6 * pull, 74 + 4.7 * pull);
    const pos = blend(v(s * 115, 412, 117), target.clone().sub(tip.clone().applyQuaternion(rot)), holdPoint);
    return {
      ...at(
        pos,
        rot,
        { Pinch: 0.82 * pinch, Loose: 0.52 * (1 - pinch) },
        [s * 0.77, -0.99, -0.366],
        amount * hold(m, 0.04, 0.811, 1.73, 2.535)
      ),
      contact: target,
      tip,
    };
  }
  if (id === 'chinRest' && R) {
    const rot = palm(s, [0.93, 0.28, -0.2], [0.115, -0.18, -1]);
    const pos = relative(model.head, vec(-9, -25, 112)).sub(vec(0, -56, 8).applyQuaternion(rot));
    return at(pos, rot, { Loose: 0.4, Cradle: 0.65 }, [-0.52, -1, -0.6]);
  }
  if (id === 'folded') {
    const m = t - (R ? 0.2 : 0),
      fold = hold(m, 0.06, 1.03, 2.36, 3.4);
    // Swing round the chest on the way, with the right hand passing outside.
    const round = 4 * fold * (1 - fold);
    return at(
      R ? v(-29 - 29 * round, 482, 171 + 20 * round) : v(-16 + 12 * round, 481, 125 + 9 * round),
      palm(s, [-s, 0.21, -0.45], [0, -0.5, -0.83]),
      { Loose: 0.71 },
      R ? [-1.46, -1.27, 1.84] : [1.31, -1.02, 1.08],
      amount * fold
    );
  }
  if (id === 'pocket' && R) {
    const u = hold(t, 0.82, 1.24, 2.22, 2.725);
    return at(
      v(-79 + 5 * u, 408 - 42 * u, 83 - 32 * u),
      palm(s, [0.34, -1, -0.28], [0.61, 0.04, -0.6]),
      { Loose: 0.67 },
      [-1, 0.2, -0.5]
    );
  }
  if (id === 'sip' && R) {
    const land = hold(t, 0.82, 1.67, 2.35, 3.125),
      tip = hold(t, 1.5, 2, 2.24, 2.66);
    const mouth = relative(model.head, vec(0, 43, 146));
    const centre = blend(v(-119, 451, 159), mouth.clone().add(vec(-11, -29 + 9 * tip, 36)), land);
    const rot = palm(s, [0.25, 0.93, 0.28], [1, -0.1, -0.03]);
    const wrist = centre.clone().add(vec(-52, -45, -8));
    ctx.cup = { centre, tip, scale: amount * hold(t, 0.05, 0.48, d - 0.48, d - 0.05) };
    return at(wrist, rot, { Cradle: 0.93, Loose: 0.06 }, [-0.97, -1, -0.2]);
  }
  if (id === 'deskKeys' || id === 'typing') {
    const sitting = id === 'deskKeys',
      rest = sitting ? 373 : 454;
    const key = Math.sin((t - 0.48) * Math.PI * 4.54) * s;
    const world = vec(s * (89 + 3.5 * Math.sin(t * 4.1 + s)), rest + key * 5, 141 + key * 2 + ctx.routeZ);
    const q = palm(s, [-s * 0.29, -0.15 + 0.092 * key, 1], [0, -1, -0.06]);
    const active = sitting
      ? amount * hold(t, 0.05, 0.9, d - 0.9, d - 0.05)
      : amount * hold(t, 0.09, 0.835, d - 0.745, d - 0.035);
    return at(
      chest.worldToLocal(world),
      chest.getWorldQuaternion(new T.Quaternion()).invert().multiply(q),
      { Loose: 0.55 + 0.19 * key, Cradle: 0.25 - 0.14 * key },
      [s * 0.66, -1, -0.21],
      active
    );
  }
  return null;
}

// A two-link solution with a separate elbow guide. Angles are relative to
// the moving thorax. There is no previous-frame quaternion state.
export function reach(a, s, target) {
  const w = clamp(target.weight);
  if (w <= 0) return;
  const shoulder = a.arm.position.clone();
  a.shoulder.localToWorld(shoulder);
  a.chest.worldToLocal(shoulder);
  const U = a.elbow.position.length(),
    L = a.wrist.position.length();
  const dir = target.wrist.clone().sub(shoulder);
  const dist = clamp(dir.length(), Math.abs(U - L) + 4, U + L - (target.pin ? 0.00001 : 1.45));
  if (dir.lengthSq() < 1e-7) dir.copy(Y);
  dir.normalize();
  const pole = vec(...target.elbow).projectOnPlane(dir);
  if (pole.lengthSq() < 0.001) pole.set(0, 0, 1).projectOnPlane(dir);
  pole.normalize();
  const along = (U * U - L * L + dist * dist) / (2 * dist);
  const hi = dir
    .clone()
    .multiplyScalar(along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, U * U - along ** 2)));
  const low = dir.clone().multiplyScalar(dist).sub(hi).normalize();
  const shoulderQ = a.chest
    .getWorldQuaternion(new T.Quaternion())
    .invert()
    .multiply(a.shoulder.getWorldQuaternion(new T.Quaternion()));
  const upper = shoulderQ.invert().multiply(new T.Quaternion().setFromUnitVectors(Y, hi.normalize()));
  const fingers = Y.clone().applyQuaternion(target.rot);
  const lower = new T.Quaternion().setFromUnitVectors(fingers, low).multiply(target.rot);
  if (target.dial) {
    const x = target.dial.clone().projectOnPlane(low).normalize(),
      y = low.clone().negate();
    lower.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, vec().crossVectors(x, y)));
  }
  const flex = lower.clone().invert().multiply(target.rot);
  const theta = flex.angleTo(new T.Quaternion());
  const limit = (target.flex ?? 57) * DEG;
  if (theta > limit) flex.identity().slerp(lower.clone().invert().multiply(target.rot), limit / theta);
  const hiWorld = a.shoulder
    .getWorldQuaternion(new T.Quaternion())
    .premultiply(a.chest.getWorldQuaternion(new T.Quaternion()).invert())
    .multiply(upper);
  if (target.pin) {
    const space = a.chest.getWorldQuaternion(new T.Quaternion()).invert();
    const existing = space.clone().multiply(a.elbow.getWorldQuaternion(new T.Quaternion()));
    const original = space.clone().multiply(a.arm.getWorldQuaternion(new T.Quaternion()));
    const keepRoll = (q, dir) =>
      q.premultiply(new T.Quaternion().setFromUnitVectors(Y.clone().applyQuaternion(q), dir));
    keepRoll(existing, low);
    keepRoll(original, hi);
    if (existing.angleTo(target.rot) <= limit) {
      lower.copy(existing);
      flex.copy(lower).invert().multiply(target.rot);
    }
    hiWorld.copy(original);
    upper
      .copy(a.shoulder.getWorldQuaternion(new T.Quaternion()).premultiply(space))
      .invert()
      .multiply(original);
  }
  const lo = hiWorld.clone().invert().multiply(lower);
  a.arm.quaternion.slerp(upper, w);
  a.elbow.quaternion.slerp(lo, w);
  a.wrist.quaternion.slerp(flex, w);
  if (target.shape)
    for (const [name, i] of Object.entries(a.hand.morphTargetDictionary))
      a.hand.morphTargetInfluences[i] = mix(a.hand.morphTargetInfluences[i], target.shape[name] || 0, w);
  a.roll.quaternion.identity().slerp(a.elbow.quaternion, 0.893);
  a.roll.position.set(0, -14, 0).applyQuaternion(a.roll.quaternion);
  a.roll.position.y -= U;
  const ease = ramp(1 - Math.abs(a.elbow.quaternion.w), 0.012, 0.43),
    cap = ramp(1 - Math.abs(a.arm.quaternion.w), 0.03, 0.38);
  for (const panel of a.panels)
    if (panel.morphTargetInfluences) {
      panel.morphTargetInfluences[0] = ease;
      panel.morphTargetInfluences[1] = cap;
    }
  a.arm.updateWorldMatrix(true, true);
}
