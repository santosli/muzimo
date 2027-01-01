// The automatic review: play every gesture frame by frame and measure where the
// figure runs through itself. Parts are sorted by what they hang from, so this
// works for a character nobody has seen before.
import { createFigure } from '../figure/figure.mjs';
import { looksOf, abilities } from '../figure/pack.mjs';
import { installRig } from '../motion/kinematics.mjs';
import { makeProps } from '../stage/props.mjs';
import { pose, applyGesture, gestures, gestureLength } from '../motion/motion.mjs';
import { offered } from '../motion/contacts.mjs';
import { tester } from './crossing.mjs';

export const checks = {
  collar: { name: '袖子戳进领口', unit: '交线比站立时多', limit: 15 },
  head: { name: '手陷进头里', unit: '陷入', limit: 4 },
  body: { name: '手臂陷进身体', unit: '陷入', limit: 7 },
};
// A hand in a pocket is meant to be inside the jacket.
const meant = { pocket: ['body'] };
const calm = { front: true, mood: '0', amount: 0 };
export const posed = (id, t) => (id === 'rest' ? pose(0, null, calm) : applyGesture(pose(0, null, calm), id, t, true));
export const gestureNames = Object.fromEntries(Object.entries(gestures).map(([id, g]) => [id, g[0]]));

/** Which parts can run into which. Heights are those of the standing figure. */
export function sortParts(model) {
  const out = { sleeves: [], lower: [], collar: [], head: [], body: [] };
  model.root.updateMatrixWorld(true);
  model.root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position?.count) return;
    let hang = null;
    for (let p = o; p && !hang; p = p.parent) hang = /^(UpperArm|Elbow|Clothing|Cranium)/.exec(p.name)?.[1];
    if (o.name === 'Head_Sculpt') out.head.push(o);
    else if (o.name === 'Top_Body') out.body.push(o);
    else if (/^(Forearm_Hand|Forearm|Cuff|Sleeve_Elbow)_[RL]$/.test(o.name)) out.lower.push(o);
    else if (hang === 'UpperArm') out.sleeves.push(o);
    else if (hang === 'Clothing') {
      // Whatever stands round the neck counts as a collar, whoever made it.
      o.geometry.computeBoundingBox();
      const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (box.max.y > 545 && box.min.y > 490) out.collar.push(o);
    }
  });
  return out;
}

/** Stand one look up and measure any pose of it. */
export function reviewer(pack, look) {
  const dressed = looksOf(pack)[look];
  if (!dressed) throw Error(`There is no look "${look}".`);
  const model = createFigure(dressed.pack), parts = sortParts(model), test = tester(), has = abilities(dressed.pack);
  installRig(model, makeProps(model));
  const put = (id, t) => (model.update(posed(id, t)), test.moved());
  const key = (a, b) => a.name + '|' + b.name;
  // Seams are sewn through each other. Only what a gesture adds is a fault.
  const sewn = new Map();
  put('rest', 0);
  for (const a of parts.sleeves) for (const b of parts.collar) sewn.set(key(a, b), test.cut(a, b).length);
  function measure(id, t, { lines = false } = {}) {
    put(id, t);
    const found = { collar: { amount: 0 }, head: { amount: 0 }, body: { amount: 0 } };
    const note = (check, amount, extra) => { if (amount > found[check].amount) found[check] = { amount, ...extra }; };
    for (const a of parts.sleeves) for (const b of parts.collar) {
      if (!test.close(a, b)) continue;
      // A collar is often three layers deep. Count the worst one, not the sum.
      const c = test.cut(a, b);
      note('collar', c.length - sewn.get(key(a, b)), { pair: [a.name, b.name], ...(lines ? { lines: c.lines } : {}) });
    }
    for (const check of ['head', 'body']) {
      if (meant[id]?.includes(check)) continue;
      for (const b of parts[check]) for (const a of parts.lower) {
        if (!test.close(a, b)) continue;
        const { depth, at } = test.sunk(a, b);
        if (depth) note(check, depth, { pair: [a.name, b.name], at, ...(lines ? { lines: test.cut(a, b).lines } : {}) });
      }
    }
    return found;
  }
  return {
    parts, measure, sewn: [...sewn].filter(([, n]) => n > 0).map(([k]) => k.split('|')),
    gestures: Object.keys(gestures).filter((id) => offered(id, has)),
    /** Every frame of one gesture: one mark per frame, and the worst of each kind. */
    sweep(id, fps = 30) {
      const length = gestureLength(id), n = Math.ceil(length * fps), marks = [], worst = {};
      for (let i = 0; i <= n; i++) {
        const t = Math.min(length, i / fps), found = measure(id, t);
        let mark = '0';
        for (const [check, { limit }] of Object.entries(checks)) {
          const f = found[check];
          if (f.amount > limit) mark = '1';
          if (f.amount > (worst[check]?.amount ?? 0)) worst[check] = { ...f, t: +t.toFixed(3), fail: f.amount > limit };
        }
        marks.push(mark);
      }
      return { id, length, marks: marks.join(''), worst };
    },
  };
}
