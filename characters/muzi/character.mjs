// Muzi · dark waves, round frames and the studio overshirt.
// The hair guides use head-local coordinates. Garments share the studio rig.
import { collar, cardigan } from './tailoring.mjs';
import { rider } from './rider.mjs';

const navy = '#414152', piping = '#353443', wine = '#882f34';

function watch(k) {
  const wrist = k.joint(k.on('forearmL'), 'Muzi_Watch', 0, -80, 0);
  const rim = k.solid('#b19a79', 0.32, 0.66);
  k.cylinder(wrist, 'Muzi_Band', k.solid('#49463b', 0.74), [0, 0, 0], 24.5, 12);
  const face = k.joint(wrist, 'Watch_Frame', 22, 0, 10);
  face.rotation.y = 1.12;
  k.cylinder(face, 'Watch_Bezel', rim, [0, 0, 0], 12.1, 4.4).rotation.x = Math.PI / 2;
  k.cylinder(face, 'Watch_Dial', k.solid('#202127', 0.29), [0, 0, 2.3], 10.7, 1).rotation.x = Math.PI / 2;
  k.tube(face, 'Watch_Hands', rim, [[-4, 5, 3], [0, 0, 3], [6, 3, 3]], 0.6);
}

function overshirt(k) {
  collar(k, false);
  const chest = k.on('chest');
  const edge = k.cloth(piping, { weave: 'twill' });
  const shell = k.cloth(navy, { weave: 'twill' });
  const white = k.cloth('#fff4e6', { weave: 'jersey' });
  const path = (a, lo, hi, lift) => Array.from({ length: 28 }, (_, i) => {
    const y = k.mix(lo, hi, i / 27);
    return k.torso(a(y), y, lift);
  });
  const opening = (y) => 0.19 + 0.11 * k.ramp(y, 394, 540) + 0.06 * k.ramp(y, 358, 298);
  k.coat(chest, 'Ivory_Tee', white, 26, 54, (u, v) => {
    const y = k.mix(310, 561, v);
    return k.torso((2 * u - 1) * opening(y), y, 2.4);
  });
  for (const s of [-1, 1]) {
    const a = (y) => s * opening(y);
    k.tube(chest, 'Front_Binding_' + s, edge, path(a, 303, 552, 3.6), 2.4);
    k.stitch(chest, 'Front_Stitch_' + s, path((y) => a(y) + s * 0.055, 307, 521, 3.2),
      { color: '#998477', length: 3.1, gap: 2.4, r: 0.44 });
  }
  for (const y of [333, 391, 449, 507]) {
    const p = k.torso(-opening(y) - 0.14, y, 4.1);
    k.oval(chest, 'Pearl_' + y, k.solid('#e7cab4', 0.33, 0.18), p, [4.6, 4.6, 2.1]);
  }
  k.coat(chest, 'Patch_Pocket', shell, 14, 18, (u, v) =>
    k.torso(0.43 + u * 0.5, 391 + 48 * v - 5 * Math.sin(Math.PI * u) * (1 - v), 3 + 1.2 * Math.sin(Math.PI * u)));
  k.tube(chest, 'Pocket_Welt', edge,
    Array.from({ length: 15 }, (_, i) => k.torso(0.43 + i / 28, 438, 5)), 1.65);
}

export default {
  id: 'muzi', name: '木子',
  head: { width: 1, cheeks: 0.04, chin: 0.04, nose: 1, neck: 1 },
  skin: { finish: 'fine', color: '#ffd3b7', blush: '#f59472', blushAmount: 0.46, bright: 0.12, depth: 0.48 },
  eyes: {
    x: 64.86, y: 112, width: 33.43, up: 27.36, down: 22.04, tilt: -1.72, round: 0.23,
    iris: { dx: 2, rx: 22, ry: 25.5, top: '#45091a', bottom: '#e81f36', pupil: '#1f0c12', rim: '#4d121d', glow: 0.5, spark: 0.16 },
    lash: { color: '#261c22', weight: 0.88, wing: 0.58, lower: 0.19 },
  },
  brows: { finish: 'combed', color: '#413032', y: 1, weight: 1.46, length: 1.07, tilt: 0 },
  mouth: { y: 41, width: 1, color: '#ae7153', line: 0.86, lip: '#f0b697' },
  ears: { style: 'human' },
  glasses: { color: '#695b54', x: 63.75, y: 109.8, r: 44.8, tall: 0.961, wire: 1.92, metal: 0.71 },
  hair: {
    finish: 'v15', color: '#473135',
  },
  outfit: {
    top: { color: navy, trim: navy, collar: 'none', length: 1, weave: 'twill', puffy: 0.32 },
    sleeve: { type: 'long', cuff: piping, wide: 1.4 },
    bottom: { type: 'trousers', color: '#302d36', weave: 'twill' },
    shoes: { type: 'sneaker', color: '#faf1e5', sole: '#e9ded2', accent: '#92877c' },
  },
  // Both shirts have custom collars constructed in parts().
  has: ['watch', 'collar'],
  looks: {
    // The first look is the one Muzi opens in. Saved takes find theirs by ID.
    midnight: {
      name: '夜行', label: '夜行', tint: '#25252a', parts: rider,
      glasses: { color: '#b08f5e', metal: 0.8 },
      outfit: {
        top: { color: '#25252a', trim: '#1d1d21', weave: 'leather', trimWeave: 'leather', length: 0, puffy: 0.3 },
        sleeve: { color: '#25252a', cuff: '#1d1d21', weave: 'leather', wide: 1.8 },
        bottom: { color: '#37363b', weave: 'twill' },
        shoes: { type: 'boot', color: '#26262a', weave: 'leather', sole: '#17171a', accent: '#3a3a40' },
      },
    },
    host: { name: '演播室', label: '演播室', tint: navy, parts: (k) => { watch(k); overshirt(k); } },
    cosy: {
      name: '咖啡馆', parts: (k) => { watch(k); cardigan(k); }, label: '咖啡馆', tint: wine,
      outfit: {
        top: { color: wine, trim: wine, collar: 'none', length: 1, weave: 'marled', puffy: 0.5 },
        sleeve: { cuff: '#6e252d', weave: 'cable', wide: 2.6 },
        bottom: { color: '#575346', weave: 'corduroy' },
      },
    },
  },
};
