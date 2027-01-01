import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { makeHair } from '../engine/figure/hair.mjs';
import { looksOf, problems } from '../engine/figure/pack.mjs';
import { hairdos } from '../engine/figure/hairdos.mjs';
import muzi from '../characters/muzi/character.mjs';

test('every Muzi look shares the fitted groom and can switch back to recipe hair', () => {
  for (const { pack } of Object.values(looksOf(muzi))) assert.equal(pack.hair.finish, 'v15');
  const pack = { ...muzi, looks: { short: { name: 'Short', hair: hairdos.bob } } };
  assert.notEqual(looksOf(pack).short.pack.hair.finish, 'v15');
  assert.deepEqual(problems(pack), []);
  assert.match(problems({...muzi, hair:{...muzi.hair, locks:{}}}).join(), /v15/);
});

test('V15 carries its tangents, lighting fields and spring-bound roots offline', () => {
  const data = inflateSync(readFileSync(new URL('../characters/muzi/hair-light.bin', import.meta.url)));
  const hair = makeHair(new Group(), muzi.hair);
  let vertices = 0, parts = 0;
  hair.group.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes;
    assert.equal(a.position.count, a.tangent.count);
    assert.ok(o.material.userData.studioGloss);
    vertices += a.position.count;
    parts++;
  });
  assert.equal(parts, 155);
  assert.equal(vertices, 752823);
  assert.equal(data.length, 4 * vertices);
  assert.equal(hair.locks.size, 11);
  const pose = { ParamHairFront: 0.8, ParamMood: 0.9, follow: { crownX: 1, crownY: 2, fringeX: -3, fringeY: 2 } };
  hair.update(pose);
  const matrices = () => Array.from(hair.locks.keys(), o => { o.updateMatrix(); return o.matrix.toArray(); });
  const moved = matrices();
  hair.update({});
  assert.notDeepEqual(moved, matrices());
  hair.update(pose);
  assert.deepEqual(moved, matrices());
});
