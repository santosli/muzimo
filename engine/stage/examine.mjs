// Questions a machine can answer about a character: does the mouth open, do
// the eyes close, can the eyes be seen, does every gesture hold together.
// Whether it looks like the reference is for whoever reads the sheets.
import * as T from 'three';
import { prepareStage, newView } from './stage.mjs';
import { looksOf, abilities } from '../figure/pack.mjs';
import { pose, applyGesture, gestures, gestureLength } from '../motion/motion.mjs';
import { offered } from '../motion/contacts.mjs';

const still = () => ({ ...pose(0, null, { amount: 0, front: true, mood: '0' }), ParamGestureR: -0.62, ParamGestureL: -0.26 });
export async function examine(pack) {
  const looks = looksOf(pack), out = [], W = 330, H = 450;
  const stage = await prepareStage({ looks: Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, v.pack])), first: Object.keys(looks)[0] });
  await stage.studio.linked();
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const shoot = (outfit, p, view) => { stage.paint(canvas, { ...p, outfit }, { ...newView(), pitch: 0, ...view }, 'mist'); return ctx.getImageData(0, 0, W, H).data; };
  const changed = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 48) n++; return n; };
  for (const [id, look] of Object.entries(looks)) {
    const t0 = performance.now();
    await stage.studio.prepare(id);
    const ms = performance.now() - t0, item = { look: id, ms: Math.round(ms), wrong: [], doubt: [] };
    out.push(item);
    const face = { shot: 'face' }, base = still(), rest = shoot(id, base, face), { model } = stage.studio;
    // Parts and size.
    let parts = 0, points = 0;
    const box = new T.Box3(), names = new Set(), twice = new Set(), seen = new Set(), p = new T.Vector3();
    model.root.updateMatrixWorld(true);
    model.root.traverse((o) => {
      if (!o.isMesh) return;
      if (seen.has(o.name)) twice.add(o.name);
      seen.add(o.name);
      parts++; points += o.geometry.attributes.position.count;
      const a = o.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 211) if (!Number.isFinite(a[i])) { names.add(o.name); break; }
      if (names.has(o.name) || /^(Prop|Desk|Key|Seat|Mug)/.test(o.name)) return;
      o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    Object.assign(item, { parts, points });
    if (names.size) item.wrong.push('These parts have points that are not numbers: ' + [...names].join(', '));
    if (twice.size) item.wrong.push('These names are used more than once, give each part its own: ' + [...twice].join(', '));
    if (points > 1100e3) item.doubt.push(`${Math.round(points / 1000)}k points. 1100k drew in 11 ms a frame on a recent Mac; play it here and see, or lower nu/nv on your own parts, or hair.strands.`);
    if (parts > 420) item.doubt.push(`${parts} parts. Each one is a separate draw; merge small repeated pieces.`);
    if (box.min.y < -8) item.doubt.push(`Something reaches ${Math.round(-box.min.y)} units below the floor.`);
    if (box.max.y > 1120) item.doubt.push(`The figure is ${Math.round(box.max.y)} units tall. Above 1120 the full-body view cuts it off.`);
    // The face has to act.
    const say = (open, form) => shoot(id, { ...base, ParamMouthOpenY: open, ParamMouthForm: form }, face);
    const wide = say(0.9, 0.2), round = say(0.35, -1), smile = say(0.35, 1);
    item.mouth = { open: changed(rest, wide), shapes: changed(round, smile) };
    if (item.mouth.open < 110) item.wrong.push('The mouth hardly changes when it opens. Something covers it, or mouth.width is too small.');
    if (item.mouth.shapes < 35) item.wrong.push('Round and wide vowels look the same.');
    const shut = { ...base, ParamEyeLOpen: 0, ParamEyeROpen: 0 }, closed = changed(rest, shoot(id, shut, face));
    const bare = { shot: 'face', hair: false }, whole = changed(shoot(id, base, bare), shoot(id, shut, bare));
    item.eyes = { change: closed, seen: +(closed / Math.max(1, whole)).toFixed(2) };
    if (whole < 700) item.wrong.push('The eyes hardly change when they close.');
    else if (item.eyes.seen < 0.55) item.doubt.push(`Hair hides ${Math.round(100 - 100 * item.eyes.seen)}% of the eyes. Fine if the picture does so, otherwise raise the last y of the fringe.`);
    // Every gesture on offer, at the start, the middle and near the end.
    const has = abilities(look.pack), bad = new Set();
    let count = 0;
    for (const name of Object.keys(gestures)) {
      if (!offered(name, has)) continue;
      count++;
      for (const k of [0.12, 0.5, 0.86]) {
        shoot(id, applyGesture(pose(0, null, { front: true, mood: '0', amount: 0 }), name, k * gestureLength(name), true), { shot: 'full' });
        stage.studio.model.root.traverse((o) => { if (o.isBone && !o.matrixWorld.elements.every(Number.isFinite)) bad.add(name); });
        const head = stage.studio.model.root.getObjectByName('Head').getWorldPosition(p);
        if (!(head.y > 120 && head.y < 1100)) bad.add(name);
      }
    }
    item.gestures = count;
    if (bad.size) item.wrong.push('These gestures break the skeleton: ' + [...bad].join(', '));
  }
  return out;
}
