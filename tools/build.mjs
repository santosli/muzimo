// Pack one character into one file: dist/<id>/studio.html. It opens with a
// double click, needs no server and never goes online.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bundle, loadPack, root } from './browser.mjs';

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith('--'));
if (!id) throw Error('Usage: npm run build -- <character id>');
const pack = await loadPack(id), { problems } = await import('../engine/figure/pack.mjs'), wrong = problems(pack);
if (wrong.length) { console.error(wrong.map((w) => '  pack: ' + w).join('\n')); process.exit(1); }
const text = (f) => readFileSync(path.join(root, f), 'utf8');
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const version = (n) => JSON.parse(text(`node_modules/${n}/package.json`)).version;
const notices = [
  'Muzimo\n' + text('LICENSE'),
  `three ${version('three')} · https://github.com/mrdoob/three.js\n` + text('node_modules/three/LICENSE'),
  `mediabunny ${version('mediabunny')}, unmodified · source: https://github.com/Vanilagy/mediabunny\n` + text('node_modules/mediabunny/LICENSE'),
].join('\n\n────────\n\n');
const { outputFiles, metafile } = await bundle(`import './studio/app/app.mjs';`, id, { minify: !args.includes('--debug'), metafile: true, define: { NOTICES: JSON.stringify(notices) } });
let page = text('studio/index.html').replaceAll('__NAME__', () => escape(pack.name));
for (const [slot, value] of [['/*__STYLE__*/', text('studio/studio.css')], ['/*__SCRIPT__*/', outputFiles[0].text.replace(/<\/script/gi, '<\\/script')]]) {
  if (page.split(slot).length !== 2) throw Error('Expected exactly one ' + slot);
  page = page.replace(slot, () => value);
}
const out = path.join(root, 'dist', id, 'studio.html');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, page);
if (args.includes('--modules')) console.log(Object.keys(metafile.inputs).filter((f) => !f.includes('node_modules')).join('\n'));
console.log(path.relative(root, out), (page.length / 1e6).toFixed(2) + ' MB');
