// Two versions of Muzi's turned collar. The outside, facing and fine
// stitching use the same stations and follow the chest's shoulder motion.
export function collar(k, blue) {
  const root = k.on('chest');
  const cloth = k.cloth(blue ? '#bfcfe3' : '#444354', { weave: blue ? 'poplin' : 'twill' });
  const border = k.cloth(blue ? '#b2c1d9' : '#333344');
  const thread = k.solid(blue ? '#e4e0d7' : '#847264', 0.78);
  const first = blue ? 1.8 : 14;
  const z = blue ? 72 : 69;
  const hem = [k.vec(first, 544, 54)];
  function arc(n, a, b, end) {
    const curve = new k.T.CubicBezierCurve3(hem.at(-1), k.vec(...a), k.vec(...b), k.vec(...end));
    for (let i = 1; i <= n; i++) hem.push(curve.getPoint(i / n));
  }
  arc(24, [first + 8, 536, 61], [26, 522, z - 1], [32, 512, z]);
  arc(4, [33, 510.5, z], [34, 510, z], [36, 510.8, z - 0.3]);
  arc(22, [46, 514.8, z - 1.8], [57, 521, 62], [63, 530, 52]);
  arc(32, [69, 539, 42], [70, 551, 22], [66, 556, 2]);
  arc(30, [62, 561, -18], [52, 562, -37], [34, 561, -46]);
  arc(24, [22, 560.3, -52], [11, 559, -54], [0, 559, -54]);
  const count = hem.length - 1;
  for (const s of [-1, 1]) {
    const label = s > 0 ? 'L' : 'R';
    const edge = (i, v, lift = 0) => {
      const a = k.mix(blue ? 0.042 : 0.34, k.PI, i / count);
      const top = k.vec(42 * k.sin(a), 560 + 14 * k.ramp(i, 0, 90), 45 * k.cos(a));
      const p = hem[i].clone().lerp(top, v);
      const d = lift + 1.4 * k.sin(v * k.PI);
      return [i === count ? 0 : s * (p.x + d * k.sin(a)), p.y + 0.48 * lift, p.z + d * k.cos(a)];
    };
    const strip = (name, mat, rows, fn, reverse = false) =>
      k.coat(root, name + '_' + label, mat, count, rows, (u, v, i) =>
        [...fn(i, v), null, u * 3, v * 0.62], { flip: (s < 0) !== reverse });
    strip('Collar', cloth, 18, (i, v) => edge(i, v));
    strip('Facing', cloth, 18, (i, v) => edge(i, v, -1.43), true);
    for (const v of [0, 1]) strip('Rolled_' + v, border, 5, (i, t) => {
      const p = edge(i, v, -1.43 * t);
      p[1] += (v - 0.5) * k.sin(t * k.PI);
      return p;
    }, !v);
    k.coat(root, 'Collar_End_' + label, border, 18, 3, (v, t, i) => edge(0, i / 18, -1.43 * t), { flip: s < 0 });
    strip('Pick', thread, 3, (i, v) => edge(i, 0.111 + (v - 0.5) * 0.012, 0.21));
  }
}

export function cardigan(k) {
  const root = k.on('chest');
  const shirt = k.cloth('#bfcfe3', { weave: 'poplin' });
  const binding = k.cloth('#762329', { weave: 'rib' });
  const fabric = (u, v, h) => k.torso(u * Math.pow(v, 1.22) * 0.61, 454 + v * 108, h);
  k.coat(root, 'Oxford', shirt, 32, 40, (u, v) => fabric(2 * u - 1, v, 2.5));
  for (const s of [-1, 1]) {
    k.coat(root, 'Knit_Binding_' + s, binding, 8, 54, (u, v) => {
      const y = k.mix(301, 532, v);
      const opening = Math.max(0, (y - 454) / 108) ** 1.22 * 0.61;
      return k.torso(s * (opening + u * 0.15), y, (3.2 + 1.6 * k.sin(k.PI * u)) * (1 - 0.83 * k.ramp(y, 511, 531)));
    }, { flip: s < 0 });
  }
  for (const y of [328, 383, 438]) {
    const p = k.torso(0, y, 6.3);
    k.oval(root, 'Wood_' + y, k.solid('#bd844a', 0.5), p, [7, 7, 3]);
    for (const x of [-1.8, 1.8]) for (const dy of [-1.8, 1.8]) {
      k.oval(root, 'Hole_' + [y, x, dy].join('_'), k.solid('#53311e'), [x, y + dy, p[2] + 2.78], [0.82, 0.82, 0.45]);
    }
  }
  // The button tab overlaps both front edges behind the collar.
  k.coat(root, 'Button_Tab', shirt, 12, 8, (u, v) =>
    [(u - 0.5) * 18, 540 + 19.4 * v, 51.6 - 8.8 * v, [0.72, 0.72, 0.72], u * 0.29, v * 0.3]);
  collar(k, true);
  for (const s of [-1, 1]) {
    k.oval(k.on('head'), 'Stud_' + s, k.solid('#d0c9bc', 0.26, 0.86), [s * 137.5, 62.2, 24.6], [4, 4, 4]);
  }
  k.oval(root, 'Pearl', k.solid('#ffe9c9', 0.34), [0, 544, 55], [3, 3, 2.5]);
}
