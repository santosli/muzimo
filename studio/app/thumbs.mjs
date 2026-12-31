// Every picture on a button is taken of this very character, one per idle
// frame after the page has opened.
import { pose, applyGesture } from '../../engine/motion/motion.mjs';
import { interactions } from '../../engine/motion/contacts.mjs';
import { signs } from '../../engine/motion/signs.mjs';
import { newView } from '../../engine/stage/stage.mjs';

const calm = (mood = '0') => ({ ...pose(0, null, { front: true, mood, amount: 0 }) });
export function thumbnails(stage, current) {
  const jobs = [], canvas = document.createElement('canvas');
  const shoot = (img, w, h, make) => jobs.push(() => {
    canvas.width = w, canvas.height = h;
    const { p, view } = make();
    stage.thumb(canvas, p, { ...newView(), pitch: 0, ...view });
    img.src = canvas.toDataURL('image/jpeg', 0.86);
    img.dataset.done = '';
  });
  for (const img of document.querySelectorAll('img[data-thumb]')) {
    const [kind, id] = img.dataset.thumb.split(':');
    if (kind === 'mood') shoot(img, 132, 132, () => ({ p: { ...calm(id), outfit: current() }, view: { shot: 'face' } }));
    if (kind === 'hand') {
      const at = (interactions[id] ?? signs[id])[3], low = id === 'deskKeys';
      shoot(img, 156, 110, () => ({ p: { ...applyGesture(calm(), id, at, true), outfit: current() }, view: low ? { shot: 'full', yaw: -28 } : { shot: 'half', zoom: 1.22, offset: -36 } }));
    }
    if (kind === 'look') shoot(img, 180, 220, () => ({ p: { ...calm(), outfit: id }, view: { shot: 'full', zoom: 1.02 } }));
  }
  return jobs;
}
