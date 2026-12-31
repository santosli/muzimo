import { clamp, mix, bell, sin } from './shape.mjs';
import { hold } from './layers.mjs';

export const channels = { gaze: '视线', expression: '微表情', balance: '重心', hands: '手型' };
export const natural = (weight = 1) => ({
  gaze: weight,
  expression: weight,
  balance: weight,
  hands: weight,
  enabled: true,
});
export const feelings = {
  invite: '好奇',
  tease: '卖个关子',
  recall: '回想',
  joy: '惊喜',
  assure: '笃定',
  wait: '抿嘴',
  focus: '专注',
  relief: '松口气',
  warm: '微笑',
  aside: '侧看',
  question: '疑惑',
  stress: '费劲',
};
const finite = (x, min, max, otherwise) => (Number.isFinite(x) ? clamp(x, min, max) : otherwise);
// Projects without this field keep their old poses. Whole-hand shapes only
// affect newly authored signs, so they remain available on older recordings.
export function readPresence(cfg, duration) {
  if (!cfg || typeof cfg !== 'object') return null;
  const output = { ...natural(), enabled: cfg.enabled !== false };
  for (const key of Object.keys(channels)) output[key] = finite(cfg[key], 0, 1, 1);
  if (Array.isArray(cfg.beats)) {
    output.beats = cfg.beats
      .slice(0, 4096)
      .filter(
        (b) =>
          b &&
          Number.isFinite(b.at) &&
          b.at >= 0 &&
          b.at <= duration &&
          typeof b.kind === 'string' &&
          Object.hasOwn(feelings, b.kind)
      )
      .map((b) => ({
        kind: b.kind,
        at: b.at,
        stay: finite(b.stay, 0, 4, 0),
        gain: finite(b.gain, 0, 1, 1),
        side: b.side === -1 ? -1 : 1,
      }))
      .sort((a, b) => a.at - b.at);
  }
  return output;
}

const behavior = {
  greet: 'warm',
  thanks: 'warm',
  celebrate: 'joy',
  surprise: 'joy',
  ask: 'invite',
  doubt: 'question',
  contrast: 'invite',
  disagree: 'tease',
  reveal: 'assure',
  point: 'focus',
  answer: 'assure',
  reflect: 'recall',
  frustrate: 'stress',
  hope: 'warm',
  example: 'invite',
  explain: 'focus',
  tender: 'warm',
  warning: 'focus',
};
export function scorePhrases(direction) {
  if (!direction?.lines.length || direction.source === 'quiet') return [];
  const arr = [];
  let last = -2;
  for (const [i, l] of direction.lines.entries()) {
    const at = l.accent,
      duration = l.until - l.from;
    const kind = behavior[l.intent];
    if (!kind || at - last < 1.35 || duration < 0.39) continue;
    const amount = l.intent === 'explain' ? 0.35 : l.intent === 'example' ? 0.55 : 1;
    const side = i % 3 === 2 ? -1 : 1;
    arr.push({ kind, at, stay: clamp(duration * 0.32, 0.12, 1.08), gain: amount * l.power, side });
    last = at;
    if (l.pauseOut > 0.32 && l.intent === 'reflect')
      arr.push({ kind: 'wait', at: l.until + 0.13, stay: 0.08, gain: 0.53, side });
  }
  return arr;
}
const cache = new WeakMap();
export function phrases(sess, dir) {
  if (sess.acting?.beats) return sess.acting.beats;
  if (!dir) return [];
  if (!cache.has(dir)) cache.set(dir, scorePhrases(dir));
  return cache.get(dir);
}

// Weight crosses the planted feet rather than translating the entire root.
// Only use this solution while both feet are free of travel keys. The
// torso can still move relative to the hips during a walking performance.
const feet = [-1, 1].map((s) => ({ x: s * 62, z: 0, lift: 0, pitch: 0, yaw: s * 0.226 }));
function stand(p, amount, side, lean, turn) {
  if (p.gait || !amount) return;
  const x = amount * clamp(11.65 * side, -16, 16);
  p.support = {
    w: amount * 0.56,
    x,
    y: 298 - amount * (1.6 + 0.075 * Math.abs(lean)),
    z: -0.89 * amount * lean,
    bank: x * 0.00185,
    yaw: -turn * amount * 0.0075,
    feet,
  };
}

// All events are continuous functions of time. There is no frame counter,
// RNG, global gaze state, or previous-pass dependence when seeking.
export function presence(p, t, sess, dir, quiet, bodyOnly = false) {
  const a = sess.acting,
    m = p.mime;
  if (!a || (!m && quiet)) return;
  if (a.enabled === false) {
    if (m) m.shape = 0;
    return;
  }
  const muted = quiet ? [] : sess.muted || [];
  const dim = clamp(sess.settings.amount / 0.8);
  const gain = quiet ? 1 : dim * ({ bright: 1, natural: 1, soft: 0.7 }[dir?.style] ?? 0.81);
  const face = (quiet || dir?.expressions !== false) && sess.settings.mood === 'auto' ? a.expression * gain : 0;
  const gaze = muted[3] ? 0 : a.gaze * gain;
  const body = a.balance * gain;
  if (m) m.shape = a.hands;
  if (!face && !gaze && !body) return;
  const beats = quiet ? [] : phrases(sess, dir);
  const envelope = quiet ? 0 : 1;
  let shift = 0,
    lean = 0,
    twist = 0,
    bank = 0,
    up = 0,
    tilt = 0,
    yaw = 0,
    fix = 0;
  let gx = 0,
    gy = 0,
    lock = 0,
    left = 0,
    right = 0,
    corner = 0,
    smile = 0,
    narrow = 0,
    press = 0,
    sad = 0;
  let strain = 0;
  // Two brief fixations at irregular intervals, with a return to the
  // primary lens. These are small saccades, not a sinusoidal pupil drift.
  if (!quiet) {
    const u = t % 8.71;
    gx =
      0.076 * hold(u, 0.45, 0.555, 0.927, 1.012) -
      0.084 * hold(u, 3.16, 3.255, 3.69, 3.79) +
      0.054 * hold(u, 6.45, 6.55, 6.82, 6.93);
    gy = 0.037 * hold(u, 0.49, 0.57, 0.95, 1.08) - 0.053 * hold(u, 3.17, 3.29, 3.79, 3.87);
    shift = 0.47 * sin(1.176 * t - 0.31) + 0.23 * sin(0.63 * t + 0.12);
    twist = 0.73 * sin(1.11 * t + 0.44);
    lean = 0.52 * sin(1.27 * t - 0.51);
  }
  let lo = 0,
    hi = beats.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid].at < t - 5.4) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < beats.length; i++) {
    const b = beats[i],
      u = t - b.at,
      e = b.stay,
      k = b.gain,
      s = b.side;
    if (u < -0.96) break;
    const signal = (start, peak, last, end) => k * hold(u, start, peak, last + e, end + e);
    const eyes = signal(-0.39, -0.225, 0.056, 0.245);
    const brow = signal(-0.293, -0.032, 0.018, 0.343);
    const head = signal(-0.34, 0.041, 0.161, 0.69);
    const bodyBeat = signal(-0.638, 0.088, 0.263, 0.899);
    const lift = signal(-0.14, 0.152, 0.179, 0.7);
    const hit = bell(u - 0.062, 0.17) * k;
    const w = bodyBeat * s;
    switch (b.kind) {
      case 'invite':
        lean += bodyBeat * 3.7;
        shift += w * 0.61;
        tilt += head * 9.4 * s;
        yaw -= head * 0.052 * s;
        left += 0.85 * brow;
        right -= 0.25 * brow;
        up += head * 3.8 - 3.4 * hit;
        corner += lift * 0.44 * s;
        lock += eyes;
        break;
      case 'tease':
        lean += bodyBeat * 6.08;
        shift -= w * 0.54;
        twist -= w * 2.2;
        tilt -= head * 9.9 * s;
        up -= head * 3.1;
        left += brow;
        right -= brow * 0.58;
        narrow += 0.114 * brow;
        corner += lift * 0.92 * s;
        smile += lift * 0.48;
        lock += eyes;
        break;
      case 'question':
        left += brow * 0.9;
        right -= brow * 0.61;
        tilt -= head * 9.3 * s;
        narrow += 0.113 * lift;
        gx += eyes * 0.24 * s;
        up += 2.44 * head;
        lean += bodyBeat * 2.2;
        break;
      case 'focus':
        left -= 0.57 * brow;
        right -= 0.43 * brow;
        up -= 3.7 * hit;
        lean += bodyBeat * 2.95;
        twist += w * 2.2;
        shift += w * 0.55;
        lock += eyes;
        narrow += 0.087 * brow;
        break;
      case 'joy':
        left += brow;
        right += brow * 0.94;
        smile += 0.91 * lift;
        corner += 0.36 * s * lift;
        lean -= 2.63 * bodyBeat;
        up += 7.5 * head + 2.45 * hit;
        tilt += 6.8 * s * head;
        lock += eyes;
        shift -= w * 0.67;
        narrow += 0.12 * signal(0.12, 0.394, 0.48, 0.9);
        break;
      case 'recall':
        gx += 0.612 * s * eyes;
        gy += 0.61 * eyes;
        yaw += 0.344 * s * head;
        up += 10.6 * head;
        tilt -= 11 * s * head;
        shift -= 0.87 * w;
        twist += w * 2.9;
        lean -= bodyBeat * 2.81;
        left += brow * 0.69;
        right -= brow * 0.33;
        press += 0.56 * signal(-0.284, -0.076, 0.088, 0.32);
        break;
      case 'aside':
        gx += 0.32 * eyes * s;
        yaw += 0.412 * s * head;
        twist += 4.92 * w;
        shift += w * 0.69;
        break;
      case 'warm':
        left += 0.4 * brow;
        right += 0.54 * brow;
        smile += 0.91 * lift;
        narrow += 0.14 * lift;
        lean += 2.5 * bodyBeat;
        shift += 0.5 * w;
        tilt += head * 6.44 * s;
        corner += lift * 0.32 * s;
        lock += eyes;
        break;
      case 'assure':
        shift += 0.65 * w;
        lean += bodyBeat * 2.49;
        tilt -= head * 4.4 * s;
        up += head * 4.45 - 6.65 * hit;
        left += 0.8 * brow;
        right += 0.31 * brow;
        corner += lift * 0.88 * s;
        smile += 0.614 * lift;
        lock += eyes;
        break;
      case 'relief':
        lean -= bodyBeat * 3.05;
        bank += w * 1.42;
        up += head * 4.2;
        corner += s * lift * 0.51;
        narrow += 0.13 * lift;
        smile += lift;
        shift += w * 0.36;
        lock += eyes;
        break;
      case 'stress':
        sad += brow;
        tilt += head * 8.7 * s;
        up -= head * 5.4;
        lean += bodyBeat * 2.4;
        shift -= w * 0.55;
        narrow += brow * 0.158;
        strain += bodyBeat;
        gx -= s * 0.37 * eyes;
        gy -= 0.27 * eyes;
        press += 0.37 * brow;
        break;
      case 'wait':
        right += 0.32 * brow;
        press += brow;
        gy -= eyes * 0.23;
        up -= head * 2.36;
        twist -= w * 1.23;
        break;
    }
  }
  // The gaze anticipates the movement. The main stroke is keyed to the
  // word. A return to the lens leads the motion of the chin and hands.
  if (m) {
    const u = m.at,
      k = m.amount,
      w = (...v) => hold(u, ...v) * k;
    if (m.name === 'press' || m.name === 'squeeze') {
      const egg = m.name === 'press';
      const look = egg ? w(0.27, 0.496, 1.84, 2.079) : w(0.16, 0.394, 1.218, 1.45);
      const dip = egg ? w(0.396, 0.979, 1.839, 2.446) : w(0.33, 0.835, 1.264, 1.88);
      const load = egg ? w(0.51, 1.32, 1.46, 1.98) : w(0.29, 1, 1.14, 1.78);
      const hit = k * bell(u - (egg ? 1.39 : 1.1), 0.128);
      const fall = egg ? w(2.843, 3.066, 3.398, 3.698) : w(2.82, 3.04, 3.283, 3.512);
      const follow = egg ? w(2.966, 3.266, 3.475, 3.998) : w(2.93, 3.246, 3.39, 3.845);
      gx = mix(gx, egg ? 0.146 : -0.09, look) + fall * (egg ? 0.254 : -0.194);
      gy = mix(gy, -0.92, look) - 0.64 * fall;
      yaw += (egg ? 0.125 : -0.095) * dip + 0.081 * follow;
      up -= dip * 14.9 + 4.32 * hit + follow * 7.23;
      tilt += (egg ? 1 : -1) * (dip * 7.46 - 5.76 * follow);
      lean += dip * 3.1 + load * 3.12 + follow * 2.5;
      shift += (egg ? 1 : -1) * (0.52 * dip - 0.28 * follow);
      narrow += load * 0.075 + 0.083 * hit;
      left += 0.34 * dip - 0.64 * hit;
      right -= 0.43 * load;
      fix += look + fall;
    } else if (m.name === 'pick' || m.name === 'present' || m.name === 'measure') {
      const look = w(0.25, 0.49, 0.893, 1.08),
        head = w(0.408, 0.756, 0.985, 1.47);
      gx -= 0.46 * look;
      gy -= 0.54 * look;
      yaw -= 0.17 * head;
      up -= head * 6.18;
      tilt += 4.8 * head;
      twist -= 2.36 * head;
      left += 0.45 * head;
      fix += look;
    } else if (m.name === 'typing') {
      const look = w(0.314, 0.546, 1.135, 1.37),
        head = w(0.469, 0.92, 1.215, 1.773);
      gy -= 0.67 * look;
      up -= head * 10.4;
      lean += head * 2.45;
      fix += look;
    } else if (m.name === 'pointUp') {
      const lift = w(0.12, 0.69, 0.89, 1.65);
      twist += lift * 1.47;
      shift -= lift * 0.4;
      left += 0.52 * lift;
      tilt -= lift * 4.9;
    }
  }
  if (body) {
    const tiltBody = clamp(lean, -6, 8);
    p.ParamBodyAngleY += body * tiltBody;
    p.ParamBodyAngleX += body * twist;
    p.ParamBodyAngleZ += body * (bank - 1.12 * shift);
    p.ParamShoulderLiftR += body * (0.132 * strain + 0.046 * shift);
    p.ParamShoulderLiftL += body * (0.14 * strain - 0.042 * shift);
    if (!muted[2]) {
      p.ParamAngleY += body * clamp(up + tiltBody * 0.25, -22, 17);
      p.ParamAngleZ += body * clamp(tilt, -16, 16);
      p.ParamNeckTurn += body * clamp(yaw, -0.47, 0.47);
    }
    // Explicit travel owns the legs from the beginning to the end of the
    // take. In a stationary portrait the hips may settle over either foot.
    if (!quiet && !sess.cues?.some((c) => ['walk', 'run', 'jump'].includes(c.name)))
      stand(p, body, shift, tiltBody, twist);
    if (!muted[1] && envelope) {
      const release = body * (1 - clamp(p.ParamHost - 0.53) * 0.36);
      p.ParamArmOpenR += release * 0.044 * shift;
      p.ParamArmOpenL -= release * 0.041 * shift;
    }
  }
  if (bodyOnly) return;
  if (gaze) {
    const direct = clamp(lock) * (1 - clamp(fix));
    const turn = p.ParamNeckTurn * 0.415 + p.ParamAngleX * 0.0047 + p.ParamBodyAngleX * 0.019;
    gx -= direct * clamp(turn * 1.4, -0.17, 0.17);
    p.ParamEyeBallX = clamp(mix(p.ParamEyeBallX, gx + 0.17 * p.ParamEyeBallX, gaze), -0.95, 0.95);
    p.ParamEyeBallY = clamp(mix(p.ParamEyeBallY, gy + 0.14 * p.ParamEyeBallY, gaze), -0.96, 0.89);
    p.focusNear = clamp(fix) * gaze;
  }
  if (face) {
    p.micro = {
      brows: [right, left].map((v) => clamp(v * face, -1, 1)),
      sad: clamp(sad * face),
      corner: clamp(corner * face, -1, 1),
      smile: clamp(smile * face),
      press: clamp(press * face),
    };
    if (!muted[3]) {
      p.ParamEyeLOpen *= 1 - clamp(narrow * face, 0, 0.188);
      p.ParamEyeROpen *= 1 - clamp(narrow * face, 0, 0.194);
    }
  }
}
