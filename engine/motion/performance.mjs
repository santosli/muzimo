// Playback and export share this deterministic, seekable performance.
// Units are seconds. Only the supplied speech is analysed. No transcription or network.
import { faceMotion, speechFromAudio } from './speech.mjs';
import { expressions, moods } from './library.mjs';
export { expressions };

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const pulse = (t, center, rise, fall) => smooth(1 - Math.abs(t - center) / (t < center ? rise : fall));
const rate = 100;
const sample = (arr, t) => {
  const u = clamp(t * rate, 0, arr.length - 1),
    i = Math.floor(u);
  return arr[i] + (arr[Math.min(i + 1, arr.length - 1)] - arr[i]) * (u - i);
};
const quantile = (sorted, q) => sorted[Math.floor(q * (sorted.length - 1))] || 0;
const twoPole = (freq, sr) => 1 - Math.exp((-2 * Math.PI * freq) / sr);

export function analyse(samples, sr) {
  if (!samples.length || !Number.isFinite(sr) || sr < 8000) throw Error('音轨没有有效的声音数据');
  const duration = samples.length / sr;
  const n = Math.ceil(duration * rate);
  const rms = new Float32Array(n);
  const voiced = new Float32Array(n),
    peak = new Float32Array(n);
  const low = twoPole(410, sr),
    high = twoPole(1750, sr),
    dc = twoPole(76, sr);
  let zero = 0,
    bass = 0,
    bass2 = 0,
    mid = 0,
    mid2 = 0;
  for (let j = 0; j < n; j++) {
    const a = Math.round((j * sr) / rate),
      b = Math.min(samples.length, Math.round(((j + 1) * sr) / rate));
    let total = 0,
      l = 0,
      m = 0,
      h = 0;
    for (let i = a; i < b; i++) {
      const v = samples[i];
      zero += dc * (v - zero);
      const x = v - zero;
      bass += low * (x - bass);
      bass2 += low * (bass - bass2);
      mid += high * (x - mid);
      mid2 += high * (mid - mid2);
      total += x * x;
      l += bass2 * bass2;
      m += (mid2 - bass2) ** 2;
      h += (x - mid) ** 2;
      peak[j] = Math.max(peak[j], Math.abs(v));
    }
    rms[j] = Math.sqrt(total / Math.max(1, b - a));
    voiced[j] = Math.sqrt((l + m) / (l + m + 2.8 * h + 1e-10));
  }
  const level = rms.slice().sort(),
    ref = Math.max(quantile(level, 0.94), level[n - 1] * 0.08, 1e-5);
  const floor = clamp(quantile(level, 0.08) * 1.45, ref * 0.033, ref * 0.19);
  const open = new Float32Array(n);
  const windowed = Array.from({ length: Math.ceil(n / 500) }, (_, i) => {
    const sorted = rms.slice(Math.max(0, i * 500 - 180), Math.min(n, (i + 1) * 500 + 180)).sort();
    return clamp(quantile(sorted, 0.92), 0.35 * ref, 2 * ref);
  });
  for (let i = 0; i < n; i++) {
    const local = windowed[Math.floor(i / 500)];
    const amp = clamp((rms[i] - floor) / Math.max(local - floor, 1e-6), 0, 1.38);
    open[i] = clamp(0.84 * Math.pow(amp, 0.61) * (0.34 + 0.66 * voiced[i]));
  }
  const blur = (a, w) =>
    a.map((_, i) => {
      let v = 0;
      for (let j = -w; j <= w; j++) v += (w + 1 - Math.abs(j)) * (a[i + j] || 0);
      return v / (w + 1) ** 2;
    });
  const envelope = blur(open, 3);
  const beats = [],
    silences = [];
  let lastEnd = -2;
  for (let i = 0; i < n;) {
    if (envelope[i] > 0.063) {
      i++;
      continue;
    }
    const j = i;
    while (i < n && envelope[i] <= 0.063) i++;
    if (i - j >= 10) silences.push((i + j) / 200);
  }
  // Choose local syllabic peaks at phrase starts. Alternate the two forearms.
  for (let i = 0; i < n;) {
    if (envelope[i] < 0.2) {
      i++;
      continue;
    }
    let j = i,
      best = i;
    while (j < n && j - i < 145) {
      if (envelope[j] > envelope[best]) best = j;
      if (j > i + 28 && envelope[j] < 0.025 && envelope[Math.min(n - 1, j + 7)] < 0.025) break;
      j++;
    }
    if (best / 100 - lastEnd > 1.09 && envelope[best] > 0.36) {
      beats.push([best / 100, envelope[best]]);
      lastEnd = best / 100;
    }
    i = Math.max(j, Math.round((lastEnd + 1.19) * 100), i + 1);
  }
  const blinks = [];
  let pauseIndex = 0;
  for (let b = 1.72, k = 0; b < duration; b += [3.66, 2.85, 4.21, 3.25][k++ % 4]) {
    while (silences[pauseIndex] < b - 0.55) pauseIndex++;
    const stop = silences[pauseIndex];
    if (stop < b + 0.55) b = stop;
    blinks.push(b);
  }
  const mouth = speechFromAudio(samples, sr, rate, envelope);
  return { duration, ref, floor, peak, ...mouth, ...faceMotion(mouth, rate), beats, blinks, silences };
}

function blink(t, at) {
  const d = t - at;
  return d < 0 ? smooth(1 + d / 0.076) : 1 - smooth((d - 0.028) / 0.123);
}
function nearby(events, t, range, visit) {
  let lo = 0,
    hi = events.length;
  while (lo < hi) {
    const k = (lo + hi) >> 1;
    if ((events[k][0] ?? events[k]) < t - range) lo = k + 1;
    else hi = k;
  }
  for (let i = lo; i < events.length && (events[i][0] ?? events[i]) < t + range; i++) visit(events[i], i);
}
export const neutral = {
  ParamAngleX: 0,
  ParamNeckTurn: 0,
  ParamHeadVolume: 0,
  ParamAngleY: 0,
  ParamAngleZ: 0,
  ParamHairFront: 0,
  ParamEyeLOpen: 1,
  ParamEyeROpen: 1,
  ParamEyeBallX: 0,
  ParamEyeBallY: 0,
  ParamMouthOpenY: 0,
  ParamMouthForm: 0,
  ParamMouthJaw: 0,
  ParamMouthCheek: 0,
  ParamLipCurve: 0,
  ParamGestureR: 0,
  ParamGestureL: 0,
  ParamWristR: 0,
  ParamWristL: 0,
  ParamBodyAngleX: 0,
  ParamBodyAngleY: 0,
  ParamBodyAngleZ: 0,
  ParamBreath: 0,
  ParamArmOpenR: 0,
  ParamArmOpenL: 0,
  ParamShoulderLiftR: 0,
  ParamShoulderLiftL: 0,
  ParamClothR: 0,
  ParamClothL: 0,
  ParamMood: 0,
};

// The native rig follows half the opening even for older, lip-only motions.
// Compensate for that built-in motion to set the exact target in the studio.
function jawResponse(open, filtered, strength) {
  return clamp(strength * (0.2 * open + 0.8 * filtered) - 0.5 * open, -0.5, 1);
}

export function pose(t, track, opts = {}) {
  const { amount = 1, sensitivity = 1, mood = 'auto', front = false } = opts;
  let r = -0.64,
    l = -0.26,
    pitch = 0,
    yaw = 0,
    roll = 0,
    brows = 0;
  let turn = 0,
    lean = 0,
    bend = 0,
    reachR = 0,
    reachL = 0,
    drapeR = 0,
    drapeL = 0;
  let shut = 0,
    x = -0.42,
    y = 0.035;
  const age = t % 13.55;
  const glances = [
    [0.23, -0.14, 0.09],
    [1.78, 0.32, 0.01],
    [3.55, -0.25, -0.15],
    [5.97, 0.18, 0.12],
    [8.4, -0.34, 0.04],
    [10.7, 0.28, -0.09],
  ];
  for (const [at, tx, ty] of glances) {
    const q = smooth((age - at) / 0.136) * (1 - smooth((age - at - 0.99) / 0.164));
    x += tx * q;
    y += ty * q;
  }
  // Small conjugate eye movements around the lens in the front view.
  if (front) {
    x = (x + 0.42) * 0.17;
    y = (y - 0.035) * 0.2;
  }
  let mouth = 0,
    form = 0,
    jawFollow = 0,
    cheek = 0;
  if (track) {
    nearby(track.blinks, t, 0.25, (b) => (shut = Math.max(shut, blink(t, b))));
    nearby(track.beats, t, 2.0, ([at, weight], i) => {
      const delta = t - at,
        emphasis = clamp(weight * 1.22, 0.4, 1);
      const lift = pulse(delta, 0.012, 0.5, 0.77) * emphasis;
      const reach = pulse(delta, -0.085, 0.46, 1.07) * emphasis;
      const right = [0.95, 0.29, 1.07, 0.13, 0.54, 0.99][i % 6];
      const left = [0.16, 0.78, 0.45, 0.23, 0.87, 0.22][i % 6];
      r += right * reach;
      l += left * lift;
      // Shift weight before the accent. The two elbows settle at different
      // times. The slower chest curve bridges short gaps between words.
      const lead = emphasis * pulse(delta, -0.23, 0.55, 1.04);
      turn += (right - left) * 3.7 * lead;
      lean += (right - left) * 2.65 * emphasis * pulse(delta, -0.16, 0.53, 1.21);
      reachR += right * 0.39 * emphasis * pulse(delta, 0.015, 0.62, 0.96);
      reachL += left * 0.34 * emphasis * pulse(delta, 0.071, 0.6, 1.07);
      drapeR += right * 0.54 * emphasis * pulse(delta, 0.09, 0.56, 1.02);
      drapeL += left * 0.49 * emphasis * pulse(delta, 0.16, 0.51, 1.14);
      yaw += [-8, 14, 5, -11, 8, -6][i % 6] * pulse(delta, 0.04, 0.54, 1.36);
      // With a shared neck pivot, reserve full nods for accents. Let the hand or
      // gaze carry the other beats. A nod leads into the word and settles.
      const strength = [1, 0.18, 0.52, 0.9, 0.16, 0.73, 0.41, 0.2][i % 8];
      const nod =
        5.4 * pulse(delta, -0.16, 0.38, 0.29) -
        11.5 * pulse(delta, 0.135, 0.28, 0.42) +
        1.9 * pulse(delta, 0.56, 0.24, 0.48);
      pitch += emphasis * (strength * nod + (1 - strength) * 5.4 * pulse(delta, -0.01, 0.48, 0.78));
      bend += emphasis * strength * (2.45 * pulse(delta, 0.185, 0.37, 0.65) - 0.74 * lead);
      roll += [-4, 3, 5, -3, 2, -2][i % 6] * pulse(delta, 0.03, 0.59, 1.08);
      brows += [0, 0.78, 0, -0.94, 0, 0.53][i % 6] * pulse(delta, -0.07, 0.26, 0.74);
    });
    // Trim the lips, jaw and cheeks together. Gestures, blinks and the audio
    // timeline stay attached to the playhead, including during export.
    const speechTime = t - (opts.lipOffsetMs ?? 0) / 1000;
    if (speechTime >= 0 && speechTime < track.duration && t < track.duration) {
      const jaw = clamp(sample(track.lip, speechTime) * sensitivity);
      if (jaw >= 0.065) {
        mouth = Math.max(0.105, jaw);
        form = sample(track.width, speechTime);
        // Keep a sampled frame out of the tiny opacity transitions between
        // neighbouring painted poses, especially when pausing or scrubbing.
        if (mouth > 0.29 && mouth < 0.30) mouth = mouth < 0.295 ? 0.29 : 0.30;
        if (mouth > 0.61 && mouth < 0.62) mouth = mouth < 0.615 ? 0.61 : 0.62;
        if (Math.abs(Math.abs(form) - 0.5) < 0.01)
          form = Math.sign(form) * (Math.abs(form) < 0.5 ? 0.49 : 0.51);
      }
      const strength = opts.face ?? 1;
      const eased = clamp(sample(track.jaw, speechTime) * sensitivity);
      jawFollow = jawResponse(mouth, eased, strength);
      cheek = clamp(sample(track.cheek, speechTime) * strength * smooth(sensitivity * 2), -1, 1);
    }
  } else {
    const q = t % 9.2;
    shut = Math.max(blink(q, 1.88), blink(q, 6.31));
    yaw = 9 * pulse(q, 3.44, 1, 2.23) - 4 * pulse(q, 7.3, 1.07, 0.75);
    pitch = 5 * pulse(q, 1.15, 1.04, 1.78) - 5 * pulse(q, 6.45, 0.66, 0.71);
    roll = -6 * pulse(q, 4.45, 1.4, 1.51);
  }
  const expression = mood === 'auto' ? null : Number(mood);
  if (expression !== null) brows = expression;
  // A held expression supplies posture in both playback and the exported
  // curves. The idle mouth is only a silent preview; speech owns articulation.
  const focus = expression === -1, curious = expression === 2;
  const held = moods.find((e) => e.value === expression);
  if (focus && mouth === 0) form = -1;
  if (!track && held?.preview) [mouth, form] = held.preview;
  if (!track && !front && expression >= 6) form = -1;
  const pitchBias = held?.pitch ?? 0,
    tiltBias = held?.tilt ?? 0;
  if (expression === expressions.joy.value) {
    // Use the painted smiling eyelids for a short laugh, then return the
    // gaze to the camera. The still thumbnail shows the top of the laugh.
    const beat = t % 4.8;
    shut = Math.max(shut, track
      ? hold(beat, 0.12, 0.26, 0.64, 0.81)
      : 1 - smooth((beat - 0.45) / 0.17) + smooth((beat - 4.67) / 0.13));
  }
  const eyeOpen = (1 - shut) * (!front && focus ? 0.79 : 1);
  const eyes = held?.eyes ?? [1, 1];
  if (held?.gaze) {
    x += held.gaze[0];
    y += held.gaze[1];
  }
  const gaze = opts.gaze || [0, 0];
  const phase = t * 1.51 + 0.19 * Math.sin(t * 1.12);
  const breathing = 0.48 - 0.4 * Math.cos(phase) + 0.055 * Math.sin(2 * phase);
  const weight = 0.92 * Math.sin(0.88 * t) + 0.48 * Math.sin(1.7 * t);
  const elbowR = clamp(-0.62 + amount * (r + 0.62 + 0.025 * Math.sin(2.4 * t)), -1, 1);
  const elbowL = clamp(-0.26 + amount * (l + 0.26 + 0.025 * Math.sin(1.7 * t)), -1, 1);
  return {
    ParamBodyAngleX: clamp(amount * (turn + 0.67 * Math.sin(t * 0.91)), -10, 10),
    ParamBodyAngleY: clamp(
      (focus ? 1.9 : curious ? -1.25 : 0) + amount * (bend + 0.45 * Math.sin(t * 1.16)),
      -10,
      10
    ),
    ParamBodyAngleZ: clamp((curious ? -2.1 : 0) + amount * (lean + weight), -10, 10),
    ParamBreath: clamp(amount * breathing),
    ParamArmOpenR: clamp(amount * reachR, -1, 1),
    ParamArmOpenL: clamp(amount * reachL, -1, 1),
    ParamShoulderLiftR: 0,
    ParamShoulderLiftL: 0,
    ParamClothR: clamp(amount * drapeR, -1, 1),
    ParamClothL: clamp(amount * drapeL, -1, 1),
    ParamAngleX: clamp((front ? 0 : -10) + amount * (yaw + 2.2 * Math.sin(2 * t) + gaze[0] * 12), -30, 30),
    ParamNeckTurn: 0,
    ParamHeadVolume: 0,
    ParamAngleY: clamp(pitchBias + 2 + amount * (pitch + 1.9 * Math.sin(t * 1.47) + gaze[1] * 13), -30, 30),
    ParamAngleZ: clamp(tiltBias + (front ? 0 : -2) + amount * (roll + 2.3 * Math.sin(t * 1.97)), -30, 30),
    ParamEyeBallX: clamp(x + gaze[0] * 0.55, -1, 1),
    ParamEyeBallY: clamp(y + gaze[1] * 0.65, -1, 1),
    ParamEyeLOpen: eyeOpen * eyes[1],
    ParamEyeROpen: eyeOpen * eyes[0],
    ParamMouthOpenY: mouth,
    ParamMouthForm: form,
    ParamMouthJaw: jawFollow,
    ParamMouthCheek: cheek,
    ParamLipCurve: held?.curve ?? 0,
    ParamGestureR: elbowR,
    ParamGestureL: elbowL,
    ParamWristR: clamp(0.085 * elbowR + 0.59 * Math.max(0, elbowR) ** 2 + 0.14 * amount * drapeR, -1, 1),
    ParamWristL: clamp(0.12 * elbowL + 0.39 * Math.max(0, elbowL) + 0.12 * amount * drapeL, -1, 1),
    ParamHairFront: clamp(
      amount * (0.045 * Math.sin(t * 2.4) - 0.006 * roll - 0.003 * yaw + 0.004 * pitch),
      -1,
      1
    ),
    ParamMood: clamp(brows, -1, moods.at(-1).value),
  };
}

export const cueLength = 1.75;
const hold = (t, start, peak, release, end) =>
  smooth((t - start) / (peak - start)) * (1 - smooth((t - release) / (end - release)));
const mix = (from, to, w) => from + (to - from) * w;

// Approach an absolute target instead of adding a fixed displacement. This
// keeps each action visible over automatic accents and any held expression.
export function applyGesture(base, kind, t, preview = false, amount = 1) {
  const p = { ...base };
  if (t <= 0 || t >= cueLength) return p;
  if (kind === 'nod' || kind === 'shake' || kind === 'emphasis' || kind === 'thanks')
    p.ParamHeadVolume = mix(base.ParamHeadVolume, 1, hold(t, 0, 0.23, 1.33, cueLength));
  if (kind === 'nod') {
    const prepare = pulse(t, 0.33, 0.29, 0.32);
    const dip = hold(t, 0.335, 0.69, 0.765, 1.28);
    const rebound = pulse(t, 1.305, 0.29, 0.4);
    p.ParamAngleY = mix(mix(base.ParamAngleY, 11, prepare), -27, dip);
    p.ParamAngleY = mix(p.ParamAngleY, 4.5, rebound * 0.61);
    p.ParamHairFront = mix(base.ParamHairFront, -0.094, hold(t, 0.41, 0.77, 0.85, 1.34));
    // The ribcage follows the head, reaching its lowest point slightly later.
    const bow = hold(t, 0.37, 0.796, 0.85, 1.44);
    p.ParamBodyAngleY = mix(mix(base.ParamBodyAngleY, -1.6, prepare), 5.2, bow);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, 0.65, bow);
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 0.9, bow);
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.12, bow);
    p.ParamArmOpenL = mix(base.ParamArmOpenL, 0.09, bow);
    p.ParamClothR = mix(base.ParamClothR, 0.27, pulse(t, 0.86, 0.46, 0.63));
    p.ParamClothL = mix(base.ParamClothL, 0.26, pulse(t, 0.89, 0.46, 0.63));
  } else if (kind === 'hand') {
    // Adapt the event spacing of CMU 19_08 (3.12–4.86 s) to a seated,
    // open-palm presentation. Chest, wrist and elbow do not move in lockstep.
    const shift = hold(t, 0.008, 0.51, 0.555, 1.47);
    const lift = hold(t, 0.02, 0.745, 0.985, 1.723);
    const swing = hold(t, 0.06, 0.77, 1.01, 1.658);
    // Keep lifting the wrist a little as the torso settles back.
    const carry = hold(t, 0.64, 0.981, 1.01, 1.46);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, 5, shift);
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 5.6, hold(t, 0.085, 0.61, 0.675, 1.59));
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, 3.2, hold(t, 0.18, 0.69, 0.82, 1.58));
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.71 + 0.08 * carry, swing);
    p.ParamClothR = mix(base.ParamClothR, 0.91, hold(t, 0.19, 0.855, 0.94, 1.743));
    p.ParamClothL = mix(base.ParamClothL, -0.16, hold(t, 0.1, 0.655, 0.75, 1.57));
    p.ParamArmOpenL = mix(base.ParamArmOpenL, -0.07, shift);
    p.ParamGestureR = mix(base.ParamGestureR, 1, lift);
    // Positive local rotation lowers the right fingertips in screen space.
    // Let the palm trail the elbow, then turn it up through the last part of the lift.
    const present = hold(t, 0.595, 0.96, 0.978, 1.437);
    p.ParamWristR = mix(base.ParamWristR, 0.67 - 0.32 * present, hold(t, 0.155, 0.64, 0.97, 1.56));
    p.ParamWristL = mix(base.ParamWristL, -0.075, shift);
    p.ParamGestureL = mix(base.ParamGestureL, -0.34, hold(t, 0.09, 0.63, 0.84, 1.44));
    p.ParamAngleZ = mix(base.ParamAngleZ, 3.4, hold(t, 0.07, 0.49, 0.67, 1.42));
    p.ParamAngleX = mix(base.ParamAngleX, -4.2, hold(t, 0.14, 0.57, 0.81, 1.49));
  } else if (kind === 'question') {
    const ask = hold(t, 0.025, 0.4, 1.06, 1.57);
    const lean = hold(t, 0.11, 0.56, 1.03, 1.67);
    // A selected reaction is a held key, not a sweep through adjacent faces.
    if (base.ParamMood <= 2) p.ParamMood = mix(base.ParamMood, 2, ask);
    p.ParamAngleZ = mix(base.ParamAngleZ, 25, lean);
    p.ParamAngleY = mix(base.ParamAngleY, 9, hold(t, 0.04, 0.36, 0.54, 1.19));
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, -3.5, hold(t, 0.035, 0.65, 0.87, 1.68));
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, -2.9, hold(t, 0.12, 0.8, 0.92, 1.63));
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, -4.5, hold(t, 0.085, 0.58, 0.7, 1.61));
    p.ParamBreath = mix(base.ParamBreath, 0.96, hold(t, 0.18, 0.625, 0.78, 1.52));
    // As in CMU 18_08, the left palm leads, then the elbows open out.
    p.ParamGestureL = mix(base.ParamGestureL, 0.94, hold(t, 0.06, 0.65, 0.98, 1.62));
    p.ParamGestureR = mix(base.ParamGestureR, 0.65, hold(t, 0.14, 0.72, 1.04, 1.73));
    // Carry each wrist upward while the elbow holds and the chest settles.
    const carryL = hold(t, 0.57, 1, 1.02, 1.44);
    const carryR = hold(t, 0.64, 1.05, 1.07, 1.48);
    p.ParamArmOpenL = mix(base.ParamArmOpenL, 0.55 + 0.14 * carryL, hold(t, 0.18, 0.69, 1, 1.59));
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.86 + 0.12 * carryR, hold(t, 0.24, 0.76, 1.05, 1.66));
    p.ParamClothR = mix(base.ParamClothR, 0.89, hold(t, 0.3, 0.855, 1.09, 1.74));
    p.ParamClothL = mix(base.ParamClothL, 0.74, hold(t, 0.28, 0.81, 1.09, 1.74));
    // The mirrored wrists have different ranges. Ease out of the initial
    // bend before the elbows stop so both sets of fingertips finish upward.
    const presentL = hold(t, 0.51, 0.96, 0.99, 1.41);
    const presentR = hold(t, 0.58, 1.01, 1.04, 1.46);
    p.ParamWristL = mix(base.ParamWristL, 0.74 - 0.63 * presentL, hold(t, 0.18, 0.52, 0.99, 1.49));
    p.ParamWristR = mix(base.ParamWristR, 0.47 - 0.23 * presentR, hold(t, 0.21, 0.59, 1.02, 1.58));
    if (preview) {
      p.ParamMouthOpenY = mix(base.ParamMouthOpenY, 0.22, ask);
      p.ParamMouthForm = mix(base.ParamMouthForm, -0.87, ask);
    }
  } else if (kind === 'shrug') {
    // A short rise, a soft crest and a slower release. The forearms hang
    // from the shoulders instead of lifting into a second presentation.
    const right = hold(t, 0.04, 0.49, 0.62, 1.26);
    const left = hold(t, 0.10, 0.56, 0.71, 1.35);
    const tuck = hold(t, 0.15, 0.6, 0.73, 1.42);
    p.ParamShoulderLiftR = mix(base.ParamShoulderLiftR, 0.94, right);
    p.ParamShoulderLiftL = mix(base.ParamShoulderLiftL, 0.86, left);
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, 1.6, hold(t, 0.02, 0.44, 0.62, 1.42));
    p.ParamBreath = mix(base.ParamBreath, 0.88, hold(t, 0.01, 0.47, 0.6, 1.51));
    p.ParamAngleY = clamp(base.ParamAngleY - 8 * tuck, -30, 30);
    p.ParamAngleZ = clamp(base.ParamAngleZ + 8.5 * tuck, -30, 30);
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.26, hold(t, 0.1, 0.53, 0.69, 1.34));
    p.ParamArmOpenL = mix(base.ParamArmOpenL, 0.24, hold(t, 0.15, 0.61, 0.77, 1.43));
    p.ParamGestureR = mix(base.ParamGestureR, -0.68, right);
    p.ParamGestureL = mix(base.ParamGestureL, -0.36, left);
    p.ParamWristR = mix(base.ParamWristR, -0.13, hold(t, 0.24, 0.65, 0.7, 1.48));
    p.ParamWristL = mix(base.ParamWristL, -0.16, hold(t, 0.27, 0.7, 0.78, 1.54));
    p.ParamClothR = mix(base.ParamClothR, 0.51, hold(t, 0.12, 0.58, 0.66, 1.42));
    p.ParamClothL = mix(base.ParamClothL, 0.47, hold(t, 0.17, 0.65, 0.75, 1.5));
  } else if (kind === 'shake') {
    // Two alternating turns and a smaller recovery. The body trails the head.
    const arc = (s) => -0.81 * pulse(s, 0.35, 0.34, 0.4)
      + 0.91 * pulse(s, 0.75, 0.4, 0.42) - 0.52 * pulse(s, 1.17, 0.42, 0.48);
    const turn = arc(t), chest = arc(t - 0.09);
    const settle = hold(t, 0.02, 0.31, 1.2, 1.73);
    p.ParamNeckTurn = clamp(turn + base.ParamNeckTurn * (1 - settle), -1, 1);
    p.ParamAngleX = mix(base.ParamAngleX, 2 * turn, settle);
    p.ParamAngleY = mix(base.ParamAngleY, -4 + 4 * turn * turn, settle);
    p.ParamAngleZ = mix(base.ParamAngleZ, -2.5 * turn, settle);
    p.ParamHairFront = mix(base.ParamHairFront, -0.23 * arc(t - 0.075), settle);
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 3.3 * chest, settle);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, -1.1 * chest, settle);
    p.ParamEyeBallX = mix(base.ParamEyeBallX, -0.27 * turn, settle);
  } else if (kind === 'emphasis') {
    // A short beat followed by a stronger one. Keep the wrist turning up
    // through each crest, not down as the forearm finishes its lift.
    const reach = hold(t, 0.02, 0.46, 1.13, 1.73);
    const beat = (s) => 0.76 * pulse(s, 0.49, 0.39, 0.28) + pulse(s, 1.08, 0.31, 0.37);
    const elbow = beat(t), wrist = beat(t - 0.06);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, 3.8, hold(t, 0.01, 0.31, 1.06, 1.63));
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 4.6, reach);
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, 2.4 + 2.4 * beat(t - 0.14), reach);
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.46 + 0.19 * elbow, reach);
    p.ParamGestureR = mix(base.ParamGestureR, 0.06 + 0.85 * elbow, reach);
    p.ParamWristR = mix(base.ParamWristR, 0.38 - 0.2 * wrist, hold(t, 0.135, 0.44, 1.11, 1.48));
    p.ParamGestureL = mix(base.ParamGestureL, -0.3, reach);
    p.ParamClothR = mix(base.ParamClothR, 0.43 + 0.45 * wrist, reach);
    p.ParamClothL = mix(base.ParamClothL, -0.09, reach);
    p.ParamAngleY = mix(base.ParamAngleY, 3.5 - 16 * beat(t - 0.12), reach);
    p.ParamNeckTurn = mix(base.ParamNeckTurn, -0.18 * elbow + 0.09 * wrist, reach);
    p.ParamHairFront = mix(base.ParamHairFront, -0.11 * beat(t - 0.19), reach);
  } else if (kind === 'compare') {
    const right = hold(t, 0.02, 0.47, 0.62, 1.09);
    const left = hold(t, 0.61, 1.09, 1.25, 1.73);
    const shift = right - left;
    const arc = hold(t, 0.01, 0.39, 1.22, 1.74);
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 4.8 * shift, arc);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, 3.3 * shift, arc);
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, 1.8, arc);
    p.ParamAngleZ = mix(base.ParamAngleZ, 6 * shift, arc);
    p.ParamNeckTurn = mix(base.ParamNeckTurn, -0.3 * shift, arc);
    p.ParamGestureR = mix(base.ParamGestureR, -0.42 + 1.28 * right, arc);
    p.ParamGestureL = mix(base.ParamGestureL, -0.29 + 1.25 * left, arc);
    const carryR = hold(t, 0.4, 0.64, 0.66, 1.04);
    const carryL = hold(t, 1, 1.26, 1.29, 1.69);
    p.ParamArmOpenR = mix(base.ParamArmOpenR, 0.16 + 0.68 * right + 0.04 * carryR, arc);
    p.ParamArmOpenL = mix(base.ParamArmOpenL, 0.11 + 0.72 * left + 0.08 * carryL, arc);
    p.ParamWristR = mix(base.ParamWristR, 0.31 - 0.14 * hold(t, 0.38, 0.64, 0.66, 1.09), right);
    p.ParamWristL = mix(base.ParamWristL, 0.57 - 0.52 * hold(t, 0.97, 1.27, 1.3, 1.68), left);
    p.ParamClothR = mix(base.ParamClothR, 0.85, hold(t, 0.07, 0.53, 0.68, 1.16));
    p.ParamClothL = mix(base.ParamClothL, 0.87, hold(t, 0.66, 1.15, 1.3, 1.74));
  } else if (kind === 'thanks') {
    const gather = hold(t, 0.015, 0.45, 1.09, 1.73);
    const bow = hold(t, 0.32, 0.8, 0.89, 1.43);
    const rest = hold(t, 0.23, 0.72, 1, 1.61);
    p.ParamAngleY = mix(base.ParamAngleY, -15.5, bow);
    p.ParamAngleZ = mix(base.ParamAngleZ, 0.9, gather);
    p.ParamAngleX = mix(base.ParamAngleX, 0, gather);
    p.ParamBodyAngleY = mix(base.ParamBodyAngleY, 6.7, rest);
    p.ParamBodyAngleX = mix(base.ParamBodyAngleX, 3.2, rest);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, 1.5, rest);
    p.ParamHairFront = mix(base.ParamHairFront, -0.18, hold(t, 0.26, 0.82, 1.04, 1.68));
    const eyes = 1 - hold(t, 0.54, 0.7, 0.94, 1.12);
    p.ParamEyeROpen *= eyes;
    p.ParamEyeLOpen *= eyes;
    // Right palm to chest, a shallow bow, then release the palm last.
    const salute = hold(t, 0.04, 0.61, 1.15, 1.72);
    const inward = hold(t, 0.2, 0.695, 1.14, 1.63);
    p.ParamArmOpenR = mix(base.ParamArmOpenR, -0.69, inward);
    p.ParamGestureR = mix(base.ParamGestureR, 0.83, salute);
    p.ParamWristR = mix(base.ParamWristR, 0.93, hold(t, 0.155, 0.55, 1.13, 1.64));
    p.ParamClothR = mix(base.ParamClothR, 0.42, hold(t, 0.13, 0.61, 1.18, 1.72));
    p.ParamShoulderLiftR = mix(base.ParamShoulderLiftR, 0.34, gather);
    p.ParamArmOpenL = mix(base.ParamArmOpenL, -0.05, gather);
    p.ParamGestureL = mix(base.ParamGestureL, -0.28, gather);
    p.ParamWristL = mix(base.ParamWristL, 0.055, gather);
    p.ParamClothL = mix(base.ParamClothL, 0.16, rest);
  } else if (kind === 'wink') {
    const tilt = hold(t, 0.04, 0.5, 0.7, 1.38);
    const shoulder = hold(t, 0.11, 0.55, 0.73, 1.42);
    p.ParamAngleZ = mix(base.ParamAngleZ, 18, tilt);
    p.ParamAngleY = mix(base.ParamAngleY, 6, tilt);
    p.ParamBodyAngleZ = mix(base.ParamBodyAngleZ, -2.5, tilt);
    p.ParamShoulderLiftR = mix(base.ParamShoulderLiftR, 0.39, shoulder);
    p.ParamClothR = mix(base.ParamClothR, 0.23, shoulder);
    p.ParamEyeROpen *= 1 - hold(t, 0.27, 0.435, 0.69, 0.91);
    p.ParamEyeLOpen = mix(base.ParamEyeLOpen, 1, tilt);
  } else if (kind === 'blink') {
    const shut = blink(t, 0.21);
    p.ParamEyeLOpen *= 1 - shut;
    p.ParamEyeROpen *= 1 - shut;
  }
  if (amount < 1 && kind !== 'blink') {
    for (const id in p) {
      if (id === 'ParamMood' || id.startsWith('ParamMouth')) continue;
      p[id] = mix(base[id], p[id], clamp(amount));
    }
  }
  return p;
}

// Real-time microphone input is not seekable. Smooth the shoulder response
// over a phrase, independently of jaw motion. Offline exports use pose().
export function livePose(time, level, settings, state) {
  const p = pose(time, null, settings);
  const dt = Math.max(0, time - state.time);
  state.time = time;
  const target = clamp(level);
  state.energy += (target - state.energy) * (1 - Math.exp(-dt / (target > state.energy ? 0.23 : 0.54)));
  const activity = state.energy * settings.amount;
  const jaw = level * settings.sensitivity;
  p.ParamMouthOpenY = jaw < 0.065 ? 0 : clamp(jaw, 0.11, 1);
  p.ParamMouthForm = 0;
  state.jaw = mix(state.jaw ?? 0, p.ParamMouthOpenY, 1 - Math.exp(-dt / 0.045));
  p.ParamMouthJaw = jawResponse(p.ParamMouthOpenY, state.jaw, settings.face ?? 1);
  p.ParamGestureR = clamp(p.ParamGestureR + activity * 0.65, -1, 1);
  p.ParamArmOpenR = clamp(activity * 0.26, -1, 1);
  p.ParamWristR = clamp(p.ParamWristR + activity * 0.21, -1, 1);
  p.ParamClothR = clamp(activity * 0.31, -1, 1);
  p.ParamBodyAngleX = clamp(p.ParamBodyAngleX + activity * 2.8, -10, 10);
  p.ParamBodyAngleY = clamp(p.ParamBodyAngleY + activity * 2.1, -10, 10);
  return p;
}
