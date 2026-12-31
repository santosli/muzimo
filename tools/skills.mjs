// Link only requested entry points. Every skill uses this checkout's engine.
import { lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';

const skills = new Map([
  ['muzimo', '.'],
  ['muzimo-hair', 'skills/muzimo-hair'],
  ['muzimo-clothing', 'skills/muzimo-clothing'],
  ['muzimo-inspection', 'skills/muzimo-inspection'],
]);
const [operation, destination, ...names] = process.argv.slice(2);
const usage = 'npm run skills -- --link <skills-directory> <name> [more names]';
if (!operation || operation === '--help') {
  for (const [name, dir] of skills) console.log(name.padEnd(20), path.join(dir, 'SKILL.md'));
  console.log('\n' + usage);
} else {
  if (operation !== '--link' || !destination || !names.length) throw Error(usage);
  const folder = path.resolve(destination);
  // Check the whole selection before touching any existing installation.
  const plan = [...new Set(names)].map((name) => {
    if (!skills.has(name)) throw Error('Unknown Muzimo skill: ' + name);
    const source = path.join(root, skills.get(name));
    const file = path.join(source, 'SKILL.md');
    if (!readFileSync(file, 'utf8').split(/\r?\n/).includes('name: ' + name)) throw Error('Check ' + file);
    const target = path.join(folder, name);
    const existing = lstatSync(target, { throwIfNoEntry: false });
    if (existing && (!existing.isSymbolicLink() || realpathSync(target) !== realpathSync(source))) {
      throw Error('Already occupied: ' + target);
    }
    return { source, target, existing };
  });
  mkdirSync(folder, { recursive: true });
  for (const { source, target, existing } of plan) {
    if (!existing) symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
    if (realpathSync(target) !== realpathSync(source)) throw Error('Link verification failed: ' + target);
    console.log(existing ? 'Already linked' : 'Linked', target);
  }
}
