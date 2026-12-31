import { clamp, mix, ramp } from './shape.mjs';
export const targets = {
  Wrist_R: '右手',
  Wrist_L: '左手',
  Head: '头部',
  Chest: '胸腔',
  Hips: '骨盆',
  Ankle_R: '右脚',
  Ankle_L: '左脚',
  Shoulder_R: '右肩',
  Shoulder_L: '左肩',
};
// Offsets are in millimetres or degrees. Wrist and ankle pins are world
// points, so moving the spine never moves a pinned target.
export const bounds = (name) =>
  name.startsWith('Wrist')
    ? [
        [-305, 305],
        [165, 755],
        [-4800, 4800],
        [-140, 140],
        [-80, 80],
      ]
    : name.startsWith('Ankle')
      ? [
          [-181, 181],
          [60, 220],
          [-4800, 4800],
          [-36, 43],
          [-55, 55],
        ]
      : name === 'Hips'
        ? [
            [-48, 48],
            [-102, 0],
            [-45, 45],
            [-20, 20],
            [-8, 8],
          ]
        : name.startsWith('Shoulder')
          ? [
              [-9, 9],
              [-9, 24],
              [-12, 24],
              [-20, 20],
              [-10, 10],
            ]
          : [
              [-32, 32],
              [-22, 24],
              [-22, 22],
              [-16, 16],
              [-14, 14],
            ];
export function validPin(name, v) {
  if (!Object.hasOwn(targets, name) || !Array.isArray(v) || v.length !== 5 || !v.every(Number.isFinite))
    return null;
  const ranges = bounds(name);
  return v.map((x, i) => clamp(x, ...ranges[i]));
}
export function poseKeys(input) {
  if (!Array.isArray(input)) return [];
  const rec = new Map();
  for (const row of input.slice(-720)) {
    if (!row || !Number.isFinite(row.t) || row.t < 0 || row.t > 43200 || !Object.hasOwn(targets, row.node))
      continue;
    const v = validPin(row.node, row.v);
    if (!v) continue;
    const t = Math.round(row.t * 1000) / 1000;
    rec.set(row.node + '/' + t, { node: row.node, t, v, hold: row.hold === true, off: row.off === true });
  }
  return [...rec.values()].sort((a, b) => a.t - b.t);
}
export function spanKeys(keys, t) {
  const out = {};
  if (!keys?.length) return out;
  for (const node of Object.keys(targets)) {
    let a, b;
    for (const k of keys) {
      if (k.node !== node) continue;
      if (k.t <= t) a = k;
      else {
        b = k;
        break;
      }
    }
    if (!a || !b || a.off || b.off || (!a.hold && b.t - a.t > 2.1)) {
      if (a && !a.off) {
        const to = b?.off ? b.t : a.t + 0.96;
        const w = a.hold && !b?.off ? 1 : ramp(t, to, Math.max(a.t, to - 0.46));
        if (w > 0) out[node] = { v: a.v, w };
      }
      if (!out[node] && b && !b.off && t > b.t - 0.64)
        out[node] = { v: b.v, w: ramp(t, Math.max(a?.t || 0, b.t - 0.64), b.t) };
      continue;
    }
    const f = a.hold ? ramp(t, Math.max(b.t - 0.55, a.t), b.t) : ramp(t, a.t, b.t);
    out[node] = { w: 1, v: a.v.map((v, i) => mix(v, b.v[i], f)) };
  }
  return out;
}
export function mirrorPin(node, v) {
  const name = node.replace(/_[RL]$/, (end) => (end === '_R' ? '_L' : '_R'));
  const factors =
    node === 'Hips'
      ? [-1, 1, 1, -1, -1]
      : node.startsWith('Ankle')
        ? [-1, 1, 1, 1, -1]
        : node.startsWith('Wrist')
          ? [-1, 1, 1, 1, -1]
          : [-1, 1, -1, -1, 1];
  return {
    node: name,
    v: validPin(
      name,
      v.map((x, i) => x * factors[i])
    ),
  };
}
export function putPin(keys, row) {
  return poseKeys([...(keys || []).filter((k) => k.node !== row.node || Math.abs(k.t - row.t) > 0.035), row]);
}
