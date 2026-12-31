// Start a character: npm run new -- <id> [--name 名字] [--image path/to/picture.png]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { folder, root } from './browser.mjs';

const args = process.argv.slice(2), option = (n) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : null);
const id = args[0]?.startsWith('--') ? null : args[0], image = option('image'), name = option('name') ?? id;
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) throw Error('Usage: npm run new -- <id> [--name 名字] [--image picture.png]   The id is lowercase letters, digits and dashes.');
const dir = folder(id), file = path.join(dir, 'character.mjs');
if (existsSync(file)) throw Error(`characters/${id} already exists. Choose another id, or edit it.`);
const kind = image && path.extname(image).toLowerCase();
if (image && !existsSync(image)) throw Error('There is no picture at ' + image);
if (image && !['.png', '.jpg', '.jpeg', '.webp'].includes(kind)) throw Error('The picture has to be PNG, JPG or WebP.');
mkdirSync(dir, { recursive: true });
const safe = name.replace(/[\\'\r\n]/g, '');
writeFileSync(file, readFileSync(path.join(root, 'tools/starter/character.mjs'), 'utf8').replaceAll('__ID__', id).replaceAll('__NAME__', () => safe));
if (image) copyFileSync(image, path.join(dir, 'reference' + kind));
console.log(`characters/${id}/character.mjs${image ? `\ncharacters/${id}/reference${kind}  (stays on this machine, git ignores it)` : '\nNo picture yet: put it beside character.mjs as reference.png'}\nNext: ${image ? 'npm run portrait' : 'npm run sheet'} -- ${id}${image ? '' : ' --view shape'}`);
