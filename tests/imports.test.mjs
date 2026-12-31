// Everything imported has to exist and be used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { root } from '../tools/paths.mjs';

const files = ['engine', 'studio', 'tools'].flatMap((d) => readdirSync(path.join(root, d), { recursive: true }).filter((f) => f.endsWith('.mjs') && !f.includes('starter')).map((f) => path.join(root, d, f)));
test('no file imports a name it does not use', () => {
  const idle = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const [whole, names] of text.matchAll(/^import \{([^}]*)\} from [^;]+;/gm))
      for (const n of names.split(',').map((x) => x.trim().split(' as ').at(-1)).filter(Boolean))
        if (!new RegExp('(?<![\\w$])' + n.replace('$', '\\$') + '(?![\\w$])').test(text.replace(whole, ''))) idle.push(path.relative(root, f) + ': ' + n);
  }
  assert.deepEqual(idle, []);
});
