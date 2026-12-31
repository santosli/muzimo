import * as T from 'three';
import { clamp, ramp, bell, sin, vec, TAU, DEG } from './shape.mjs';
import { hold } from './layers.mjs';

// Landmark = time of contact or the strongest beat, in seconds after entry.
// Every action has its own anticipation, stroke and recovery on one lane.
export const signs = {
  pointUp: ['点题', '举起食指，停一拍，再把手收回胸前', 2.18, 0.86],
  present: ['托举', '单手翻掌，托起一个想法', 2.66, 1.13],
  openOut: ['摊手', '双手先后打开，掌心朝上，自然放回', 2.38, 1.03],
  measure: ['比大小', '掌心相对，拉开距离再收拢', 2.82, 1.35],
  pick: ['轻捏', '拇指和食指靠拢，演示一小点', 2.28, 1.09],
  press: ['按压', '看向左掌，右手食指向下按，抬起后展示结果', 4.12, 1.36],
  squeeze: ['捏开', '双手拢成圆形，捏紧后分开，再向上翻掌', 4, 1.08],
  typing: ['打字', '两手落到键盘高度，交替敲几下', 2.75, 1.29],
};

// Point, normal and wrist target are expressed in the chest frame; the
// torso remains free to lean. Handedness is supplied by the bind pose.
function target(m, s) {
  const R = s < 0,
    t = m.at,
    n = m.name;
  const hand = (x, y, z, f, p, shapes, pole = 0.49) => ({
    wrist: vec(s * x, y - 488, z),
    fingers: vec(...f).normalize(),
    palm: vec(...p).normalize(),
    shapes,
    pole,
  });
  if (n === 'pointUp') {
    const beat = bell(t - 0.86, 0.173),
      reach = ramp(t, 0.67, 1.48);
    return hand(
      180 - 5 * beat - 5 * reach,
      533 + 10 * beat - 12 * reach,
      123 + 13 * reach,
      [0.064 + 0.035 * beat, 1, 0.067 + 0.136 * reach],
      [0.78, -0.154, 0.674],
      { Point: 1 },
      0.86
    );
  }
  if (n === 'present') {
    const arc = ramp(t, 0.54, 1.7);
    return hand(
      112 + 48 * arc,
      450 + 24 * bell(t - 1.13, 0.41),
      154 - 17 * arc,
      [0.07 - 0.42 * arc, 0.14 + 0.09 * arc, 1],
      [0.24, 1, 0.03],
      { Loose: 0.66, OpenPalm: 0.31 },
      0.63
    );
  }
  if (n === 'openOut') {
    const w = ramp(t, 0.31 + (R ? 0 : 0.094), 1.16),
      settle = ramp(t, 1.04, 1.83);
    return hand(
      109 + 57 * w,
      452 + 17 * w - 13 * settle + (R ? 6 : -6),
      151 - 19 * w,
      [s * (-0.28 + 0.8 * w), 0.25 - 0.15 * settle, 1],
      [-s * 0.19, 1, 0.22],
      { OpenPalm: 0.69, Loose: 0.28 },
      0.67
    );
  }
  if (n === 'measure') {
    const width = hold(t, 0.7, 1.35, 1.63, 2.41);
    return hand(
      80 + 84 * width,
      464 + 18 * width + (R ? 1 : -5),
      155 - 14 * width,
      [s * (0.12 * width - 0.19), 0.4 + 0.07 * width, 1],
      [-s, 0.09, 0.04],
      { Loose: 0.6, OpenPalm: 0.35 },
      0.68
    );
  }
  if (n === 'pick') {
    const pinch = hold(t, 0.76, 1.09, 1.44, 1.93);
    return hand(
      177 - 8 * pinch,
      510 + 17 * pinch,
      136 + 6 * pinch,
      [0.69, 0.83, 0.4],
      [0.42, -0.67, 0.77],
      { Pinch: pinch, Loose: 0.64 * (1 - pinch) },
      0.87
    );
  }
  if (n === 'press') {
    const push = hold(t, 1.072, 1.36, 1.47, 1.88);
    const bounce = bell(t - 1.78, 0.18),
      free = ramp(t, 1.57, 2.61);
    const flow = hold(t, 2.52, 3.33, 3.55, 4.11);
    if (!R)
      return hand(
        65 - 8 * push + 19 * free,
        428 - 8 * push + 19 * free - 20 * flow,
        137 + 9 * free,
        [-0.96, 0.12 - 0.12 * flow, 0.69],
        [-0.04, 1, 0.14],
        { Cradle: 0.67 * (1 - free), Loose: 0.82 * free },
        0.54
      );
    const pose = hand(
      70 - 14 * push + 69 * free,
      556 - 31 * push + 6 * bounce - 85 * free - 28 * flow,
      146 + 11 * push - 9 * free,
      [0.97 - free * 0.6, -0.45 - 0.26 * push + 0.5 * free, 0.57 + 0.39 * free],
      [0.03, -1, 0.34],
      { Point: 1 - free, Loose: 0.83 * free },
      0.92
    );
    // Rotate about the finger axis, never through it. Linear interpolation
    // of nearly opposed normals would flip the wrist at the mid-point.
    pose.palm.applyAxisAngle(pose.fingers, free * 2.23);
    return pose;
  }
  if (n === 'squeeze') {
    const close = hold(t, 0.723, 1.08, 1.205, 1.59),
      open = ramp(t, 1.267, 1.883);
    const display = hold(t, 1.52, 2.21, 3.36, 3.86),
      drip = bell(t - 3.28, 0.273);
    return hand(
      96 - 29 * close + 38 * open - 25 * drip,
      469 + 17 * close + 31 * display - 11 * drip + (R ? 4 : -4),
      147 + 8 * close - 10 * open,
      [-s * (0.34 + 0.1 * close), 0.36 - 0.245 * open - 0.036 * drip, 1],
      [-s * (1 - 0.67 * open), 0.055 + 0.96 * open, 0.14],
      { Cradle: (0.51 + 0.48 * close) * (1 - open), Loose: 0.29 * open, OpenPalm: 0.71 * open },
      0.52
    );
  }
  if (n === 'typing') {
    const beat = sin(TAU * (t - 0.48) * 2.27) * s,
      w = hold(t, 0.55, 0.79, 1.87, 2.25);
    const key = w * beat;
    return hand(
      89 + 6 * sin(t * 4.1 + s),
      454 + 6 * key,
      134 + 4 * key,
      [-s * 0.42, 0.04 + 0.14 * key, 1],
      [-s * 0.12, -1, 0.02],
      { Loose: 0.5 + 0.27 * key, Cradle: 0.24 - 0.21 * key },
      0.61
    );
  }
}

export function signPose(p, name, at, amount = 1) {
  const duration = signs[name][2];
  if (at <= 0 || at >= duration || amount <= 0) return { ...p };
  const out = { ...p, mime: { name, at, amount } };
  for (const s of [-1, 1]) {
    const w = extent(out.mime, s, 0.09);
    if (!w) continue;
    const id = s < 0 ? 'R' : 'L';
    out['ParamShoulderLift' + id] +=
      w * ({ pointUp: 0.29, press: s < 0 ? 0.31 : 0.075, pick: 0.27, squeeze: 0.132 }[name] ?? 0.086);
    out['ParamCloth' + id] += w * 0.22;
  }
  return out;
}
function extent(m, s, lead = 0) {
  const { at: t, name: n, amount } = m;
  if (s > 0 && ['present', 'pointUp', 'pick'].includes(n)) return 0;
  const d = signs[n][2],
    enter = n === 'press' ? (s < 0 ? 0.94 : 0.61) : n === 'squeeze' ? 0.68 : 0.74;
  const delay = n === 'press' && s < 0 ? 0.104 : s > 0 && n !== 'press' ? 0.049 : 0;
  const exit = n === 'press' && s < 0 ? 0.95 : n === 'squeeze' ? 0.465 : 0.73;
  return clamp(amount) * hold(t, delay, enter + delay - lead, d - exit - lead + delay * 0.44, d - 0.025);
}

// Analytic two-bone IK, independent of frame history. Pole is projected
// lateral and down. Place the elbow first, then distribute forearm roll so
// the wrist only supplies flexion, capped below the validated 55° limit.
export function solveSign(m, s, shoulder, arm, angle, fore, relative, hand, upper, lower) {
  const weight = m ? extent(m, s) : 0;
  if (!weight) return;
  const a = target(m, s);
  const origin = shoulder.position.clone().add(arm.position);
  const dir = a.wrist.clone().sub(origin);
  const d = clamp(dir.length(), Math.abs(upper - lower) + 2, upper + lower - 3);
  dir.normalize();
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const perpendicular = Math.sqrt(Math.max(0, upper * upper - along * along));
  const pole = vec(s * a.pole, -1, -0.21)
    .projectOnPlane(dir)
    .normalize();
  const elbow = dir.clone().multiplyScalar(along).addScaledVector(pole, perpendicular);
  const low = dir.clone().multiplyScalar(d).sub(elbow).normalize();
  const aim = new T.Quaternion().setFromUnitVectors(vec(0, -1, 0), elbow.normalize());
  const f = a.fingers,
    y = f.clone().negate();
  const x = a.palm.projectOnPlane(f).normalize().multiplyScalar(-s);
  const z = vec().crossVectors(x, y);
  const absolute = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const forearm = new T.Quaternion().setFromUnitVectors(f, low).multiply(absolute);
  const flex = forearm.clone().invert().multiply(absolute);
  const maxFlex = 50 * DEG,
    theta = flex.angleTo(new T.Quaternion());
  if (theta > maxFlex) flex.identity().slerp(forearm.clone().invert().multiply(absolute), maxFlex / theta);
  angle.slerp(aim, weight);
  fore.slerp(forearm, weight);
  relative.slerp(flex, weight);
  for (const [name, v] of Object.entries(a.shapes))
    hand.morphTargetInfluences[hand.morphTargetDictionary[name]] = v * weight * (m.shape ?? 1);
}
