// An original dusk set, rendered once per viewport. The horizon and
// out-of-focus river lights stay behind the character through the move.
let plate;
const disk = (ctx, x, y, r, c) => {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};
function glow(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function paint() {
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d');
  c.width = 3200;
  c.height = 1680;
  let seed = 1895;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const sky = ctx.createLinearGradient(0, 0, 0, 1280);
  for (const [start, col] of [
    [0, '#1d2c50'],
    [0.19, '#424f7a'],
    [0.45, '#8c80a2'],
    [0.66, '#d39594'],
    [0.84, '#ffc881'],
    [1, '#daa190'],
  ])
    sky.addColorStop(start, col);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 3200, 1680);
  glow(ctx, 2090, 856, 1480, 741, '#ffc6a66d');
  glow(ctx, 593, 564, 910, 530, '#7b6e9343');
  for (let i = 0; i < 155; i++) {
    const x = rand() * 3200,
      y = rand() * 684;
    disk(ctx, x, y, rand() * 1.65 + 0.6, '#fff5ec59');
  }
  for (let i = 0; i < 49; i++) {
    const x = rand() * 3350,
      y = 470 + rand() * 458;
    glow(ctx, x, y, 200 + rand() * 668, 11 + rand() * 71, rand() > 0.41 ? '#ffd0a925' : '#635b911c');
  }
  // A soft moon high on the left is deliberately away from the face.
  glow(ctx, 822, 413, 377, 307, '#ffeac354');
  glow(ctx, 822, 413, 154, 154, '#fff6e670');
  disk(ctx, 822, 413, 71, '#fff0d5e3');
  const haze = document.createElement('canvas');
  haze.width = c.width;
  haze.height = c.height;
  const m = haze.getContext('2d');
  for (let layer = 0; layer < 3; layer++) {
    m.beginPath();
    m.moveTo(-60, 1543);
    for (let x = -60; x <= 3300; x += 9) {
      const y =
        873 +
        layer * 65 +
        Math.sin(x * 0.0064 + 1.3 * layer) * 29 +
        Math.sin(x * 0.0145 + 0.63 * layer) * 16 +
        Math.sin(x * 0.0036 + 1.24 * layer) * 47 +
        Math.sin(x * 0.033) * 5;
      m.lineTo(x, y);
    }
    m.lineTo(3300, 1543);
    m.closePath();
    m.fillStyle = ['#956f8ab7', '#705e83c9', '#484662'][layer];
    m.fill();
  }
  const river = m.createLinearGradient(0, 1055, 0, 1345);
  river.addColorStop(0, '#887287');
  river.addColorStop(0.49, '#665775');
  river.addColorStop(1, '#49435e');
  m.fillStyle = river;
  m.fillRect(-60, 1054, 3320, 385);
  for (let i = 0; i < 125; i++) {
    const x = rand() * 3200,
      y = 991 + rand() * 58;
    const r = 3 + rand() ** 4 * 15;
    const spot = rand() > 0.17 ? '#ffcb86' : '#e8dafc';
    glow(m, x, y, 5 * r, 3.7 * r, spot + '66');
    disk(m, x, y, r, spot + 'ed');
    if (rand() < 0.53)
      for (let k = 0; k < 8; k++) {
        const dy = rand() ** 2 * 129;
        glow(m, x + (rand() - 0.5) * dy * 0.43, 1065 + dy, 14 + r + dy / 6, 4 + rand() * 12, spot + '78');
      }
  }
  ctx.save();
  ctx.filter = 'blur(12px)';
  ctx.drawImage(haze, 0, 0);
  ctx.restore();
  const deck = ctx.createLinearGradient(0, 1166, 0, 1680);
  for (const [t, v] of [
    [0, '#62506d00'],
    [0.14, '#9d8393fb'],
    [0.34, '#b18d8e'],
    [1, '#57485c'],
  ])
    deck.addColorStop(t, v);
  ctx.fillStyle = deck;
  ctx.fillRect(0, 1166, 3200, 514);
  glow(ctx, 1542, 1336, 1310, 329, '#ffd6a4a4');
  for (let i = 0; i < 28; i++) {
    const x = rand() > 0.5 ? 2200 + rand() * 1010 : 10 + rand() * 1000;
    const y = 906 + rand() * 290,
      r = 8 + rand() ** 2 * 32;
    glow(ctx, x, y, r * 2.6, r * 2.6, '#ffbb755f');
    disk(ctx, x, y, r, '#ffdeab75');
  }
  return c;
}
export function dusk(ctx, w, h, plan) {
  plate ??= paint();
  const ratio = w / h;
  const push = plan.push || 0;
  const cut = Math.min(1616, 3120 / ratio) / (1 + push * 0.24);
  const margin = (3200 - cut * ratio) * 0.5;
  const x =
    margin +
    (plan.side == null
      ? 29 * Math.sin((plan.yaw * Math.PI) / 180)
      : Math.min(margin * 0.89, 235) * plan.side + Math.min(margin * 0.09, 112) * plan.pan);
  const y = 35 + 84 * push;
  ctx.drawImage(plate, x, y, cut * ratio, cut, 0, 0, w, h);
  const falloff = ctx.createRadialGradient(
    w * 0.53,
    h * 0.42,
    h * 0.06,
    w * 0.53,
    h * 0.42,
    Math.hypot(w * 0.53, h * 0.68)
  );
  falloff.addColorStop(0, '#21163300');
  falloff.addColorStop(0.55, '#21163309');
  falloff.addColorStop(1, '#21163365');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, w, h);
}
