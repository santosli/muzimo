import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { root } from '../tools/paths.mjs';

const read = (p) => readFileSync(p, 'utf8');
const cli = (...args) => spawnSync(process.execPath, [path.join(root, 'tools/skills.mjs'), ...args], { encoding: 'utf8' });
const names = ['muzimo', ...readdirSync(path.join(root, 'skills')).filter((n) => n.startsWith('muzimo-'))];

test('each skill resolves its guide and all linked resources from the same checkout', () => {
  const listing = cli();
  assert.equal(listing.status, 0, listing.stderr);
  for (const name of names) {
    const folder = name === 'muzimo' ? root : path.join(root, 'skills', name);
    const doc = read(path.join(folder, 'SKILL.md'));
    assert.ok(listing.stdout.split('\n').some((line) => line.split(' ')[0] === name));
    assert.equal(doc.split(/\r?\n/)[1], 'name: ' + name);
    assert.ok(read(path.join(folder, 'agents/openai.yaml')).includes('$' + name + ' '));
    for (const [, link] of doc.matchAll(/\]\(([^)]+)\)/g)) {
      if (link.startsWith('https://')) continue;
      const file = path.resolve(folder, link.split('#')[0]);
      assert.ok(existsSync(file), file);
      assert.ok(realpathSync(file).startsWith(root + path.sep));
    }
  }
});

test('selective linking is repeatable, rejects invalid names and preserves other entries', (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'muzimo skills '));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const link = (...ids) => cli('--link', folder, ...ids);
  assert.notEqual(link('../muzimo').status, 0);
  assert.deepEqual(readdirSync(folder), []);
  for (let i = 0; i < 2; i++) {
    const result = link('muzimo-hair');
    assert.equal(result.status, 0, result.stderr);
  }
  assert.deepEqual(readdirSync(folder), ['muzimo-hair']);
  const occupied = path.join(folder, 'muzimo-clothing');
  writeFileSync(occupied, 'existing');
  assert.notEqual(link('muzimo', 'muzimo-clothing').status, 0);
  assert.equal(read(occupied), 'existing');
  assert.ok(!existsSync(path.join(folder, 'muzimo')));
  const result = link('muzimo', 'muzimo-inspection');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(realpathSync(path.join(folder, 'muzimo')), root);
  assert.equal(realpathSync(path.join(folder, 'muzimo-inspection')), path.join(root, 'skills/muzimo-inspection'));
});
