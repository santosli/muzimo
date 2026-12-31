import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const exampleId = 'muzi';
export const characterId = (args) => args.length ? args.find((arg) => !arg.startsWith('--')) : exampleId;
export const folder = (id) => path.join(root, 'characters', id);
// People and agents read these messages; a stack trace buries them.
process.on('uncaughtException', (e) => { console.error((e?.message ?? String(e)).split(/\n\s+at /)[0].replace(/^page\.evaluate: (Error: )?/, '').replaceAll(root + path.sep, '')); if (process.env.DEBUG) console.error(e.stack); process.exit(1); });
