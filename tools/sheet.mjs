// One picture that shows whether the character is right: the approved look
// (portrait.png, see tools/portrait.mjs) or else the reference, beside front,
// three-quarter, side and back views, then faces and gestures.
//   npm run sheet -- <id> [--view shape|face|hair|outfit|motion|all] [--look <look>]
//   --only 3               draws just the third view, large.
//   --zoom 0.3,0.2,0.4,0.2  sets one spot of the approved look beside the same spot of ours, large.
//   --crop 0.1,0,0.3,0.4  shows that part of the user's own picture instead: left, top, width, height as shares.
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { launch, page, folder, loadPack, root } from './browser.mjs';

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith('--')), option = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
if (!id) throw Error('Usage: npm run sheet -- <character id> [--view shape|face|hair|outfit|motion|all]');
const known = ['--view', '--look', '--only', '--crop', '--zoom'], odd = args.filter((a, i) => a !== id && !known.includes(a) && !known.includes(args[i - 1]));
if (odd.length) throw Error(`Not understood: ${odd.join(' ')}. Options: ${known.join(' ')}`);
const view = option('view', 'all'), look = option('look', null), only = Number(option('only', 0)), [crop, zoom] = ['crop', 'zoom'].map((n) => option(n, null)?.split(',').map(Number) ?? null);
for (const [n, v] of Object.entries({ crop, zoom })) if (v && (v.length !== 4 || v.some((s) => !(s >= 0 && s <= 1)) || !(v[2] && v[3]))) throw Error(`--${n} needs four shares between 0 and 1: left,top,width,height`);
await loadPack(id);
const { problems, looksOf } = await import('../engine/figure/pack.mjs'), wrong = problems(await loadPack(id));
if (wrong.length) throw Error('character.mjs needs fixing first:\n' + wrong.map((w) => '  ' + w).join('\n'));
const second = look && look !== Object.keys(looksOf(await loadPack(id)))[0] ? look : null;
const read = (name) => {
  const f = readdirSync(folder(id)).find((n) => new RegExp(`^${name}\\.(png|jpe?g|webp)$`, 'i').test(n));
  return f ? `data:image/${path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg')};base64,${readFileSync(path.join(folder(id), f)).toString('base64')}` : null;
};
// The approved look belongs to the first outfit.
const reference = read('reference'), portrait = second ? {} : { front: read('portrait'), body: read('portrait-body'), head: read('portrait-head') };
const browser = await launch();
try {
  const p = await page(browser, `import { sheet } from './engine/stage/sheet.mjs'; import pack from 'pack:character'; globalThis.make = (o) => sheet(pack, o);`, id);
  const result = await p.evaluate((o) => globalThis.make(o), { view, look, reference, portrait, crop, only, zoom });
  if (p.errors.length) { console.error(p.errors.join('\n')); process.exitCode = 1; }
  const out = path.join(folder(id), 'sheets', `${zoom ? 'zoom' : view}${only && !zoom ? '-' + only : ''}${second ? '-' + second : ''}.jpg`);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(result.image.split(',')[1], 'base64'));
  console.log(`${path.relative(root, out)}  ·  ${result.parts} parts, ${Math.round(result.points / 1000)}k points, built in ${Math.round(result.ms)} ms${result.against ? '  ·  against ' + result.against : '  ·  nothing to compare with'}`);
  if (reference && !portrait.front && !second) console.log('No approved look yet, so this compares with a flat drawing. Make one first: npm run portrait -- ' + id);
} finally { await browser.close(); }
