// Muzi's default look: a black rider jacket worn open over a white tee, with a
// cream band on each sleeve, a silver tag and a steel watch. Everything on the
// front is placed with the surface of the jacket, so it follows the chest.
const leather = '#25252a', seam = '#141417', cream = '#efe6d3', steel = '#c9cbd0';

// How far the jacket falls open, as an angle from the middle of the chest.
const gap = (k, y) => 0.25 + 0.05 * k.ramp(y, 430, 300) - 0.03 * k.ramp(y, 500, 552);

export function rider(k) {
  const chest = k.on('chest');
  const shell = k.cloth(leather, { weave: 'leather' });
  const edge = k.cloth(seam, { weave: 'leather' });
  const tee = k.cloth('#f8f4ec', { weave: 'jersey' });
  const metal = k.solid(steel, 0.27, 0.86);
  const line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

  k.coat(chest, 'White_Tee', tee, 30, 60, (u, v) => {
    const y = k.mix(304, 556, v);
    return k.torso((2 * u - 1) * (gap(k, y) + 0.03), y, 2.2);
  });
  k.tube(chest, 'Tee_Neckband', k.cloth('#fffdf7', { weave: 'rib' }),
    line(24, (t) => { const a = (2 * t - 1) * 0.95; return [43 * k.sin(a), 556 - 15 * k.cos(a) ** 2, 46 * k.cos(a) + 1.5]; }), 2.7);

  for (const s of [-1, 1]) {
    const side = s > 0 ? 'L' : 'R';
    const front = (y, out, lift) => k.torso(s * (gap(k, y) + out), y, lift);
    k.tube(chest, 'Front_Edge_' + side, edge, line(30, (t) => front(k.mix(298, 541, t), 0.012, 3.1)), 2.5);
    // Zip teeth: one short bar per tooth, alternating from side to side.
    k.stitch(chest, 'Zip_' + side, line(60, (t) => front(k.mix(302, 538, t), -0.034, 4.6)),
      { color: '#dfe1e6', length: 2.6, gap: 1.6, r: 1.9 });
    k.stitch(chest, 'Front_Stitch_' + side, line(36, (t) => front(k.mix(312, 520, t), 0.085, 2)),
      { color: '#55555c', length: 3, gap: 2.4, r: 0.42 });
    // Shoulder yoke, then a slanted pocket closed with its own zip.
    k.tube(chest, 'Yoke_' + side, edge, line(26, (t) =>
      k.torso(s * k.mix(0.36, 1.3, t), 500 - 17 * k.sin(k.PI * t * 0.8) + 9 * t, 1.9)), 1.05);
    const slit = (t, lift) => k.torso(s * k.mix(0.7, 0.93, t), k.mix(395, 336, t), lift);
    k.tube(chest, 'Pocket_Lip_' + side, edge, line(14, (t) => slit(t, 1.6)), 3.1);
    k.stitch(chest, 'Pocket_Zip_' + side, line(20, (t) => slit(t, 4.3)), { color: '#dfe1e6', length: 2.2, gap: 1.4, r: 1.3 });
    k.oval(chest, 'Pocket_Pull_' + side, metal, slit(0, 5.2), [2.1, 4.2, 1.5], 14, 10);

    // A band collar that stands open at the throat.
    const stand = (u, v, lift = 0) => {
      const a = k.mix(0.5, k.PI, u), high = k.mix(22, 27, k.ramp(u, 0, 0.5));
      const r = 47 + 5.5 * (1 - v) + 3.2 * (1 - k.ramp(u, 0, 0.3)) * v + lift;
      return [s * r * k.sin(a) * 1.03, 546 - 15 * Math.max(0, k.cos(a)) ** 1.4 + high * v, r * k.cos(a) - 1];
    };
    k.coat(chest, 'Stand_' + side, shell, 46, 14, (u, v) => [...stand(u, v), [1, 1, 1], u * 3, v * 0.5], { flip: s < 0 });
    k.coat(chest, 'Stand_Lining_' + side, edge, 46, 14, (u, v) => [...stand(u, v, -2.6), [1, 1, 1], u * 3, v * 0.5], { flip: s > 0 });
    k.tube(chest, 'Stand_Rim_' + side, edge, [
      ...line(10, (t) => stand(0, t, -1.3)), ...line(40, (t) => stand(t, 1, -1.3)).slice(1),
    ], 1.9);
    k.stitch(chest, 'Stand_Stitch_' + side, line(40, (t) => stand(k.mix(0.03, 0.99, t), 0.17, 0.5)),
      { color: '#55555c', length: 3, gap: 2.4, r: 0.42 });

    // Each sleeve has a cream knit band between two fine cords.
    const arm = k.on('arm' + side);
    const wrap = (y, r) => line(36, (t) => [r * k.sin(k.TAU * t), y, (r + 1.1) * k.cos(k.TAU * t)]);
    k.coat(arm, 'Arm_Band_' + side, k.cloth(cream, { weave: 'rib' }), 44, 8, (u, v) => {
      const a = k.TAU * (u - 0.5), r = 33.4 + 0.9 * k.sin(k.PI * v);
      return [r * k.sin(a), k.mix(-80, -60, v), (r + 1.1) * k.cos(a), [1, 1, 1], a, v];
    }, { wrap: true });
    for (const y of [-81, -59]) k.tube(arm, 'Band_Cord_' + side + y, edge, wrap(y, 33.5), 1.15);
  }
  k.oval(chest, 'Collar_Snap', metal, [-28.5, 553.5, 45.5], [4.1, 4.1, 2.4], 20, 12);
  for (const s of [-1, 1]) k.oval(chest, 'Hem_Snap_' + s, metal, k.torso(s * 0.42, 305, 4.4), [3.6, 3.6, 2], 18, 10);

  // Silver tag on a fine chain, lying on the tee.
  const chain = line(40, (t) => {
    const x = (2 * t - 1) * 24, y = 503 + 35 * Math.abs(2 * t - 1) ** 1.7;
    return k.torso(Math.asin(k.clamp(Math.abs(x) / 88)) * Math.sign(x) * 1.1, y, 4.2);
  });
  k.stitch(chest, 'Chain', chain, { color: steel, length: 1.8, gap: 0.8, r: 0.85 });
  const low = chain[20];
  k.box(chest, 'Silver_Tag', metal, [low[0], low[1] - 10.5, low[2] + 0.8], [5.2, 18, 2.2], 1.1);

  steelWatch(k);
  for (const s of [-1, 1]) laces(k, s);
}

// Crossed laces and a ridged welt turn the plain boot into a lug boot. The
// shoe is turned out a little under the ankle, so these are as well.
function laces(k, s) {
  const side = s > 0 ? 'L' : 'R', foot = k.joint(k.on('foot' + side), 'Boot_Lacing_' + side, 0, 0, 0);
  foot.rotation.y = s * 0.226;
  const cord = k.solid('#55555d', 0.7), rubber = k.solid('#1b1b1e', 0.85);
  const rows = [[43, 85, 15], [50, 74, 15], [57, 62, 14], [64, 51, 13]];
  rows.forEach(([y, z, w], i) => {
    const next = rows[i + 1];
    const bow = (x0, x1, a, b, name) => k.tube(foot, name, cord, Array.from({ length: 9 }, (_, j) => {
      const t = j / 8, x = k.mix(x0, x1, t);
      return [x, k.mix(a[0], b[0], t) + 2.2 * k.sin(k.PI * t), k.mix(a[1], b[1], t) + 1.5 - 0.022 * x * x + 2 * k.sin(k.PI * t)];
    }), 1.5);
    if (next) for (const d of [-1, 1]) bow(d * w, -d * next[2], [y, z], next, `Lace_${side}_${i}_${d}`);
    else bow(-w, w, [y, z], [y, z], `Lace_${side}_${i}`);
  });
  for (let i = 0; i < 26; i++) {
    const a = (k.TAU * i) / 26, c = k.cos(a), q = k.sin(a);
    const lug = k.box(foot, `Lug_${side}_${i}`, rubber,
      [45.5 * Math.sign(q) * Math.abs(q) ** 0.72, 5.4, 20 + (c > 0 ? 78 : 74) * Math.sign(c) * Math.abs(c) ** 0.66], [6, 8, 6], 1.4);
    lug.rotation.y = a;
  }
}

function steelWatch(k) {
  const wrist = k.joint(k.on('forearmL'), 'Steel_Watch', 0, -80, 0);
  const metal = k.solid('#b9bcc2', 0.3, 0.84);
  for (let i = 0; i < 22; i++) {
    const a = (k.TAU * i) / 22, link = k.joint(wrist, 'Link_Joint_' + i, 24.6 * k.sin(a), 0, 24.6 * k.cos(a));
    link.rotation.y = a;
    k.box(link, 'Link_' + i, metal, [0, 0, 0], [6.4, 11.4, 3], 0.9);
  }
  const face = k.joint(wrist, 'Steel_Frame', 22, 0, 10);
  face.rotation.y = 1.12;
  k.cylinder(face, 'Steel_Bezel', metal, [0, 0, 1], 12.4, 4.8).rotation.x = k.PI / 2;
  k.cylinder(face, 'Steel_Dial', k.solid('#1f2a44', 0.3), [0, 0, 3.6], 10.3, 1).rotation.x = k.PI / 2;
  k.tube(face, 'Steel_Hands', k.solid('#f2f2ee', 0.4), [[-4, 5, 4.4], [0, 0, 4.4], [6, 3, 4.4]], 0.6);
}
