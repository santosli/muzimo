// Ready haircuts to start from. Pick the nearest one, spread it into the
// pack, then change single locks:
//   hair: { ...hairdos.bob, color: '#3a2c28', locks: { ...hairdos.bob.locks, fringe: {…} } }
// Angles run around the head: 0 is the face, 90 her left ear, 180 the back.
// Heights are measured from the chin (0) to the crown (315). Shoulders are
// near -60, the waist near -250, the knees near -420.
const fringe = {
  // Straight across, just above the eyes.
  full: { fan: { count: 11, from: -51, to: 51, jitter: 0.3, spread: 1.06, weave: 4 }, az: [0, 0, 0], y: [332, 268, 152], out: [3, 27, 18], width: 47, depth: 19, shape: [0.35, 1, 0.8], ridges: 3 },
  // Loose pointed pieces.
  choppy: { fan: { count: 7, from: -46, to: 48, jitter: 0.9, spread: 1.12, weave: 6, drop: -18 }, az: [8, 5, 0, -6], y: [331, 278, 214, 164], out: [4, 26, 30, 16], width: 52, depth: 21, shape: [0.35, 1, 0.9, 0.05], ridges: 4 },
  // Swept from a parting on the figure's left over to the right.
  swept: { fan: { count: 6, from: 34, to: -34, jitter: 0.4, weave: 5 }, az: [10, -4, -22, -36], y: [330, 288, 226, 166], out: [4, 25, 30, 18], width: 56, depth: 22, shape: [0.35, 1, 0.9, 0.06], ridges: 5 },
  // Parted in the middle, forehead showing.
  curtain: { fan: { count: 3, from: 6, to: 30, jitter: 0.3, weave: 5 }, az: [2, 16, 34, 44], y: [332, 286, 208, 120], out: [4, 26, 32, 18], width: 50, depth: 21, mirror: true, shape: [0.35, 1, 0.9, 0.06], ridges: 4 },
};
const cap = { cap: 9, volume: 1.02, hairline: [[0, 240], [38, 226], [66, 178], [92, 96], [130, 42], [180, 26]] };
// The rounded shell of locks every cut has, crown to `low`.
const crown = (low, more = {}) => ({ fan: { count: 13, from: 56, to: 304, jitter: 0.4, weave: 7 }, az: [0, 2, 3, 0], y: [334, 286, 190, low], out: [2, 20, 28, 20], width: 72, depth: 27, shape: [0.3, 1, 0.98, 0.3], ridges: 5, ...more });
const side = (low, more = {}) => ({ fan: { count: 3, from: 50, to: 82, jitter: 0.4, weave: 5 }, az: [0, 3, 3, 0], y: [326, 238, 140, low], out: [4, 26, 26, 14], width: 48, depth: 21, mirror: true, shape: [0.35, 1, 0.9, 0.08], ridges: 4, ...more });

// Combed up from the hairline to the crown, for buns and tails.
const up = {
  sides: { fan: { count: 3, from: 46, to: 88, jitter: 0.1, weave: 3 }, az: [0, 0, 0], y: [142, 226, 318], out: [6, 17, 8], width: 78, depth: 17, mirror: true, shape: [0.8, 1, 0.45], ridges: 6, sway: 0 },
  nape: { fan: { count: 9, from: 104, to: 256, jitter: 0.1, weave: 3 }, az: [0, 0, 0, 0], y: [26, 110, 220, 318], out: [3, 15, 17, 8], width: 74, depth: 17, shape: [0.85, 1, 1, 0.45], ridges: 6, sway: 0 },
};

// Short curls: every lock leaves the scalp, turns once and hangs. Rings of
// them cover the head, each a little different in size and direction.
export function ringlets({ size = 1, seed = 11.7, front = 206, low = 62 } = {}) {
  const rand = (n) => { const v = Math.sin(n * 127.1 + seed) * 43758.5453; return v - Math.floor(v); };
  const steps = [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6), out = {};
  const shape = [0.6, 1, 1, 0.92, 0.75, 0.45, 0.04];
  const add = (name, n, o, k) => { out[name] = { ...o, width: (34 + 12 * rand(n + 500)) * k, depth: 25 * k, shape, ridges: 4, fine: true, tone: (rand(n) - 0.5) * 0.24 }; };
  // Sides and back: out from the scalp, one turn, then down.
  const rings = [[284, 14, -168, 168, 42], [246, 15, 44, 316, 42], [front, 15, 57, 303, 40], [front - 32, 13, 62, 298, 36], [front - 68, 11, 106, 254, 34], [front - 104, 10, 112, 248, 28], [low, 9, 118, 242, 20]];
  rings.forEach(([y, count, a, b, lift], r) => {
    for (let i = 0; i < count; i++) {
      const n = 31 * r + i, way = rand(n + 50) > 0.5 ? 1 : -1, k = size * (0.8 + 0.36 * rand(n)), from = way > 0 ? 0 : Math.PI, R = 20 * k;
      const az = a + ((b - a) * i) / (count - 1) + (rand(n + 7) - 0.5) * 9, y0 = y + (rand(n + 90) - 0.5) * 18, f = (u) => from + way * u * 4.4;
      add(`curl${r}_${i}`, n, { az: steps.map((u) => az + (R * (Math.cos(f(u)) - Math.cos(from))) / 2.7), y: steps.map((u) => y0 + R * Math.sin(f(u)) - 32 * u * k), out: steps.map((u) => 6 + lift * Math.sin(Math.min(1, u * 1.5) * 1.57) * k) }, k);
    }
  });
  // The top: arches lying on the crown. Heights stay under 338, where the
  // scalp closes and every angle is the same point.
  for (const [r, y, count, tall] of [[0, 333, 6, 38], [1, 320, 10, 42], [2, 303, 13, 40]]) {
    const wide = 146 * Math.sqrt(1 - ((y - 178) / 160) ** 2) + 24;
    for (let i = 0; i < count; i++) {
      const n = 400 + 31 * r + i, way = rand(n + 50) > 0.5 ? 1 : -1, k = size * (0.8 + 0.42 * rand(n)), az = (i / count) * 360 + 22 * rand(n + 7);
      add(`top${r}_${i}`, n, { az: steps.map((u) => az + way * ((56 * k) / wide) * 57 * (u + 0.16 * Math.sin(u * 6.28))), y: steps.map((u) => y - 10 * u * k), out: steps.map((u) => 5 + tall * k * Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.98)) ** 0.8) }, k * 0.92);
    }
  }
  // A ragged fringe of single locks.
  [-50, -37, -25, -13, -1, 12, 26, 40, 52].forEach((az, i) => {
    const way = i % 2 ? 1 : -1, end = front - 6 + 34 * (rand(i + 700) - 0.5), n = 800 + i;
    out['fringe_' + i] = { az: [az - 3, az + 2 * way, az + 6 * way, az + 3 * way, az - 4 * way], y: [0, 0.28, 0.55, 0.8, 1].map((t) => 314 - (314 - end) * t), out: [6, 34, 42, 30, 20], width: 34 * size, depth: 22, shape: [0.6, 1, 1, 0.8, 0.05], ridges: 3, fine: true, tone: (rand(n) - 0.5) * 0.16 };
  });
  return out;
}

export const hairdos = {
  // 利落短发：耳朵露出来，后颈干净
  short: {
    ...cap, hairline: [[0, 244], [40, 230], [66, 186], [92, 130], [130, 74], [180, 60]],
    locks: {
      fringe: fringe.swept,
      side: side(112, { fan: { count: 2, from: 54, to: 74, jitter: 0.4, weave: 4 }, y: [326, 250, 176, 112], width: 44 }),
      crown: crown(72, { shape: [0.3, 1, 0.95, 0.08] }),
      nape: { fan: { count: 9, from: 104, to: 256, jitter: 0.6, weave: 5 }, az: [0, 2, 2], y: [160, 90, 26], out: [8, 16, 9], width: 50, depth: 20, shape: [0.6, 1, 0.1], ridges: 4 },
    },
  },
  // 炸毛短发：一撮撮尖的，男孩和元气角色
  spiky: {
    ...cap, volume: 1.03,
    locks: {
      fringe: fringe.choppy,
      side: side(64, { fan: { count: 3, from: 50, to: 84, jitter: 0.8, weave: 6 }, shape: [0.35, 1, 0.85, 0.04], wave: [6, 0.8, 0.4] }),
      crown: crown(70, { fan: { count: 12, from: 58, to: 302, jitter: 1, weave: 10 }, shape: [0.3, 1, 0.9, 0.04], out: [2, 22, 32, 34] }),
      spikes: { fan: { count: 9, from: -165, to: 155, jitter: 0.8, weave: 9 }, az: [0, 3, 8], y: [306, 322, 318], out: [2, 32, 84], width: 70, depth: 34, shape: [0.7, 1, 0.04], ridges: 4, wave: [4, 0.5, 0] },
      ring: { fan: { count: 11, from: 62, to: 298, jitter: 0.8, weave: 9 }, az: [0, 3, 9], y: [262, 238, 196], out: [10, 38, 74], width: 66, depth: 30, shape: [0.6, 1, 0.04], ridges: 4 },
      flicks: { fan: { count: 9, from: 92, to: 268, jitter: 1.3, weave: 12 }, az: [0, 6, 14], y: [150, 66, 26], out: [10, 32, 60], width: 40, depth: 20, shape: [0.6, 1, 0.04], fine: true },
    },
  },
  // 波波头：齐刘海，发尾到下巴往里收
  bob: {
    ...cap, volume: 1.03,
    locks: {
      fringe: fringe.full,
      side: side(-6, { out: [4, 27, 34, 20], width: 54, shape: [0.35, 1, 1, 0.55] }),
      crown: crown(66),
      under: { fan: { count: 13, from: 78, to: 282, jitter: 0.25, weave: 5 }, az: [0, 0, 0, 0], y: [196, 110, 34, -14], out: [12, 32, 36, 14], width: 66, depth: 25, shape: [0.6, 1, 1, 0.6], ridges: 5, sway: 0.7 },
    },
  },
  // 披肩长发：到腰，发尾微卷
  long: {
    ...cap,
    locks: {
      fringe: fringe.full,
      side: side(-150, { fan: { count: 2, from: 56, to: 74, jitter: 0.4, weave: 6 }, az: [0, 2, 0, -4], y: [326, 220, 40, -150], out: [4, 27, 26, 22], width: 40, shape: [0.35, 1, 0.9, 0.05], wave: [8, 1, 0.5] }),
      crown: crown(60),
      back: { fan: { count: 13, from: 96, to: 264, jitter: 0.7, weave: 8 }, az: [0, 0, 0, 0, 0], y: [240, 110, -40, -170, -290], out: [10, 28, 34, 44, 40], width: 62, depth: 22, shape: [0.5, 1, 1, 0.85, 0.05], ridges: 5, wave: [12, 1.1, 0] },
      inner: { fan: { count: 9, from: 104, to: 256, jitter: 0.6, weave: 5 }, az: [0, 0, 0, 0], y: [150, 0, -120, -240], out: [4, 10, 16, 14], width: 70, depth: 16, shape: [0.7, 1, 0.9, 0.05], under: true },
    },
  },
  // 高马尾：头发往后收，后脑扎一束
  ponytail: {
    ...cap,
    locks: {
      fringe: fringe.curtain,
      side: { fan: { count: 1, from: 62, to: 62, jitter: 0 }, az: [0, 4, 2, -4], y: [300, 200, 90, -30], out: [6, 24, 22, 12], width: 26, depth: 14, mirror: true, shape: [0.4, 1, 0.8, 0.04], ridges: 3, wave: [6, 0.9, 0.4] },
      ...up,
      tail: { fan: { count: 7, from: 160, to: 200, jitter: 0.7, weave: 12 }, az: [0, 0, 0, 0, 0], y: [282, 296, 176, 20, -130], out: [6, 74, 100, 84, 62], width: 50, depth: 34, shape: [0.45, 0.85, 1, 0.9, 0.05], ridges: 5, wave: [10, 0.9, 0.3], sway: 1.3, hang: 0.4 },
    },
  },
  // 双马尾
  twintails: {
    ...cap,
    locks: {
      fringe: fringe.full,
      side: { fan: { count: 1, from: 58, to: 58, jitter: 0 }, az: [0, 2, 0, -3], y: [312, 214, 100, 6], out: [5, 26, 24, 14], width: 30, depth: 16, mirror: true, shape: [0.4, 1, 0.85, 0.04], ridges: 3 },
      parted: { fan: { count: 7, from: 104, to: 256, jitter: 0.1, weave: 3 }, az: [0, 0, 0, 0], y: [334, 286, 150, 30], out: [2, 16, 17, 5], width: 82, depth: 18, shape: [0.35, 1, 1, 0.8], ridges: 6, sway: 0 },
      over: { fan: { count: 3, from: 60, to: 96, jitter: 0.1, weave: 3 }, az: [0, 2, 6], y: [330, 278, 196], out: [2, 18, 12], width: 70, depth: 19, mirror: true, shape: [0.35, 1, 0.5], ridges: 5, sway: 0 },
      tails: { fan: { count: 5, from: 100, to: 118, jitter: 0.7, weave: 10 }, az: [0, 2, 2, 0, -2], y: [204, 216, 80, -80, -230], out: [8, 62, 82, 74, 62], width: 48, depth: 32, mirror: true, shape: [0.45, 0.85, 1, 0.85, 0.05], ridges: 4, wave: [12, 1.1, 0.4], sway: 1.4, hang: 0.5 },
    },
  },
  // 丸子头：全部盘上去
  bun: {
    ...cap,
    locks: {
      fringe: fringe.curtain,
      ...up,
      wisps: { fan: { count: 1, from: 64, to: 64, jitter: 0 }, az: [0, 3, 0], y: [236, 120, 22], out: [8, 20, 14], width: 15, depth: 9, mirror: true, shape: [0.5, 1, 0.04], ridges: 2, wave: [7, 1, 0.6] },
    },
    bun: { y: 352, z: -28, size: 62 },
  },
  // 短卷毛：一圈圈小卷贴着头，露出耳朵
  mop: {
    ...cap, cap: 12, volume: 1.03, gloss: 0.55, hairline: [[0, 240], [40, 230], [62, 190], [88, 138], [118, 72], [180, 40]],
    locks: {
      base: { fan: { count: 14, from: 48, to: 312, jitter: 0.5, weave: 5 }, az: [0, 5, -3, 4], y: [334, 280, 206, 130], out: [2, 16, 20, 14], width: 62, depth: 26, shape: [0.35, 1, 1, 0.4], ridges: 3, wave: [7, 1.4, 0], under: true },
      ...ringlets(),
    },
  },
  // 蓬松卷发
  curly: {
    ...cap, volume: 1.03,
    locks: {
      fringe: { fan: { count: 9, from: -52, to: 52, jitter: 1, weave: 9 }, az: [6, 8, -4, 8], y: [328, 274, 220, 182], out: [6, 34, 44, 22], width: 44, depth: 30, shape: [0.5, 1, 1, 0.3], ridges: 3, wave: [10, 1.6, 0] },
      crown: { fan: { count: 15, from: 50, to: 310, jitter: 0.9, weave: 10 }, az: [0, 8, -4, 8], y: [335, 294, 206, 120], out: [2, 26, 38, 26], width: 58, depth: 36, shape: [0.35, 1, 1, 0.35], ridges: 3, wave: [12, 1.6, 0] },
      lower: { fan: { count: 14, from: 66, to: 294, jitter: 1, weave: 10 }, az: [0, 8, -4, 8], y: [206, 142, 82, 22], out: [16, 38, 40, 20], width: 52, depth: 34, shape: [0.6, 1, 1, 0.3], ridges: 3, wave: [12, 1.6, 0.8] },
    },
  },
};
export const fringes = fringe;

// Copy a lock off the approved look. Measure its points on the front picture,
// across and up from the chin, and `over` finds how far forward the hair is
// there; `out` floats it above. Read the depth off the side picture instead
// for anything that leaves the head, and write that point as [x, y, z].
//   const { over, behind } = tracer({ top: 322 });
//   locks: { bang: { at: [over(0, 296), over(-32, 255, 4), over(-40, 202, 2)], width: 40 } }
export function tracer({ width = 1, volume = 1, top = 338 } = {}) {
  const dome = (y) => (y > 178 ? Math.sqrt(Math.max(0, 1 - ((y - 178) / (top - 178)) ** 2)) : 1);
  const at = (deep) => (x, y, out) => {
    const rx = 143 * width * volume * dome(y) + out, rz = deep * volume * dome(y) + out;
    return [x, y, rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) - 5];
  };
  const front = at(150), back = at(147);
  return { over: (x, y, out = 4) => front(x, y, out), behind: (x, y, out = 4) => { const p = back(x, y, out); return [p[0], p[1], -10 - p[2]]; } };
}
