import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, projectExtension, isProjectName } from '../engine/media/project.mjs';
import { stockWardrobe } from '../engine/media/wardrobe.mjs';

stockWardrobe({ garden: { name: 'Garden' }, rain: { name: 'Rain' } });

// Independent v1 fixture, including non-ASCII metadata and separate media.
function legacy() {
  const data = new TextEncoder().encode(JSON.stringify({
    version: 1, filename: '原声.wav', audioLength: 4, imageType: 'image/png', background: 'custom',
    ratio: 'tall', stance: 'talk', cues: [{ name: 'wave', time: 0.5 }],
    settings: { lipOffsetMs: 85 }, view: { yaw: -21 }, wardrobe: { fixed: 'rain' }
  }));
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, data.length, true);
  return new Blob(['CHIBI3D1', size, data, new Uint8Array([7, 6, 5, 4, 3, 2, 1])]);
}

test('read old takes and save only Muzimo projects without altering media or cues', async () => {
  const old = legacy();
  const session = await unpack(old);
  const saved = pack(session);
  assert.equal(await old.slice(0, 8).text(), 'CHIBI3D1');
  assert.equal(await saved.slice(0, 8).text(), 'MUZIMO01');
  const restored = await unpack(saved);
  assert.equal(restored.filename, '原声.wav');
  assert.equal(restored.ratio, 'tall');
  assert.equal(restored.view.yaw, -21);
  assert.equal(restored.wardrobe.fixed, 'rain');
  assert.equal(restored.settings.lipOffsetMs, 85);
  assert.deepEqual(restored.cues, [{ time: 0.5, name: 'wave' }]);
  assert.deepEqual([...new Uint8Array(restored.raw)], [7, 6, 5, 4]);
  assert.equal(restored.photo.type, 'image/png');
  assert.deepEqual([...new Uint8Array(await restored.photo.arrayBuffer())], [3, 2, 1]);
});

test('file routing accepts both suffixes but the codec still verifies the bytes', async () => {
  assert.equal(projectExtension, '.muzimo');
  for (const name of ['Take.MUZIMO', 'Take.muzimo', 'Take.CHIBI', 'Take.chibi']) assert.ok(isProjectName(name));
  for (const name of ['Take.chibi.mp3', 'Take.muzi', 'muzimo', 'audio.wav']) assert.ok(!isProjectName(name));
  for (const file of [new Blob(['MUZIMO01']), new Blob(['MUZIMO02', legacy().slice(8)]),
    new Blob(['MUZIMO01', new Uint8Array([1, 0, 0, 0]), '{!']), legacy().slice(0, -5)]) {
    await assert.rejects(unpack(file), /\.muzimo/);
  }
});
