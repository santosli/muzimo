// The contact sheet used while a character is being made. It goes through the
// real stage, so what is on the sheet is what the studio will show.
import { prepareStage, newView } from './stage.mjs';
import { looksOf } from '../figure/pack.mjs';
import { pose, applyGesture } from '../motion/motion.mjs';

export const still = (o = {}) => ({ ...pose(0, null, { amount: 0, front: true, mood: '0', ...o }), ParamGestureR: -0.62, ParamGestureL: -0.26 });
const act = (name, t) => ({ ...applyGesture(pose(0, null, { front: true, mood: '0', amount: 0 }), name, t, true), ParamEyeLOpen: 1, ParamEyeROpen: 1 });
const mood = (n) => still({ mood: String(n) });
const say = (open, form) => ({ ...still(), ParamMouthOpenY: open, ParamMouthForm: form });
const shut = { ...still(), ParamEyeLOpen: 0, ParamEyeROpen: 0 };
export const V = {
  front: ['正面', { shot: 'full' }], quarter: ['斜侧', { shot: 'full', yaw: -38 }], side: ['侧面', { shot: 'full', yaw: -90 }], back: ['背面', { shot: 'full', yaw: 180 }],
};
const rows = {
  shape: [V.front, V.quarter, V.side, V.back],
  face: [['正脸', { shot: 'face' }], ['斜脸', { shot: 'face', yaw: -34 }], ['侧脸', { shot: 'face', yaw: -90 }], ['闭眼', { shot: 'face' }, shut], ['张嘴 啊', { shot: 'face' }, say(0.9, 0.2)], ['嘟嘴 呜', { shot: 'face' }, say(0.35, -1)], ['咧嘴 衣', { shot: 'face' }, say(0.35, 1)], ['开心', { shot: 'face' }, mood(3)]],
  hair: [['正面', { shot: 'head' }], ['斜侧', { shot: 'head', yaw: -40 }], ['侧面', { shot: 'head', yaw: -90 }], ['背面', { shot: 'head', yaw: 180 }], ['俯视', { shot: 'head', yaw: 20, pitch: 55 }], ['去掉头发', { shot: 'head', hair: false }], ['低头', { shot: 'head', yaw: -30 }, { ...still(), ParamAngleY: -28 }], ['转头', { shot: 'head' }, { ...still(), ParamAngleX: 28, ParamNeckTurn: 1 }]],
  outfit: [['正面', { shot: 'half', offset: -230 }], ['斜侧', { shot: 'half', yaw: -40, offset: -230 }], ['侧面', { shot: 'half', yaw: -90, offset: -230 }], ['背面', { shot: 'half', yaw: 180, offset: -230 }], ['腿和鞋', { shot: 'head', offset: -640 }], ['领口', { shot: 'face', offset: -190, zoom: 1.9 }], ['抬手', { shot: 'half', offset: -140 }, { ...still(), ParamGestureR: 0.8, ParamArmOpenR: 0.5, ParamGestureL: 0.8, ParamArmOpenL: 0.5 }], ['走路', V.quarter[1], act('walk', 1.1)]],
  motion: [['招手', { shot: 'half' }, act('wave', 1.6)], ['摊手', { shot: 'half' }, act('openOut', 1.03)], ['托下巴', { shot: 'half' }, act('chinRest', 1.54)], ['抱臂', { shot: 'half' }, act('folded', 1.93)], ['对比', { shot: 'half' }, act('compare', 0.9)], ['跑步', { shot: 'full', yaw: -60 }, act('run', 1.2)], ['跳跃', { shot: 'full', zoom: 0.84 }, act('jump', 0.82)], ['坐姿打字', { shot: 'full', yaw: -30 }, act('deskKeys', 2.2)]],
};
export const heads = rows.hair.slice(0, 4);
rows.all = [...rows.shape, rows.face[0], rows.face[4], rows.face[3], rows.motion[0]];

const load = (src) => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(Error('The picture could not be read.')); im.src = src; });

// Where a figure on the plain backdrop begins and ends, row by row and column
// by column: enough to lay one figure's outline over another.
function outline(canvas) {
  const { width: w, height: h } = canvas, d = canvas.getContext('2d').getImageData(0, 0, w, h).data, points = [];
  const at = (x, y) => 4 * (y * w + x), far = (x, y, l, r) => { const t = x / (w - 1), i = at(x, y); let sum = 0; for (let c = 0; c < 3; c++) sum += Math.abs(d[i + c] - (d[l + c] * (1 - t) + d[r + c] * t)); return sum > (y > h * 0.9 ? 110 : 42); }; // the shadow round the feet is not the figure
  const inside = (x, y) => far(x, y, at(2, y), at(w - 3, y));
  const top = new Array(w).fill(h);
  for (let y = 0; y < h * 0.955; y++) {
    let a = 3, b = w - 4;
    while (a < b && !(inside(a, y) && inside(a + 2, y))) a++;
    while (b > a && !(inside(b, y) && inside(b - 2, y))) b--;
    if (b - a < 3) continue;
    points.push([a, y], [b, y]);
    for (let x = a; x <= b; x++) if (y < top[x] && inside(x, y)) top[x] = y;
  }
  top.forEach((y, x) => { if (y < h * 0.6) points.push([x, y]); });
  return points;
}

// `portrait` holds the approved look: { front, body, head }, the last two as
// 2 by 2 sheets photographed exactly like our own views. Where they exist a
// view stands under its own target, and once more with the target's outline.
export async function sheet(pack, { view = 'all', look = null, reference = null, portrait = {}, crop = null, only = 0, zoom = null } = {}) {
  if (!rows[view]) throw Error(`--view ${view}: use ${Object.keys(rows).join(', ')}`);
  if (only && !rows[view][only - 1]) throw Error(`--only ${only}: this view has ${rows[view].length} pictures`);
  const looks = looksOf(pack), first = look ?? Object.keys(looks)[0];
  if (!looks[first]) throw Error(`--look ${first}: this character has ${Object.keys(looks).join(', ')}`);
  const t = performance.now(), stage = await prepareStage({ looks: Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, v.pack])), first }), ms = performance.now() - t;
  await stage.studio.linked();
  // The same small part of the approved look and of ours, side by side. Ours
  // is drawn at that size, not enlarged, so lashes and stitches can be judged.
  if (zoom) {
    if (!portrait.front) throw Error('--zoom compares with the approved look, portrait.png. Make one first: npm run portrait.');
    const im = await load(portrait.front), [x, y, w, h] = zoom, cw = w * im.width, ch = h * im.height, k = Math.min(1200 / cw, 1400 / ch), pw = Math.round(cw * k), ph = Math.round(ch * k);
    const canvas = Object.assign(document.createElement('canvas'), { width: 2 * pw + 6, height: ph }), g = canvas.getContext('2d'), cell = Object.assign(document.createElement('canvas'), { width: pw, height: ph }), unit = 1120 / im.height;
    stage.paint(cell, { ...still(), outfit: first }, { ...newView(), shot: 'full', pitch: 2, safeWidth: 1, zoom: 1 / h, dx: (x + w / 2 - 0.5) * im.width * unit, offset: (0.5 - y - h / 2) * im.height * unit }, 'mist');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, x * im.width, y * im.height, cw, ch, 0, 0, pw, ph);
    g.drawImage(cell, pw + 6, 0);
    let parts = 0, points = 0;
    stage.studio.model.root.traverse((o) => { if (o.isMesh) { parts++; points += o.geometry.attributes.position.count; } });
    return { image: canvas.toDataURL('image/jpeg', 0.93), ms, parts, points, against: 'the approved look, the same spot enlarged' };
  }
  const W = only ? 1000 : 440, H = only ? 1364 : 600;
  const paint = ([, v, p = still()]) => {
    const cell = Object.assign(document.createElement('canvas'), { width: W, height: H });
    // Settle the hair and cloth springs at this pose.
    stage.paint(cell, { ...p, outfit: first }, { ...newView(), pitch: 2, ...v }, 'mist');
    return cell;
  };
  // Same height, same camera: only the sides differ in how much they show.
  const fit = (im, x, y, w, h) => {
    const cell = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cell.getContext('2d'), k = H / h;
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#c9dde6'; g.fillRect(0, 0, W, H);
    g.drawImage(im, x, y, w, h, (W - w * k) / 2, 0, w * k, H);
    return cell;
  };
  const targets = [];
  if (!crop && portrait.front && (view === 'shape' || view === 'all')) { const im = await load(portrait.front); targets[0] = fit(im, 0, 0, im.width, im.height); }
  const four = !crop && { shape: portrait.body, hair: portrait.head }[view];
  if (four) { const im = await load(four), w = im.width / 2, h = im.height / 2; for (let i = 0; i < 4; i++) targets[i] = view === 'shape' && i === 0 && targets[0] ? targets[0] : fit(im, (i % 2) * w, Math.floor(i / 2) * h, w, h); }
  const traced = (ours, target) => {
    const cell = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cell.getContext('2d');
    g.drawImage(ours, 0, 0);
    g.fillStyle = '#e5342a';
    const r = only ? 1.6 : 1;
    for (const [x, y] of outline(target)) g.fillRect(x - r, y - r, 2 * r, 2 * r);
    return cell;
  };
  // Rows of [caption, picture].
  const list = rows[view].map((c, i) => [c, i]).filter(([, i]) => !only || i === only - 1), lines = [];
  if (only) {
    const [c, i] = list[0], ours = paint(c);
    lines.push(targets[i] ? [['定妆图', targets[i]], [c[0], ours], ['叠上定妆图的轮廓', traced(ours, targets[i])]] : [[c[0], ours]]);
  } else for (let n = 0; n < list.length; n += 4) {
    const four = list.slice(n, n + 4), ours = four.map(([c]) => paint(c)), goal = four.map(([, i]) => targets[i]);
    const full = goal.every(Boolean);
    if (full) lines.push(goal.map((g, k) => ['定妆图 ' + four[k][0][0], g]));
    lines.push(ours.map((o, k) => [four[k][0][0], o]));
    if (full) lines.push(ours.map((o, k) => ['叠轮廓 ' + four[k][0][0], traced(o, goal[k])]));
  }
  // Without four targets one picture stands beside the views, or above them
  // when it is wide: the approved look if there is one, else the reference.
  const paired = only ? !!lines[0][1] : targets.filter(Boolean).length === 4, beside = paired ? null : crop ? reference : portrait.front ?? reference;
  const im = beside ? await load(beside) : null, cols = Math.max(...lines.map((l) => l.length));
  const [cx, cy, cw, ch] = crop ?? (im && beside === portrait.front && (view === 'face' || view === 'hair') ? [0.12, 0.02, 0.76, 0.46] : [0, 0, 1, 1]), pw = im ? cw * im.width : 0, ph = im ? ch * im.height : 1, above = pw / ph > 1.15;
  const wide = im && !above ? Math.min(1100, Math.round((lines.length * H * pw) / ph)) : 0, tall = above ? Math.min(960, Math.round((cols * W * ph) / pw)) : 0;
  const canvas = Object.assign(document.createElement('canvas'), { width: wide + cols * W, height: tall + lines.length * H }), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4f4f7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (im) {
    const aw = above ? canvas.width : wide, ah = above ? tall : canvas.height, k = Math.min(aw / pw, ah / ph);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, cx * im.width, cy * im.height, pw, ph, (aw - pw * k) / 2, (ah - ph * k) / 2, pw * k, ph * k);
  }
  ctx.font = '600 20px sans-serif';
  lines.forEach((line, r) => line.forEach(([label, picture], c) => {
    const x = wide + c * W, y = tall + r * H;
    ctx.drawImage(picture, x, y);
    ctx.fillStyle = '#ffffffd0'; ctx.fillRect(x + 10, y + 10, ctx.measureText(label).width + 18, 32);
    ctx.fillStyle = '#26293a'; ctx.fillText(label, x + 19, y + 33);
  }));
  let parts = 0, points = 0;
  stage.studio.model.root.traverse((o) => { if (o.isMesh) { parts++; points += o.geometry.attributes.position.count; } });
  return { image: canvas.toDataURL('image/jpeg', 0.92), ms, parts, points, against: paired ? 'the approved look, view by view' : im ? (beside === portrait.front ? 'the approved look' : 'the reference picture') : null };
}
