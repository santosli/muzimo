// Each fault from the front and from the side it shows best, with the cut in red.
import { Vector3 } from 'three';
import { prepareStage, newView } from '../stage/stage.mjs';
import { looksOf } from '../figure/pack.mjs';
import { reviewer, posed } from './review.mjs';

export async function portraits(pack, faults) {
  if (!faults.length) return [];
  const { look } = faults[0], measured = reviewer(pack, look), W = 400, H = 400;
  const stage = await prepareStage({ looks: { [look]: looksOf(pack)[look].pack }, first: look });
  await stage.studio.linked();
  return faults.map((f) => {
    const { lines = [] } = measured.measure(f.gesture, f.t, { lines: true })[f.check];
    const middle = new Vector3(), v = new Vector3();
    for (const l of lines) middle.add(v.set((l[0] + l[3]) / 2, (l[1] + l[4]) / 2, (l[2] + l[5]) / 2));
    lines.length ? middle.divideScalar(lines.length) : middle.fromArray(f.at ?? [0, 480, 60]);
    const canvas = Object.assign(document.createElement('canvas'), { width: W * 2, height: H }), g = canvas.getContext('2d');
    for (const [i, yaw] of [0, middle.x < 0 ? 52 : -52].entries()) {
      const shot = stage.studio.render({ ...posed(f.gesture, f.t), outfit: look }, { ...newView(), shot: 'full', yaw, pitch: 4, centerX: middle.x * 0.6, centerY: middle.y, centerZ: middle.z * 0.6, span: 300 }, W, H);
      g.fillStyle = '#e9e2da';
      g.fillRect(i * W, 0, W, H);
      g.drawImage(shot, i * W, 0);
      g.save();
      g.beginPath(); g.rect(i * W, 0, W, H); g.clip();
      g.lineCap = 'round';
      const put = (x, y, z) => { v.set(x, y, z).project(stage.studio.camera); return [i * W + (W * (1 + v.x)) / 2, (H * (1 - v.y)) / 2]; };
      for (const [color, width] of [['#ffffffcc', 6], ['#ff3b30', 3]]) {
        g.strokeStyle = color; g.lineWidth = width;
        g.beginPath();
        for (const l of lines) g.moveTo(...put(l[0], l[1], l[2])), g.lineTo(...put(l[3], l[4], l[5]));
        g.stroke();
      }
      g.restore();
    }
    return canvas.toDataURL('image/jpeg', 0.86);
  });
}
