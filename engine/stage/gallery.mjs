// The ready haircuts side by side, front, three-quarter and back.
import { prepareStage, newView } from './stage.mjs';
import { hairdos } from '../figure/hairdos.mjs';
import { weaves } from '../figure/loom.mjs';
import { pose } from '../motion/motion.mjs';

const colours = ['#6b4a3a', '#d9793a', '#2f2b33', '#c98f58', '#8a3f3a', '#e8b04a', '#4a3f63', '#4d3228', '#7a5238'];
export async function gallery({ finish = 'combed', size = 1, only } = {}) {
  const names = Object.keys(hairdos).filter((n) => !only || only.includes(n)), W = 232 * size, H = 294 * size, across = 3, canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }), cell = Object.assign(document.createElement('canvas'), { width: W, height: H });
  canvas.width = 3 * across * W; canvas.height = Math.ceil(names.length / across) * H;
  const ctx = canvas.getContext('2d'), looks = Object.fromEntries(names.map((n, i) => [n, { id: 'gallery', name: n, hair: { ...hairdos[n], finish, color: colours[i % colours.length] }, outfit: { top: { color: '#8fa3b8' } } }]));
  const stage = await prepareStage({ looks, first: names[0] }), p = { ...pose(0, null, { amount: 0, front: true, mood: '0' }), ParamGestureR: -0.62, ParamGestureL: -0.26 };
  for (const [i, n] of names.entries()) {
    await stage.studio.prepare(n);
    for (const [k, yaw] of [0, -42, 180].entries()) {
      const long = /long|tail/.test(n);
      stage.paint(cell, { ...p, outfit: n }, { ...newView(), pitch: 2, shot: long ? 'half' : 'head', yaw, zoom: long ? 0.94 : 1 }, 'mist');
      ctx.drawImage(cell, ((i % across) * 3 + k) * W, Math.floor(i / across) * H);
    }
    ctx.font = '600 19px ui-monospace, monospace';
    const x = (i % across) * 3 * W, y = Math.floor(i / across) * H;
    ctx.fillStyle = '#ffffffd8'; ctx.fillRect(x + 10, y + 10, ctx.measureText(n).width + 18, 31);
    ctx.fillStyle = '#26293a'; ctx.fillText(n, x + 19, y + 32);
  }
  return canvas.toDataURL('image/jpeg', 0.9);
}

// Every weave as a sweater, close enough to count the stitches.
const dyes = { jersey: '#e9e4dc', rib: '#7fa9ea', cable: '#efe7da', canvas: '#f3f1f6', poplin: '#bcd3ee', twill: '#3f5d8c', herringbone: '#8b7f74', wool: '#5d6b62', corduroy: '#a8703f', leather: '#3a3336' };
export async function swatches() {
  const names = Object.keys(weaves), W = 340, H = 340, across = 5, cell = Object.assign(document.createElement('canvas'), { width: W, height: H }), canvas = Object.assign(document.createElement('canvas'), { width: across * W, height: Math.ceil(names.length / across) * H }), ctx = canvas.getContext('2d');
  const looks = Object.fromEntries(names.map((n) => [n, { id: 'gallery', name: n, hair: { ...hairdos.short, color: '#4a342b' }, outfit: { top: { color: dyes[n] ?? '#8fa3b8', weave: n } } }]));
  const stage = await prepareStage({ looks, first: names[0] }), p = { ...pose(0, null, { amount: 0, front: true, mood: '0' }), ParamGestureR: -0.62, ParamGestureL: -0.26 };
  for (const [i, n] of names.entries()) {
    await stage.studio.prepare(n);
    stage.paint(cell, { ...p, outfit: n }, { ...newView(), shot: 'half', yaw: -20, zoom: 2.7, offset: -205 }, 'mist');
    const x = (i % across) * W, y = Math.floor(i / across) * H;
    ctx.drawImage(cell, x, y);
    ctx.font = '600 19px ui-monospace, monospace';
    ctx.fillStyle = '#ffffffd8'; ctx.fillRect(x + 10, y + 10, ctx.measureText(n).width + 18, 31);
    ctx.fillStyle = '#26293a'; ctx.fillText(n, x + 19, y + 32);
  }
  return canvas.toDataURL('image/jpeg', 0.88);
}
