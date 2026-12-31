// 阿苗, the example that ships with the studio: a young gardener with a
// seedling growing out of the hair. Drawn for this repository, no reference.
const leaf = '#7cc46a', soil = '#5a4234';
export default {
  id: 'sprout', name: '阿苗',
  head: { width: 1.02, cheeks: 0.75, chin: 0.25, nose: 0.8 },
  skin: { color: '#ffdcc0', blush: '#ff9478', blushAmount: 0.6 },
  eyes: {
    x: 60, y: 104, width: 31, up: 31, down: 26, tilt: 0.4,
    iris: { rx: 23, ry: 27, top: '#2c4a33', bottom: '#8fd07c', pupil: '#16261b', rim: '#1f3626', glow: 0.55 },
    lash: { color: '#3b2f2a', weight: 0.95, wing: 0.7, lower: 0.3 },
  },
  brows: { color: '#5d8a63', y: 2, weight: 1.05, length: 0.85, tilt: 0 },
  mouth: { y: 41, width: 0.95, color: '#b4604e', lip: '#eea690' },
  ears: { style: 'human' },
  glasses: { color: '#8a5a33', r: 42, wire: 2.6, metal: 0.1, y: 105 },
  hair: {
    color: '#8ed1b2', tip: '#c9efd5', shadow: '#4f9a80', fade: [90, -60], volume: 1.02, cap: 9, seed: 12,
    hairline: [[0, 240], [38, 226], [66, 178], [92, 96], [130, 42], [180, 26]],
    locks: {
      bangs: { fan: { count: 7, from: -44, to: 46, jitter: 0.9, spread: 1.12, weave: 6, drop: -20 }, az: [10, 6, 0, -8], y: [330, 276, 214, 168], out: [4, 26, 31, 16], width: 52, depth: 21, shape: [0.35, 1, 0.9, 0.05], ridges: 4, tips: 0.3 },
      side: { fan: { count: 3, from: 50, to: 84, jitter: 0.6, weave: 5 }, az: [0, 4, 4, -4], y: [326, 238, 140, 66], out: [4, 26, 25, 12], width: 50, depth: 22, mirror: true, shape: [0.35, 1, 0.85, 0.05], ridges: 4, wave: [5, 0.8, 0.4] },
      crown: { fan: { count: 12, from: 60, to: 300, jitter: 0.6, weave: 8 }, az: [0, 4, 6, 2], y: [334, 290, 190, 86], out: [2, 20, 28, 20], width: 74, depth: 28, shape: [0.3, 1, 0.95, 0.06], ridges: 5, wave: [5, 0.8, 0] },
      nape: { fan: { count: 11, from: 96, to: 264, jitter: 1, weave: 9 }, az: [0, 3, 5], y: [170, 80, -4], out: [8, 22, 25], width: 58, depth: 24, shape: [0.6, 1, 0.05], ridges: 4 },
      flick: { fan: { count: 5, from: 100, to: 260, jitter: 1.4, weave: 10 }, az: [0, 8, 18], y: [120, 40, 6], out: [10, 30, 50], width: 28, depth: 15, shape: [0.5, 1, 0.05], fine: true },
      tuft: { fan: { count: 4, from: -60, to: 80, jitter: 1.2, weave: 6 }, az: [0, 6, 14], y: [326, 346, 336], out: [0, 10, 34], width: 26, depth: 15, shape: [0.6, 1, 0.05], fine: true },
    },
  },
  outfit: {
    top: { color: '#e9ad3f', trim: '#cf8f2a', collar: 'hood', length: 6, puffy: 0.6 },
    sleeve: { type: 'long', cuff: '#cf8f2a', wide: 3 },
    bottom: { type: 'shorts', color: '#6b5847', trim: '#584737', length: 118 },
    legs: { type: 'socks', color: '#f3ece0', top: 128 },
    shoes: { type: 'boot', color: '#5b8f77', sole: '#e9dfd0', accent: '#3f6a57' },
  },
  // The seedling belongs to the character, so every outfit keeps it.
  parts(k) {
    const g = k.joint(k.on('head'), 'Seedling', 4, 346, -8), stem = k.solid('#8fbf5f', 0.6), green = k.solid('#ffffff', 0.5);
    k.tube(g, 'Seedling_Stem', stem, [[0, -24, 0], [2, 14, 2], [0, 46, 4]], 4.4, { ns: 24, nc: 10 });
    for (const s of [-1, 1]) k.blade(g, 'Seedling_Leaf_' + s, green, { spine: [[0, 43, 4], [s * 22, 66, 9], [s * 54, 76, 12], [s * 82, 62, 10]], width: [2, 21, 23, 0.5], thick: 5, normal: [s * -0.3, 0.95, 0.25], color: leaf, under: '#a8dd8f', rim: '#94d27e', cup: 0.25 });
    return (p) => { const t = p.clock ?? 0; g.rotation.set(0.03 * k.sin(t * 1.9), 0, 0.05 * k.sin(t * 1.4) + (p.follow?.crownX ?? 0) * 0.02); };
  },
  looks: {
    garden: {
      name: '园丁卫衣', label: '卫衣', tint: '#d99a2f',
      parts(k) {
        const chest = k.on('chest'), patch = k.cloth('#f6d48a'), green = k.solid('#ffffff', 0.6);
        k.coat(chest, 'Kangaroo_Pocket', patch, 44, 18, (u, v) => { const a = k.mix(-0.72, 0.72, u) * (1 - 0.2 * v ** 2), y = k.mix(324, 392, v); return [...k.torso(a, y, 3.6 - 2.4 * k.abs(2 * u - 1) ** 6), [1, 1, 1], u, v]; });
        k.blade(chest, 'Chest_Leaf', green, { spine: [k.torso(0.33, 440, 6), k.torso(0.36, 456, 7.5), k.torso(0.4, 474, 6)], width: [1, 11, 0.5], thick: 2, normal: [0.35, 0, 1], color: leaf, rim: '#5da24d' });
      },
    },
    rain: {
      name: '雨天外套', label: '雨衣', tint: '#3f7fa8',
      outfit: {
        top: { color: '#4d93bd', trim: '#f2c84b', collar: 'shirt', length: 62, puffy: 0.3, buttons: 4, buttonColor: '#f2c84b' },
        sleeve: { type: 'long', color: '#4d93bd', cuff: '#f2c84b', wide: 5 },
        bottom: { type: 'trousers', color: '#3d4a5c', trim: '#2f3a49' },
        shoes: { type: 'boot', color: '#f2c84b', sole: '#e5dccb', accent: '#d8a92c' },
      },
    },
  },
};
