import {
  pose,
  analyse,
  applyGesture as sampleGesture,
  cueLength,
  livePose,
  neutral,
} from './performance.mjs';
import { interactions, intent, activeInteraction } from './contacts.mjs';
import { signs, signPose } from './signs.mjs';
import { natural, presence } from './presence.mjs';
import { motionHistory } from './inertia.mjs';
import { clamp, ramp } from './shape.mjs';
import { gestures as acting } from './library.mjs';
import { steps, fullBody, locomotion } from './locomotion.mjs';
import { accents, accent, hold as layerHold, lane } from './layers.mjs';
export { pose, analyse, cueLength, livePose, neutral, fullBody };
export const gestures = {
  ...accents,
  ...acting,
  ...signs,
  ...interactions,
  walk: ['走路', '移重心，左右交替迈步，再并脚停下'],
  run: ['跑步', '起跑、腾空换脚、减速停稳'],
  jump: ['跳跃', '屈膝蓄力，向上跳起，双脚落地缓冲'],
};
export const gestureLength = (name) =>
  fullBody(name)
    ? steps[name].duration
    : (interactions[name]?.[2] ?? signs[name]?.[2] ?? accents[name]?.[2] ?? cueLength);
export { expressions, moods } from './library.mjs';

// An isolated gesture and a loop can be exported without a timeline.
export function applyGesture(p, kind, t, preview = false, amount = 1) {
  const acting =
    preview && Object.hasOwn(signs, kind)
      ? { acting: natural(), settings: { amount: 0.8, mood: p.ParamMood === 0 ? 'auto' : String(p.ParamMood) } }
      : null;
  const raw = (at) => {
    const frame = sampleAction(p, kind, at, preview, amount);
    if (acting) presence(frame, at, acting, null, true);
    return frame;
  };
  return motionHistory(raw(t), raw, Math.max(0, t));
}
export function cyclePose(p, name, t) {
  const raw = (at) => ({ ...p, gait: locomotion(name, at, true) });
  return motionHistory(raw(t), raw, t, true);
}
export function sampleAction(p, kind, t, preview = false, amount = 1) {
  if (fullBody(kind)) {
    const gait = locomotion(kind, t);
    if (!gait) return { ...p };
    const blinkAt = { walk: 1.04, run: 2.052, jump: 1.031 }[kind];
    const accent = preview
      ? (kind === 'jump' ? 0.35 : 1) *
        ramp(t, blinkAt - 0.086, blinkAt) *
        ramp(t, blinkAt + 0.134, blinkAt + 0.021)
      : 0;
    return {
      ...p,
      gait,
      ParamEyeLOpen: p.ParamEyeLOpen * (1 - accent),
      ParamEyeROpen: p.ParamEyeROpen * (1 - accent),
    };
  }
  if (activeInteraction(kind)) return intent(p, kind, t, amount);
  if (Object.hasOwn(signs, kind)) return signPose(p, kind, t, amount);
  if (Object.hasOwn(accents, kind)) return accent(p, kind, t, amount);
  // The gesture sampler only blends scalar controls. Keep transforms
  // from earlier lanes opaque during fractional-strength transitions.
  const v = sampleGesture(p, kind, t, preview, amount);
  if (p.gait) v.gait = p.gait;
  if (p.wave) v.wave = p.wave;
  if (p.mime) v.mime = p.mime;
  if (p.contact) v.contact = p.contact;
  if (p.gait && lane(kind) === 1) {
    // An arm used to carry a prop or make a point leaves the walk cycle;
    // the other arm keeps its counter-swing unless this is a two-hand cue.
    const w = amount * layerHold(t, 0, 0.52, cueLength - 0.52, cueLength);
    v.armMaskR = w;
    if (['compare', 'shrug', 'question'].includes(kind)) v.armMaskL = w;
  }
  if (t < 0 || t > cueLength) return v;
  const hold = (a, b, c, d) => ramp(t, a, b) * ramp(t, d, c);
  if (kind === 'question') {
    const strength = hold(0.15, 0.69, 1.03, 1.68) * amount;
    v.ParamAsk = strength;
    v.ParamReaction = 2;
    v.ParamEmotionWeight = hold(0.03, 0.4, 1.06, 1.57);
    v.ParamRestMood = p.ParamMood;
  }
  if (kind === 'compare')
    v.ParamCompare = amount * clamp(hold(0.035, 0.435, 0.63, 1.136) + hold(0.61, 1.07, 1.27, 1.735));
  return v;
}
