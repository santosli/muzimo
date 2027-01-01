import test from 'node:test';
import assert from 'node:assert/strict';
import { problems, looksOf, abilities } from '../engine/figure/pack.mjs';
import { hairdos, tracer } from '../engine/figure/hairdos.mjs';
import { makeHair } from '../engine/figure/hair.mjs';
import { borrowed } from '../engine/figure/strands.mjs';
import { weaves, wovenCloth } from '../engine/figure/loom.mjs';
import { spread } from '../engine/figure/layout.mjs';
import { fineSkin, deepTone } from '../engine/figure/complexion.mjs';
import { createFigure } from '../engine/figure/figure.mjs';
import { surface, box } from '../engine/motion/shape.mjs';
import { makeSkull } from '../engine/figure/skull.mjs';
import { limb, melt, moulded } from '../engine/figure/field.mjs';
import { Color, Group } from 'three';
import muzi from '../characters/muzi/character.mjs';

const pack = (more = {}) => ({ id: 'a', name: 'A', hair: hairdos.bob, ...more });
test('the example is a good pack', () => assert.deepEqual(problems(muzi), []));
test('every ready haircut is accepted', () => { for (const [n, hair] of Object.entries(hairdos)) assert.deepEqual(problems(pack({ hair })), [], n); });
test('a wrong setting is named, with the known ones', () => {
  const [w] = problems(pack({ eyes: { widht: 3 } }));
  assert.match(w, /eyes\.widht is not a setting/);
  assert.match(w, /width/);
});
test('wrong choices, colours and ids are explained', () => {
  const list = problems({ ...pack({ outfit: { top: { collar: 'fur', color: '#fff' } } }), id: 'My Hero' }).join('\n');
  assert.match(list, /outfit\.top\.collar is "fur"\. Use one of: round/);
  assert.match(list, /#rrggbb/);
  assert.match(list, /id must be lowercase/);
});
test('slips inside a lock are caught', () => {
  const lock = (o) => problems(pack({ hair: { ...hairdos.bob, locks: { a: { az: [0, 0], y: [300, 200], out: [1, 2], width: 20, ...o } } } })).join('\n');
  assert.equal(lock({}), '');
  assert.match(lock({ colour: 1 }), /hair\.locks\.a\.colour is not a setting/);
  assert.match(lock({ az: [0, 1, 2] }), /has 3 numbers but y has 2/);
  assert.match(lock({ out: [1, NaN] }), /not a number/);
  assert.match(lock({ fan: { count: 3 } }), /fan\.from is missing/);
});
test('a lock may be given as points in space', () => {
  const lock = (o) => problems(pack({ hair: { locks: { a: { width: 30, ...o } } } })).join(' ');
  assert.equal(lock({ at: [[0, 300, 60], [10, 200, 150]], face: [0, 0, 1], round: true, color: '#2a72ff' }), '');
  assert.match(lock({ at: [[0, 300], [10, 200]] }), /at least two points written \[x, y, z\]/);
  assert.match(lock({ at: [[0, 300, 1], [10, 200, 1]], fan: { count: 3, from: 0, to: 9 } }), /both at and fan/);
});
test('points traced off the front picture lie on the hair', () => {
  const { over, behind } = tracer({ top: 320 });
  assert.deepEqual(over(0, 100, 0), [0, 100, 145]);
  assert.ok(over(100, 100)[2] < over(0, 100)[2] && over(0, 100, 10)[2] > over(0, 100, 0)[2]);
  assert.ok(behind(0, 100)[2] < -140 && Number.isFinite(over(400, 330)[2]));
});
test('a group of a ready haircut can be left out', () => assert.deepEqual(problems(pack({ hair: { ...hairdos.bob, locks: { ...hairdos.bob.locks, side: undefined } } })), []));
test('numbers far outside their range and named colours are refused', () => {
  assert.match(problems(pack({ eyes: { width: 80 } })).join(), /eyes\.width is 80\. It has to be a number from 18 to 46/);
  assert.match(problems(pack({ hair: { ...hairdos.bob, color: 'brown' } })).join(), /hair\.color is "brown"\. Write colours as #rrggbb/);
});
test('an empty pack gives sentences instead of crashing', () => assert.ok(problems({}).length >= 3 && problems(undefined).length >= 3));
test('a look changes only what it mentions', () => {
  const looks = looksOf(muzi);
  // The first look is the default. Takes saved before it existed keep host and cosy.
  assert.deepEqual(Object.keys(looks), ['midnight', 'host', 'cosy']);
  assert.equal(looks.midnight.pack.outfit.top.weave, 'leather');
  assert.equal(looks.host.pack.glasses.color, muzi.glasses.color);
  assert.deepEqual(looks.midnight.pack.hair, looks.host.pack.hair);
  assert.equal(looks.cosy.pack.outfit.bottom.weave, 'corduroy');
  assert.equal(looks.host.pack.outfit.bottom.weave, 'twill');
  assert.equal(looks.cosy.pack.eyes.width, muzi.eyes.width);
  assert.equal(looks.cosy.pack.outfit.bottom.type, looks.host.pack.outfit.bottom.type);
  assert.deepEqual(looks.cosy.pack.hair, looks.host.pack.hair);
  assert.notEqual(looks.cosy.pack.outfit.top.color, looks.host.pack.outfit.top.color);
});
test('a look with another haircut drops the first one and keeps its colour', () => {
  const { a, b, c } = looksOf(pack({ hair: { ...hairdos.bun, color: '#112233' }, looks: { a: { name: 'a' }, b: { name: 'b', hair: hairdos.long }, c: { name: 'c', hair: { color: '#445566' } } } }));
  assert.deepEqual(Object.keys(b.pack.hair.locks), Object.keys(hairdos.long.locks));
  assert.equal(b.pack.hair.color, '#112233');
  assert.ok(a.pack.hair.bun && c.pack.hair.bun && !b.pack.hair.bun);
  assert.equal(c.pack.hair.color, '#445566');
});
test('gestures follow what the character wears', () => {
  for (const { pack: look } of Object.values(looksOf(muzi))) {
    for (const key of ['glasses', 'collar', 'watch', 'pocket']) assert.ok(abilities(look).includes(key));
  }
  assert.ok(!abilities(pack()).includes('glasses'));
  assert.ok(!abilities(pack({ outfit: { bottom: { type: 'skirt' } } })).includes('pocket'));
});
test('every ready haircut can be combed into strands', () => {
  for (const [n, hair] of Object.entries(hairdos)) {
    assert.deepEqual(problems(pack({ hair: { ...hair, finish: 'combed', strands: 0.5, loose: 1 } })), [], n);
    const names = (finish) => { const out = []; makeHair(new Group(), { ...hair, color: '#4a342b', finish }).group.traverse((o) => o.isMesh && out.push(o)); return out; };
    const plain = names('vinyl'), combed = names('combed'), locks = combed.filter((o) => !borrowed.has(o)), strands = combed.filter((o) => borrowed.has(o));
    assert.deepEqual(locks.map((o) => o.name), plain.map((o) => o.name), n);
    assert.ok(strands.length > 5, n);
    // Each strand corner names a real corner of its own lock, and nothing of
    // that list may end up in an exported model.
    for (const o of strands) {
      const list = borrowed.get(o), size = o.parent.geometry.attributes.position.count;
      assert.equal(list.length, o.geometry.attributes.position.count);
      assert.ok(list.every((i) => i < size), `${n} ${o.name}`);
      assert.deepEqual(o.userData, {});
    }
  }
});
test('fur needs combed hair', () => {
  assert.equal(makeHair(new Group(), { ...hairdos.bob, color: '#4a342b' }).fur(), null);
  assert.match(problems(pack({ hair: { ...hairdos.bob, finish: 'silk' } })).join(), /hair\.finish is "silk"\. Use one of: vinyl, combed/);
});
test('cloth keeps the colour it was given', () => {
  for (const weave of Object.keys(weaves)) for (const colour of ['#ffffff', '#8fb4f0', '#4f7fd8', '#22222a']) {
    const m = wovenCloth('a', colour, { weave }), { data } = m.map.image;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += (data[i] / 255) ** 2.2;
    const seen = (m.color.g * sum) / (data.length / 4), asked = new Color(colour).g;
    assert.ok(Math.max(m.color.r, m.color.g, m.color.b) <= 1.0001, `${weave} ${colour} is brighter than a model file can say`);
    // White has no room above it, so the shade between threads shows a little.
    assert.ok(seen / asked > (colour === '#ffffff' ? 0.87 : 0.97) && seen / asked < 1.03, `${weave} ${colour}: ${(seen / asked).toFixed(2)}`);
  }
  assert.throws(() => wovenCloth('a', '#ffffff', { weave: 'felt' }), /no weave "felt"/);
});
test('two yarns give a cloth both colours', () => {
  const m = wovenCloth('a', '#bcd9ff', { weave: 'marled', ground: '#4a8ae6' }), { data } = m.map.image, reds = [];
  assert.deepEqual(m.color.toArray(), [1, 1, 1]);
  for (let i = 0; i < data.length; i += 4) reds.push(data[i]);
  assert.ok(Math.min(...reds.slice(0, 9000)) < 85 && Math.max(...reds.slice(0, 9000)) > 175, 'one of the yarns is missing');
});
test('sculpted lashes reach the measured tips and stay whole when the eye shuts', () => {
  const tips = [[30, 32], [48, 18]], { face } = createFigure(pack({ eyes: { x: 60, y: 108, round: 1, lash: { style: 'swept', tips } } }));
  for (const [s, n] of [[-1, 'R'], [1, 'L']]) tips.forEach(([x, y], i) => {
    const { position } = face.group.getObjectByName(`Lash_Point_${i}_${n}`).geometry.attributes;
    let far = Infinity;
    for (let k = 0; k < position.count; k++) far = Math.min(far, Math.hypot(position.getX(k) - s * (60 + x), position.getY(k) - 108 - y));
    assert.ok(far < 0.6, `${n}${i} ends ${far.toFixed(1)} away`);
  });
  const { morphAttributes, attributes } = face.group.getObjectByName('Lashes_L').geometry, shut = morphAttributes.position[0];
  for (let k = 0; k < shut.count; k++) assert.ok(attributes.position.getY(k) + shut.getY(k) < 112, 'part of the lash stays up');
});
test('silk is a choice, and combed hair without it is unchanged', () => {
  const group = new Group(), hair = makeHair(group, { ...hairdos.bob, finish: 'combed', silk: true, color: '#f7e3e6' });
  assert.ok(hair.material.userData.silk);
  assert.equal(makeHair(new Group(), { ...hairdos.bob, finish: 'combed' }).material.userData.silk, undefined);
});
test('a weave has the same size on every part', () => {
  // The same strip, with surface numbers running 0–1 and 0–40.
  const step = (su, sv) => { const g = surface(20, 20, (u, v) => [120 * u, 200 * v, 0, null, su * u, sv * v]); spread(g, 40); const { uv } = g.attributes; return [uv.getX(1) - uv.getX(0), uv.getY(21) - uv.getY(0)].map((x) => +x.toFixed(4)); };
  assert.deepEqual(step(1, 1), [0.15, 0.25]);
  assert.deepEqual(step(40, 0.02), [0.15, 0.25]);
  const loose = box(new Group(), 'b', undefined, [0, 0, 0], [30, 30, 30]).geometry;
  spread(loose, 40);
  assert.ok(loose.attributes.uv.array.every(Number.isFinite));
});
test('skin deepens in its own hue', () => {
  const [r, , b] = deepTone('#ffdfcf'), blue = deepTone('#9db8e8');
  assert.ok(r > 3 * b && blue[2] > 3 * blue[0]);
  const m = fineSkin('#6b4230');
  assert.equal(m.variant('face'), m.variant('face'));
  assert.equal(m.variant('hand').live.fill, m.live.fill);
});
test('a finely finished character builds, and its brow hairs share the brow\'s weights', () => {
  const list = pack({ skin: { finish: 'fine' }, brows: { finish: 'combed' }, outfit: { top: { weave: 'cable' }, legs: { type: 'socks', weave: 'rib' }, bottom: { type: 'skirt', weave: 'wool' } } });
  assert.deepEqual(problems(list), []);
  const parts = {};
  createFigure(list).root.traverse((o) => { if (o.isMesh) parts[o.name] = o; });
  for (const s of ['R', 'L']) assert.equal(parts['Eyebrow_Hairs_' + s].morphTargetInfluences, parts['Eyebrow_' + s].morphTargetInfluences);
  assert.equal(parts.Top_Neckband.material.map.name, 'Weave_rib');
  assert.equal(parts.Head_Sculpt.material.name, 'Skin_Face');
  assert.match(problems(pack({ outfit: { top: { weave: 'silk' } } })).join(), /outfit\.top\.weave is "silk"\. Use one of: jersey/);
});
const meshes = (spec) => { const parts = {}; createFigure(pack(spec)).root.traverse((o) => { if (o.isMesh) parts[o.name] = o; }); return parts; };
// Every edge of a closed skin is shared by exactly two triangles.
const openEdges = (g) => {
  const p = g.attributes.position, at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(), edges = new Map(), ix = g.index;
  for (let i = 0; i < ix.count; i += 3) for (let k = 0; k < 3; k++) { const e = [at(ix.getX(i + k)), at(ix.getX(i + ((k + 1) % 3)))].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); }
  return [...edges.values()].filter((n) => n !== 2).length;
};
test('melted shapes come out as one closed skin, facing outwards', () => {
  const a = limb([-20, 0, 0, 14], [0, 0, 0, 14]), b = limb([0, 0, 0, 12], [18, 30, 0, 9]), o = moulded(new Group(), 'm', undefined, (x, y, z) => melt(a(x, y, z), b(x, y, z), 10), [[-44, -24, -24], [40, 50, 24]]);
  assert.equal(openEdges(o.geometry), 0);
  const { position: p, normal: n } = o.geometry.attributes;
  for (let i = 0; i < p.count; i += 7) assert.ok(melt(a(p.getX(i) + n.getX(i), p.getY(i) + n.getY(i), p.getZ(i) + n.getZ(i)), b(p.getX(i) + n.getX(i), p.getY(i) + n.getY(i), p.getZ(i) + n.getZ(i)), 10) > 0.5);
});
test('bare shoulders are one piece with the chest and follow both arms', () => {
  const { Bust_Skin: o } = meshes({ outfit: { sleeve: { type: 'none' } } }), names = o.skeleton.bones.map((b) => b.name), w = o.geometry.attributes.skinWeight, ids = o.geometry.attributes.skinIndex, used = new Set();
  for (let i = 0; i < w.count; i++) { let sum = 0; for (let k = 0; k < 4; k++) { const q = w.getComponent(i, k); sum += q; if (q > 0.5) used.add(names[ids.getComponent(i, k)]); } assert.ok(Math.abs(sum - 1) < 1e-4); }
  for (const bone of ['Chest', 'UpperArm_R', 'UpperArm_L']) assert.ok(used.has(bone), bone);
});
test('a shaped leg has a knee where the joint is', () => {
  const leg = (legs) => meshes({ outfit: { bottom: { type: 'shorts' }, legs } }).Trouser_Leg_L, joint = (o) => o.skeleton.bones[2].getWorldPosition(o.position.clone()).y;
  assert.equal(joint(leg({})), 166);
  assert.equal(joint(leg({ form: 'shaped', knee: 30 })), 196);
  assert.match(problems(pack({ outfit: { legs: { form: 'round' } } })).join(), /legs\.form/);
});
test('the clog stands on its own sole', () => {
  const parts = meshes({ outfit: { shoes: { type: 'clog' }, bottom: { type: 'shorts' } } });
  parts.Sole_L.geometry.computeBoundingBox();
  const { min, max } = parts.Sole_L.geometry.boundingBox;
  assert.ok(min.y >= 0 && min.y < 1 && max.z > 80 && min.z < -50);
});
test('a narrower jaw leaves everything above the eyes alone', () => {
  const a = makeSkull(), b = makeSkull({ jaw: 1, short: 5 });
  for (const y of [130, 180, 260, 310]) assert.ok(Math.abs(a.at(y, 1) - b.at(y, 1)) < 0.2);
  assert.ok(b.at(40, 1) < 0.86 * a.at(40, 1));
  assert.equal(b.base, 5);
});
test('something worn round the ankle bends with the leg under it', () => {
  const spec = pack({ outfit: { bottom: { type: 'shorts' }, legs: { form: 'shaped' } } });
  spec.parts = (k) => { k.withLegs(k.coat(k.on('hips'), 'Wrap', k.solid('#ffffff', 0.8), 24, 12, (u, v) => [...k.leg(1, k.TAU * u, k.mix(130, 60, v), 2, 'hips'), [1, 1, 1], u, v], { wrap: true })); };
  let wrap; const model = createFigure(spec); model.root.traverse((o) => { if (o.name === 'Wrap') wrap = o; });
  const names = wrap.skeleton.bones.map((b) => b.name), ids = wrap.geometry.attributes.skinIndex, w = wrap.geometry.attributes.skinWeight, most = new Set();
  for (let i = 0; i < w.count; i++) for (let k = 0; k < 4; k++) if (w.getComponent(i, k) > 0.6) most.add(names[ids.getComponent(i, k)]);
  assert.deepEqual([...most].sort(), ['Ankle_L', 'Knee_L']);
});
