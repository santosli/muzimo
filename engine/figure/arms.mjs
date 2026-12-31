// The arms: fixed lengths and one absolute frame per joint, so a gesture is
// the same for every figure. Sleeves are hung on by the outfit.
import * as T from 'three';
import { vec, joint, bone, mix, clamp, ramp, sideName } from '../motion/shape.mjs';
import { solveSign } from '../motion/signs.mjs';
import { makeHand } from './hand.mjs';

const upperLength = 100,
  lowerLength = 90;
const baseR = -0.62,
  baseL = -0.26;

// Relative rotations are computed from absolute limb frames. Each bone has
// a fixed length. The wrist can finish turning after the elbow has arrived.
const axis = (azimuth, pitch, swivel, abduct = 0) => {
  const q = new T.Quaternion().setFromEuler(new T.Euler(-pitch, azimuth, abduct, 'YXZ'));
  return q.multiply(new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), swivel));
};
function armPair(upper, skin, s, dress) {
  const side = sideName(s);
  const shoulder = bone(upper, 'Shoulder_' + side, s * 36, 38, 0);
  const arm = bone(shoulder, 'UpperArm_' + side, s * 50, -10, 0);
  const elbow = bone(arm, 'Elbow_' + side, 0, -upperLength, 0);
  const roll = joint(arm, 'Sleeve_Roll_' + side, 0, -upperLength + 1, 0);
  const lower = elbow;
  const wrist = bone(lower, 'Wrist_' + side, 0, -lowerLength, 0);
  const hand = makeHand(lower, wrist, s, skin);
  const panels = dress(arm, elbow, roll, s);
  function update(p) {
    const rest = s < 0 ? baseR : baseL;
    const reach = clamp((p['ParamGesture' + side] - rest) / (1 - rest));
    const spread = p['ParamArmOpen' + side],
      shrug = p['ParamShoulderLift' + side];
    const drape = p['ParamCloth' + side],
      turn = p['ParamWrist' + side];
    const salute = ramp(-spread, 0.01, 0.65);
    const host = clamp(p.ParamHost ?? 0);
    const open = clamp(spread);
    const talk = host * (1 - reach);
    const lift = clamp(reach + 0.18 * open + 0.32 * talk);
    shoulder.position.set(
      s * (36 - 3 * shrug + 1.5 * drape),
      38 + 21 * shrug + 3.3 * drape + 1.8 * reach,
      2 + 6.2 * lift
    );
    const ask = p.ParamAsk || 0,
      compare = p.ParamCompare || 0;
    const apart = clamp(ask + 0.88 * compare);
    const upperTwist = s * (0.023 * open - 0.06 * talk - 0.15 * salute);
    const angle = axis(
      upperTwist,
      0.062 + 0.64 * reach + 0.23 * talk + 0.094 * open - 0.126 * apart + 0.02 * salute,
      0,
      s * (0.406 + 0.163 * open - 0.054 * talk - 0.22 * salute + 0.1 * shrug + 0.166 * apart)
    );
    const gait = p.gait;
    const pump = gait?.arms[s < 0 ? 0 : 1];
    const swing = pump ? gait.w * (1 - (p['armMask' + side] || 0)) : 0;
    const wave = s < 0 ? p.wave : null;
    hand.morphTargetInfluences.fill(0);
    if (s < 0) hand.morphTargetInfluences[0] = wave ? wave.w * (0.16 + 0.84 * wave.palm) : 0;
    if (pump) angle.slerp(axis(0, pump.upper, 0, s * pump.spread), swing);
    if (wave)
      angle.slerp(axis(0, 0.43 + 1.071 * wave.up, 0, -0.539 - 0.533 * wave.up + 0.027 * wave.sweep), wave.w);

    const azimuth = -(s < 0 ? 0.432 : 0.32) * talk - 0.5 * reach + 0.082 * open;
    const plane = s * mix(mix(azimuth, 0.53, apart), -1.155, salute);
    const elevation =
      mix(0.235 + (s < 0 ? 1.481 : 1.154) * host, 2.236, reach) + 0.143 * open - 0.065 * shrug - 0.12 * apart;
    const torsion =
      s * mix(0.061 + (s < 0 ? 0.56 : 0.22) * talk + 0.7 * reach + 0.16 * open + 0.35 * apart, 0.25, salute);
    const spreadLow = s * (0.313 * (1 - clamp(reach * 1.25 + talk)) + 0.024 * open - 0.055 * salute);
    const fore = axis(plane, elevation, torsion, spreadLow);
    if (pump) fore.slerp(axis(-s * 0.045, pump.lower, s * pump.swivel, s * pump.side), swing);
    // During a seated greeting the hand starts above the desk. Carry that
    // height into the turn, keeping the original standing wave unchanged.
    if (wave)
      fore.slerp(
        axis(
          0,
          0.846 + 2.04 * wave.turn + 1.076 * host * (1 - wave.turn),
          0.185 + 1.38 * wave.turn,
          -0.384 + 0.159 * wave.sweep
        ),
        wave.w
      );
    const wristPlane = mix(-(s < 0 ? 1.09 : 0.789) * talk - 0.981 * reach + 0.052 * open, 1.06, apart);
    const handYaw = s * mix(wristPlane, -1.46, salute);
    const handPitch = mix(elevation - 0.37 * reach - 0.39 * turn - 0.143 * talk - 0.155 * apart, 1.97, salute);
    const handRoll =
      s * mix(0.08 + (s < 0 ? 0.68 : 0.212) * talk + 0.72 * reach + 0.09 * open + 0.57 * apart, 0.02, salute);
    const final = axis(
      handYaw,
      handPitch,
      handRoll,
      s * (0.064 * (1 - clamp(reach + talk)) - 0.05 * reach + 0.034 * turn)
    );
    if (pump) final.slerp(axis(-s * 0.064, pump.palm, s * (pump.swivel + 0.072), s * pump.side * 0.64), swing);
    // +X is the inside of the right palm, +Z its thumb. Supinate the
    // forearm through the lift, then rock the hand across the palm plane.
    if (wave)
      final.slerp(
        axis(
          0,
          0.764 + 2.237 * wave.palm + 1.163 * host * (1 - wave.palm),
          0.22 + 1.38 * wave.palm,
          -0.344 + 0.41 * wave.flick
        ),
        wave.w
      );
    wrist.quaternion.copy(fore).invert().multiply(final);
    solveSign(p.mime, s, shoulder, arm, angle, fore, wrist.quaternion, hand, upperLength, lowerLength);
    arm.quaternion.copy(angle);
    elbow.quaternion.copy(angle).invert().multiply(fore);
    const elbowEase = ramp(1 - Math.abs(elbow.quaternion.w), 0.012, 0.43);
    const capEase = ramp(1 - Math.abs(arm.quaternion.w), 0.03, 0.38);
    for (const panel of panels) {
      if (!panel.morphTargetInfluences) continue;
      panel.morphTargetInfluences[0] = elbowEase;
      panel.morphTargetInfluences[1] = capEase;
    }
    roll.quaternion.identity().slerp(elbow.quaternion, 0.893);
    roll.position.set(0, -14, 0).applyQuaternion(roll.quaternion);
    roll.position.y -= upperLength;
  }
  return { arm, shoulder, elbow, wrist, roll, lower, hand, panels, update };
}

export function makeArms(upper, skin, dress) {
  const arms = [-1, 1].map((s) => armPair(upper, skin, s, dress));
  function update(p) {
    for (const a of arms) a.update(p);
  }
  const rest = () =>
    update({
      ParamGestureR: baseR,
      ParamGestureL: baseL,
      ParamArmOpenR: 0,
      ParamArmOpenL: 0,
      ParamShoulderLiftR: 0,
      ParamShoulderLiftL: 0,
      ParamClothR: 0,
      ParamClothL: 0,
      ParamWristR: 0,
      ParamWristL: 0,
    });
  return { right: arms[0], left: arms[1], update, rest };
}
