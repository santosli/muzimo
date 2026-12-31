// The bare body every character is built on, photographed exactly as the
// contact sheets are. An image generator dresses this body, so its picture
// and the model share proportions, pose and camera.
import { Vector3 } from 'three';
import { prepareStage, newView } from './stage.mjs';
import { still, V, heads } from './sheet.mjs';

const clay = '#d8d4d0';
const body = {
  id: 'body', name: 'body', head: { cheeks: 0.4, chin: 0.4, nose: 0.6 }, skin: { color: clay, blush: clay, blushAmount: 0 },
  eyes: { iris: { top: '#6d6a68', bottom: '#8d8986', pupil: '#55524f', rim: '#5f5c5a', glow: 0.1 }, lash: { color: '#6d6a68', weight: 0.6, wing: 0.2, lower: 0 } },
  brows: { color: '#a8a4a0' }, mouth: { color: '#a09b97', lip: clay }, ears: { style: 'human' },
  hair: { color: clay, cap: 0, volume: 0.93, hairline: [[0, 300], [180, 300]], locks: {} },
  outfit: { top: { color: '#c3bfbb', collar: 'none' }, sleeve: { type: 'long' }, bottom: { type: 'trousers', color: '#b5b1ad' }, shoes: { type: 'sneaker', color: '#c9c5c1', sole: '#bdb9b5', accent: '#c9c5c1' } },
};
const cells = { front: [V.front], body: [V.front, V.quarter, V.side, V.back], head: heads };
export const size = { front: [1024, 1536], body: [1086, 1448], head: [1086, 1448] };
// Where the chin and the floor fall in each cell, and how many pixels one
// model unit takes there: [x, y of the chin, y of the floor, pixels a unit].
async function photograph(kind) {
  const [w, h] = size[kind], list = cells[kind], across = list.length === 1 ? 1 : 2, W = w / across, H = h / across;
  const places = [], stage = await prepareStage({ looks: { body }, first: 'body' });
  await stage.studio.linked();
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), cell = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = canvas.getContext('2d');
  list.forEach(([, v], i) => { stage.paint(cell, { ...still(), outfit: 'body' }, { ...newView(), pitch: 2, hair: false, ...v }, 'mist');
    const X = (i % across) * W, Y = Math.floor(i / across) * H, { camera, model } = stage.studio;
    ctx.drawImage(cell, X, Y);
    const at = (p) => { p.project(camera); return [X + (p.x * 0.5 + 0.5) * W, Y + (0.5 - p.y * 0.5) * H]; };
    const chin = at(model.head.localToWorld(new Vector3())), crown = at(model.head.localToWorld(new Vector3(0, 100, 0))), floor = at(new Vector3());
    places.push([chin[0], chin[1], floor[1], Math.hypot(chin[0] - crown[0], chin[1] - crown[1]) / 100]);
  });
  return { canvas, places };
}
export const template = async (kind) => (await photograph(kind)).canvas.toDataURL('image/png');
export const places = async () => ({ front: (await photograph('front')).places, head: (await photograph('head')).places });
