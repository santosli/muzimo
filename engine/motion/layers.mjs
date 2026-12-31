import { ramp, mix, sin, TAU } from './shape.mjs';
import { fullBody } from './locomotion.mjs';

// A clip owns one editing lane. Secondary motion in adjacent joints is
// still allowed unless the user has explicitly keyed that other lane.
export const lanes = [
  { name: 'travel', title: '步伐', color: '#347c80' },
  { name: 'arms', title: '手势', color: '#8755a0' },
  { name: 'head', title: '头部', color: '#b5653a' },
  { name: 'eyes', title: '眼睛', color: '#526ead' },
];
export const lane = (name) =>
  fullBody(name)
    ? 0
    : name === 'nod' || name === 'shake' || name === 'bow'
      ? 2
      : name === 'blink' || name === 'wink'
        ? 3
        : 1;
export const overlaps = (a, b, duration) =>
  lane(a.name) === lane(b.name) &&
  a.time + duration(a.name) > b.time + 1e-5 &&
  b.time + duration(b.name) > a.time + 1e-5;
export const byTime = (a, b) => a.time - b.time || lane(a.name) - lane(b.name);

export const accents = {
  bow: ['垂首', '视线先移开，低下头，再看向前方', 2.5],
  wave: ['招手', '掌心向外，右手挥动两次', 2.48],
  heart: ['抚心', '缓缓抬手，停在心口', 3.24],
  reach: ['伸手', '向前递出手掌，慢慢收回', 3.18],
};

export const hold = (t, a, b, c, d) => ramp(t, a, b) * ramp(t, d, c);
export function accent(p, kind, t, amount) {
  const duration = accents[kind][2];
  const out = { ...p };
  if (t <= 0 || t >= duration) return out;
  if (kind === 'bow') {
    const dip = amount * hold(t, 0.12, 1.08, 1.43, 2.49);
    const eyes = amount * hold(t, 0.02, 0.46, 1.34, 1.92);
    out.ParamAngleY = mix(p.ParamAngleY, -15.45, dip);
    out.ParamBodyAngleY = mix(p.ParamBodyAngleY, 5.16, amount * hold(t, 0.24, 1.21, 1.48, 2.5));
    out.ParamEyeBallY = mix(p.ParamEyeBallY, -0.217, eyes);
    out.ParamHairFront -= 0.083 * dip;
    return out;
  }
  if (kind === 'wave') {
    // The shoulder prepares first. The elbow leads the lift. Once the
    // palm is vertical the forearm sweeps, with a smaller delayed wrist.
    const up = hold(t, 0.035, 0.76, 1.77, 2.465);
    const turn = hold(t, 0.25, 0.794, 1.806, 2.28);
    const wave = (z) => hold(z, 0.61, 0.87, 1.71, 1.99) * sin(TAU * ((z - 0.72) * 1.69 - 0.065));
    out.wave = {
      w: amount * hold(t, 0.04, 0.452, 2.002, 2.477),
      up,
      turn,
      palm: hold(t, 0.31, 0.828, 1.866, 2.33),
      sweep: wave(t),
      flick: wave(t - 0.058),
    };
    out.ParamShoulderLiftR = mix(
      p.ParamShoulderLiftR,
      0.58 + 0.04 * wave(t + 0.09),
      amount * hold(t, 0, 0.62, 1.82, 2.39)
    );
    out.ParamClothR = mix(p.ParamClothR, 0.73, amount * hold(t, 0.084, 0.7, 1.78, 2.45));
    out.ParamBodyAngleZ += amount * up * 1.64;
    out.ParamBodyAngleX += amount * up * 1.8;
    out.ParamAngleZ += amount * up * 3.1;
    return out;
  }
  const chest = kind === 'heart';
  const w = amount * hold(t, 0.042, 0.89, duration - 1.03, duration - 0.032);
  const elbow = amount * hold(t, 0.115, 1.035, duration - 1.12, duration - 0.014);
  out.armMaskR = amount * hold(t, 0, 0.633, duration - 0.667, duration);
  out.ParamGestureR = mix(p.ParamGestureR, chest ? 0.84 : 0.834, elbow);
  out.ParamArmOpenR = mix(p.ParamArmOpenR, chest ? -0.68 : 0.109, w);
  out.ParamWristR = mix(p.ParamWristR, chest ? 0.86 : 0.066, elbow);
  out.ParamShoulderLiftR += w * (chest ? 0.31 : 0.118);
  out.ParamClothR = mix(p.ParamClothR, chest ? 0.47 : 0.6, w);
  out.ParamBodyAngleX += w * (chest ? 1.36 : 3.4);
  out.ParamBodyAngleY += w * (chest ? 1.56 : 2.02);
  return out;
}

// Restore the explicit arm action after the sympathetic arm motion that
// a nod or wink would normally add. Speech always owns its own articulation.
export function protectLayers(base, out, key, active) {
  if (key > 1 && active[1]) {
    for (const field of ['Gesture', 'ArmOpen', 'Cloth', 'ShoulderLift', 'Wrist']) {
      for (const side of ['R', 'L']) {
        const id = 'Param' + field + side;
        out[id] = base[id];
      }
    }
  }
  if (key === 3 && (active[1] || active[2])) {
    return { ...base, ParamEyeROpen: out.ParamEyeROpen, ParamEyeLOpen: out.ParamEyeLOpen };
  }
  return out;
}
