import { mix, clamp, ramp } from './shape.mjs';
import { signs } from './signs.mjs';
import { activeInteraction } from './contacts.mjs';
import { gestureLength } from './motion.mjs';

export const cameras = { still: '固定', gentle: '舒缓', story: '多机位' };
export const angles = {
  opening: '走近跟拍',
  master: '正面中景',
  forward: '缓推近景',
  portrait: '正面特写',
  left: '左侧机位',
  right: '右侧机位',
  orbit: '弧线环绕',
  slide: '横向移镜',
  release: '拉回中景',
  two: '双手全景',
};
const round = (x) => Math.round(x * 1000) / 1000;
const entry = (time, kind) => ({ time, kind });
const spans = (shots, duration) => shots.map((s, i) => ({ ...s, until: shots[i + 1]?.time ?? duration }));
export function cutList(lines, duration, camera, cues = []) {
  const soft = camera === 'gentle',
    min = soft ? 6.4 : 3.28,
    target = soft ? 9.8 : 5.35;
  const events = cues.filter(
    (c) =>
      Object.hasOwn(signs, c.name) ||
      activeInteraction(c.name) ||
      ['question', 'compare', 'wave', 'reach', 'hand', 'emphasis', 'heart', 'thanks', 'shrug'].includes(c.name)
  );
  const starts = [0];
  const onset = (line) => {
    const normal = Math.max(0, line.from - Math.min(0.14, line.pauseIn * 0.4));
    const pre = events.find(
      (c) =>
        (Object.hasOwn(signs, c.name) ||
          activeInteraction(c.name) ||
          ['wave', 'question', 'compare', 'heart', 'thanks', 'reach'].includes(c.name)) &&
        c.time < normal &&
        normal < c.time + 1.1
    );
    return round(pre ? Math.max(0, pre.time - 0.08) : normal);
  };
  const marks = lines
    .map((line, i) => ({
      at: onset(line),
      weight:
        Math.min(0.62, Math.max(0, line.pauseIn)) * 3.5 +
        (['ask', 'doubt', 'reveal', 'contrast', 'point', 'regret', 'hope', 'tender', 'warning'].includes(
          line.intent
        )
          ? 1.15
          : 0) +
        (['greet', 'thanks'].includes(line.intent) ? 4.8 : 0) +
        0.55 * line.emphasis +
        (lines[i - 1]?.intent !== line.intent ? 0.31 : 0),
    }))
    .sort((a, b) => a.at - b.at);
  let cursor = 0;
  while (lines.length && duration - starts.at(-1) > min + 2.52) {
    const last = starts.at(-1);
    while (cursor < marks.length && marks[cursor].at < last + min) cursor++;
    let best = null;
    for (let i = cursor; i < marks.length; i++) {
      const { at, weight } = marks[i];
      if (at > duration - 2.52) break;
      if (at > last + target * 1.34 && best) break;
      const through = events.some((c) => at >= c.time + 0.43 && at < c.time + gestureLength(c.name) - 0.62);
      const merit = weight - Math.abs(at - last - target) * 0.74 - (through ? 2.3 : 0);
      if (!best || best.merit < merit) best = { at, merit };
    }
    if (!best) break;
    starts.push(best.at);
  }
  let side = 1;
  const cuts = [];
  for (const [index, from] of starts.entries()) {
    const until = starts[index + 1] ?? duration;
    const period = lines.filter((s) => s.from >= from - 0.08 && s.from < until);
    const line = period.reduce((a, b) => (a && a.priority >= b.priority ? a : b), null);
    const hands = events.filter((c) => c.time + gestureLength(c.name) - 0.32 > from && c.time + 0.35 < until);
    // Keep both palms in frame for the whole explanatory stroke, including
    // the result that is shown as the performer lifts their gaze again.
    const wide = hands.some((c) =>
      ['question', 'compare', 'wave', 'press', 'squeeze', 'openOut', 'measure', 'typing'].includes(c.name)
    );
    const personal = ['tender', 'regret', 'caution', 'reflect', 'point', 'hope'].includes(line?.intent);
    let kind;
    if (index === 0) kind = wide ? 'two' : duration < 6 && personal && !hands.length ? 'forward' : 'master';
    else if (index === starts.length - 1 && !wide)
      kind =
        hands.length && hands.some((c) => c.time + gestureLength(c.name) > until - 1.15)
          ? 'release'
          : 'forward';
    else if (soft) kind = index % 2 ? 'slide' : 'master';
    else if (wide) kind = 'two';
    else if (personal && hands.length && !hands.some((c) => c.name === 'reach')) kind = 'forward';
    else if (personal && !hands.length) kind = 'portrait';
    else if (index % 2 || ['ask', 'doubt', 'reveal'].includes(line?.intent)) {
      kind = side > 0 ? 'left' : 'right';
      side *= -1;
    } else kind = index % 4 === 0 ? 'orbit' : hands.length ? 'release' : 'forward';
    if (kind === cuts.at(-1)?.kind)
      kind = wide ? 'slide' : hands.length ? 'master' : kind === 'forward' ? 'portrait' : 'forward';
    const prior = cuts.at(-1)?.kind;
    if (['left', 'right', 'orbit'].includes(kind) && ['left', 'right', 'orbit'].includes(prior))
      kind = hands.length ? 'master' : 'portrait';
    cuts.push(entry(from, kind));
  }
  return spans(cuts, duration);
}
export function newShots(direction, camera, duration, cues) {
  if (camera === 'still') return { ...direction, camera };
  return { ...direction, camera, shots: cutList(direction.lines, duration, camera, cues) };
}
export function changeShot(shots, time, kind, duration) {
  if (!(time >= 0 && time < duration)) return shots;
  const index = shots.findIndex((s) => time >= s.time && time < s.until);
  if (index < 0) return shots;
  const list = shots.slice();
  if (!kind) {
    if (list.length === 1) return shots;
    list.splice(index, 1);
    if (index === 0) list[0] = { ...list[0], time: 0 };
  } else if (Object.hasOwn(angles, kind)) {
    if (time - list[index].time < 0.66 || list[index].until - time < 0.66)
      list[index] = entry(list[index].time, kind);
    else list.splice(index + 1, 0, entry(round(time), kind));
  }
  return spans(list, duration);
}

export function cameraAt(direction, t) {
  const shots = direction.shots;
  let lo = 0,
    hi = shots.length;
  while (lo + 1 < hi) {
    const pivot = (lo + hi) >> 1;
    if (shots[pivot].time <= t) lo = pivot;
    else hi = pivot;
  }
  const shot = shots[lo];
  return { ...shot, t, soft: direction.camera === 'gentle' };
}

// Lenses share the same floor, axis and headroom. Camera beats are evaluated
// from the playhead so a cut can be scrubbed in either direction. The actor
// does not turn just because the edit changes to a second camera.
export function compose(plan, perf, ratio) {
  const { kind, time, until, t, soft } = perf.lens;
  const f = clamp((t - time) / Math.max(0.01, until - time)),
    u = ramp(f, 0.045, 0.89);
  let span = 748,
    top = 1068,
    az = 0,
    elevation = 1,
    shift = 0,
    reach = 2050,
    safe = 535,
    push = 0.24;
  let floor = false;
  if (kind === 'opening' && !plan.desk) {
    const enter = ramp(t, 2.77, 5.96),
      land = ramp(t, 0.12, 2.96);
    const extent = perf.route?.extent || 0;
    const z = perf.route?.z || 0;
    const pivot = (1 - land) * 0.9 + 0.1;
    plan.centerZ = z * (0.07 + 0.93 * ramp(t, 2.51, 5.96));
    span = mix(1340 + Math.max(0, extent - 676) * 0.56, 752, enter);
    safe = mix(756, 553, enter);
    const fit = Math.max(span, safe / ratio);
    az = -10.2 * (1 - land);
    elevation = mix(4.25, 0.8, enter);
    shift = -0.058 * pivot * (1 - enter);
    top = mix(491 + fit * 0.5, 1068, enter);
    reach = mix(2110 + Math.max(0, extent - 676) * 0.8, 1930, enter);
    floor = enter < 0.62;
    push = enter * 0.51;
  } else {
    switch (kind) {
      case 'two':
        span = mix(858, 826, u);
        top = 1082;
        reach = 2310 - 156 * u;
        safe = 632;
        push = 0.13 + 0.16 * u;
        break;
      case 'left':
      case 'right': {
        const s = kind === 'left' ? 1 : -1;
        az = s * mix(28.5, 20.5, u);
        shift = s * mix(0.094, 0.072, u);
        elevation = mix(4.3, 1.55, u);
        span = mix(686, 651, u);
        top = 1068;
        reach = mix(2110, 1875, u);
        push = 0.59 + 0.17 * u;
        // A near hand subtends a larger angle than the face. Reserve
        // its room for the entire shot, never zoom on gesture boundaries.
        safe = 505 + (perf.wideHands ? 91 * ramp(ratio, 0.8, 0.62) : 0);
        break;
      }
      case 'orbit':
        az = mix(30, 4, ramp(f, 0.015, 0.965));
        shift = 0.078 * (1 - u);
        elevation = mix(-1.2, 2.3, u);
        span = mix(761, 694, u);
        top = 1064;
        reach = mix(2420, 2005, u);
        push = 0.39 + 0.29 * u;
        safe = 542;
        break;
      case 'slide':
        az = mix(-10.6, 7.8, u);
        shift = mix(0.1, -0.049, u);
        elevation = 2.5;
        span = 817;
        top = 1083;
        reach = 2310;
        push = 0.32;
        safe = 537;
        break;
      case 'release':
        span = mix(633, 813, u);
        top = mix(1050, 1082, u);
        shift = 0.043 * u;
        az = -0.8 - 8.3 * u;
        reach = mix(1790, 2250, u);
        push = 0.92 - 0.61 * u;
        safe = 556 + 42 * u;
        break;
      case 'portrait':
        span = mix(546, 515, u);
        top = 1045;
        elevation = 0.27;
        reach = mix(1950, 1740, u);
        push = 1.23 + 0.32 * u;
        safe = 433;
        break;
      case 'forward': {
        const closer = ramp(f, 0.02, 0.64);
        span = mix(694, 566, closer);
        top = mix(1064, 1040, closer);
        az = 4 * (1 - closer);
        shift = 0;
        elevation = mix(2.3, 0.36, closer);
        reach = mix(2005, 1670, closer);
        push = 0.68 + 0.49 * closer;
        safe = mix(542, 458, closer);
        break;
      }
      default:
        span = 758 - 23 * u;
        reach = 2230 - 92 * u;
        push = 0.28 + 0.11 * u;
        safe = 562;
    }
    if (soft) {
      span = mix(762, span, 0.6);
      az *= 0.43;
      shift *= 0.52;
      push *= 0.78;
    }
    if (perf.route) plan.centerZ = perf.route.z;
    if (plan.desk) {
      const room = ramp(span, 634, 740);
      span += 46 * room;
      top += 10 * room;
    }
  }
  const narrow = clamp((ratio - 0.53) / 0.94);
  const fit = Math.max(span, safe / ratio);
  plan.span = fit;
  plan.distance = reach;
  plan.yaw += az;
  plan.pitch += elevation - (plan.shot === 'full' ? 4.25 : 0);
  plan.push = push;
  plan.side = az / 30;
  plan.pan = shift;
  plan.perspective = true;
  plan.dx += shift * fit * ratio * (0.22 + 0.78 * narrow);
  plan.centerX =
    -3 + (plan.desk && plan.shot === 'half' ? clamp((ratio - 1.06) * 0.045, 0, 0.036) * fit * ratio : 0);
  plan.centerY = top - fit * 0.5;
  if (!floor) plan.centerY = Math.max(plan.centerY, 495);
  // Slide the desk and its reflection together, never slide the torso through it.
  if (plan.desk) plan.deskY = clamp(0.5 + (plan.centerY - 351) / fit, 0.77, 1.14);
  plan.deskY = Math.min(plan.deskY, 1.13);
  plan.below = floor;
  return plan;
}
