import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, SphereGeometry, BoxGeometry, PlaneGeometry, Box3, Vector3 } from 'three';
import { tester } from '../engine/review/crossing.mjs';
import { reviewer, checks } from '../engine/review/review.mjs';
import { reportPage } from '../engine/review/page.mjs';
import { looksOf } from '../engine/figure/pack.mjs';
import muzi from '../characters/muzi/character.mjs';

const ball = (x, r = 20) => { const m = new Mesh(new SphereGeometry(r, 32, 24)); m.position.x = x; m.updateMatrixWorld(true); return m; };
test('the cut is as long as the circle where two balls meet', () => {
  const t = tester(), a = ball(0), b = ball(24);
  t.moved();
  // Radius 20, centres 24 apart: the circle has radius 16.
  assert.ok(Math.abs(t.cut(a, b).length - 2 * Math.PI * 16) < 3);
  assert.ok(t.close(a, b));
});
test('parts that only come near each other are not a fault', () => {
  const t = tester(), a = ball(0), b = ball(41);
  t.moved();
  assert.equal(t.cut(a, b).length, 0);
  assert.equal(t.sunk(a, b).depth, 0);
});
test('depth is how far in the deepest point lies, and follows a part that moves', () => {
  const t = tester(), a = ball(0), wall = new Mesh(new BoxGeometry(200, 200, 200, 8, 8, 8));
  wall.position.x = 112;
  wall.updateMatrixWorld(true);
  t.moved();
  assert.ok(Math.abs(t.sunk(a, wall).depth - 8) < 1);
  a.position.x = -30;
  a.updateMatrixWorld(true);
  t.moved();
  assert.equal(t.sunk(a, wall).depth, 0);
});
test('sheets that share an edge are sewn, not crossing', () => {
  const t = tester(), a = new Mesh(new PlaneGeometry(10, 10)), b = new Mesh(new PlaneGeometry(10, 10));
  b.position.x = 10;
  for (const m of [a, b]) m.updateMatrixWorld(true);
  t.moved();
  assert.equal(t.cut(a, b).length, 0);
});

const worn = (parts) => ({ ...muzi, looks: undefined, parts: (k) => { muzi.parts?.(k); parts?.(k); } });
test('the example is clean in the poses that used to fail', () => {
  const r = reviewer(muzi, 'midnight');
  for (const [id, t] of [['folded', 0.55], ['folded', 1.9], ['chinRest', 1.54], ['sip', 2], ['shrug', 0.47], ['wave', 0.8], ['lapels', 1.34]])
    for (const [check, found] of Object.entries(r.measure(id, t))) assert.ok(found.amount <= checks[check].limit, `${id} ${t} ${check} ${found.amount}`);
});
test('something in the way at the neck is found, with the place to look', () => {
  const first = Object.keys(looksOf(worn()))[0];
  const add = (k) => { for (const s of [-1, 1]) k.oval(k.on('chest'), 'Headphones_' + s, k.solid('#222222', 0.5), [s * 52, 540, 62], [24, 26, 16]); };
  const r = reviewer(worn(add), first);
  const f = r.measure('folded', 1.9, { lines: true }).collar;
  assert.ok(f.amount > checks.collar.limit);
  assert.match(f.pair.join(), /Headphones/);
  assert.ok(f.lines.length);
});
test('a hand in its pocket is meant to be inside', () => assert.equal(reviewer(muzi, 'midnight').measure('pocket', 1.9).body.amount, 0));
test('the report says what was found and escapes names', () => {
  const html = reportPage({ name: '<b>', names: { a: 'A' }, looks: ['a'], rows: [{ look: 'a', id: 'wave', marks: '0011' }], poses: 4, bad: 2, seconds: 3, fps: 30, pictures: [] });
  assert.match(html, /2 个穿帮/);
  assert.match(html, /data-marks="0011"/);
  assert.doesNotMatch(html, /<b> · /);
});
test('the boot lugs sit round the sole instead of floating beside it', () => {
  let top = reviewer(muzi, 'midnight').parts.body[0];
  while (top.parent) top = top.parent;
  top.updateMatrixWorld(true);
  for (const side of ['R', 'L']) {
    const shoe = top.getObjectByName('Shoe_' + side), turn = shoe.matrixWorld.clone().invert(), v = new Vector3();
    const sole = top.getObjectByName('Sole_' + side), at = sole.geometry.attributes.position, edge = new Box3();
    for (let i = 0; i < at.count; i++) edge.expandByPoint(v.fromBufferAttribute(at, i).applyMatrix4(sole.matrixWorld).applyMatrix4(turn).clone());
    for (let i = 0; i < 26; i++) assert.ok(edge.distanceToPoint(top.getObjectByName(`Lug_${side}_${i}`).getWorldPosition(v).applyMatrix4(turn)) < 2, `${side} ${i}`);
  }
});
