import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleWave } from '../engine/media/sample.mjs';
import { readCaptions } from '../engine/media/listening.mjs';
import { performReading } from '../engine/motion/direction.mjs';
import { analyse } from '../engine/motion/performance.mjs';

test('the sample voice is loud enough, never clips, and is the same every time', () => {
  const a = sampleWave(), b = sampleWave();
  const peak = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert.ok(peak > 0.2 && peak < 0.98, 'peak ' + peak);
  assert.deepEqual(a.subarray(0, 200000), b.subarray(0, 200000));
});
test('the mouth opens on the voice and rests in silence', () => {
  const m = analyse(sampleWave(), 48000);
  assert.ok(m.duration > 8);
  assert.ok(m.beats.length > 0 && m.silences.length > 0);
});
test('subtitles become timed words', () => {
  const words = readCaptions('1\n00:00:01,000 --> 00:00:02,000\n你好，世界\n\n2\n00:00:03.000 --> 00:00:04.000\n<i>Hello there</i>\n\n3\n00:01:00,000 --> 00:01:02,000\n太晚了', 10);
  assert.deepEqual(words.map((w) => w.text), ['你', '好', '世', '界', 'Hello ', 'there ']);
  assert.deepEqual(words.map((w) => w.stop), [undefined, 1, undefined, 2, undefined, 2]);
  assert.ok(words.every((w) => w.t >= 0.8 && w.t < 4));
});
test('broken subtitles give nothing instead of failing', () => assert.deepEqual(readCaptions('hello\n--> \n', 10), []));
test('a reading becomes a performance that fits the sound', () => {
  const plan = performReading({ source: 'quiet', lines: [] }, 6);
  assert.ok(plan.direction && Array.isArray(plan.cues));
  assert.ok(Math.abs(plan.direction.shots.at(-1).until - 6) < 0.05);
});
