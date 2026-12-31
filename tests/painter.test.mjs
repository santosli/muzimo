// The image generator is somebody else's program, so these run against a
// stand-in named codex that behaves in the ways the real one can.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findPainter, paint } from '../tools/painter.mjs';

const skip = process.platform === 'win32' ? 'the stand-in is a Unix script' : false;
const names = ['MUZIMO_CODEX', 'CHIBI_CODEX', 'CODEX_HOME', 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'FAKE'], kept = Object.fromEntries(names.map((n) => [n, process.env[n]]));
const put = (values) => { for (const n of names) if (values[n] === undefined) delete process.env[n]; else process.env[n] = values[n]; };
let room;
before(() => {
  room = mkdtempSync(path.join(tmpdir(), 'muzimo-test-'));
  mkdirSync(path.join(room, 'bin'));
  const file = path.join(room, 'bin/codex');
  writeFileSync(file, `#!${process.execPath}
const fs = require('fs'), path = require('path'), a = process.argv.slice(2), way = process.env.FAKE;
if (a[0] === '--version') console.log('codex-cli 9');
else if (a[0] === 'login') { if (way === 'signedout') { console.log('Not logged in'); process.exit(1); } console.log('Logged in'); }
else if (a[0] === 'features') console.log('image_generation   stable   ' + (way === 'off' ? 'false' : 'true'));
else if (a.includes('--help')) console.log('--ignore-user-config --ignore-rules');
else {
  const prompt = fs.readFileSync(0, 'utf8');
  fs.writeFileSync(path.join(process.env.CODEX_HOME, 'asked.json'), JSON.stringify({ a, prompt }));
  console.log(JSON.stringify({ type: 'thread.started', thread_id: 't1' }));
  if (way === 'slow') return setTimeout(() => {}, 60000);
  if (way !== 'refuse') { const d = path.join(process.env.CODEX_HOME, 'generated_images/t1'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'x.png'), 'picture'); }
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: way === 'refuse' ? 'I cannot draw this person.' : 'done' } }));
}`);
  chmodSync(file, 0o755);
});
after(() => { put(kept); rmSync(room, { recursive: true, force: true }); });
const as = (way, program = 'bin/codex') => put({ MUZIMO_CODEX: path.join(room, program), FAKE: way, CODEX_HOME: mkdtempSync(path.join(room, 'home-')) });

test('says why there is no image generator', { skip }, () => {
  as('', 'nothing');
  assert.match(findPainter().why, /not installed/);
  as('signedout');
  assert.match(findPainter().why, /not signed in/);
  as('off');
  assert.match(findPainter().why, /switched off/);
  as('fine');
  assert.deepEqual(findPainter(), { ready: true, name: 'Codex' });
  process.env.CODEX_THREAD_ID = 'x';
  assert.equal(findPainter().inside, true);
});
test('fetches the picture and gives Codex nothing but the right to look', { skip }, async () => {
  as('fine');
  const out = path.join(room, 'out.png');
  await paint({ prompt: 'draw', images: ['a.png', 'b.png'], out });
  assert.equal(readFileSync(out, 'utf8'), 'picture');
  const { a, prompt } = JSON.parse(readFileSync(path.join(process.env.CODEX_HOME, 'asked.json'), 'utf8'));
  assert.equal(prompt, 'draw');
  assert.equal(a[a.indexOf('-s') + 1], 'read-only');
  assert.deepEqual(a.filter((v, i) => a[i - 1] === '-i').map((f) => path.basename(f)), ['a.png', 'b.png']);
});
test('passes on what Codex said when it made nothing, and stops when it hangs', { skip }, async () => {
  const out = path.join(room, 'none.png');
  as('refuse');
  await assert.rejects(paint({ prompt: 'draw', images: [], out }), /It said: I cannot draw this person/);
  as('slow');
  await assert.rejects(paint({ prompt: 'draw', images: [], out, minutes: 0.02 }), /did not finish/);
  assert.equal(existsSync(out), false);
});
