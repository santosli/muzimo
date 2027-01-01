// Automatic review: every gesture of every look, frame by frame, measured
// instead of looked at. Writes a page with one cell per pose and a picture of
// each fault.
//   npm run review -- <id> [--look <look>] [--fps 30] [--jobs 3]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, page, loadPack, root, characterId } from './browser.mjs';
import { problems, looksOf } from '../engine/figure/pack.mjs';
import { reviewer, checks, gestureNames } from '../engine/review/review.mjs';

if (!isMainThread) {
  const pack = await loadPack(workerData.id), ready = new Map();
  parentPort.on('message', ({ look, gesture, fps }) => {
    if (!ready.has(look)) ready.clear(), ready.set(look, reviewer(pack, look));
    parentPort.postMessage({ look, ...ready.get(look).sweep(gesture, fps) });
  });
} else {
  const args = process.argv.slice(2), id = characterId(args), option = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
  const fps = Number(option('fps', 30)), jobs = Number(option('jobs', 3)), only = option('look', null);
  if (!(fps >= 1 && fps <= 120) || !Number.isInteger(jobs) || jobs < 1) throw Error('--fps takes 1 to 120, --jobs a whole number');
  const pack = await loadPack(id), wrong = problems(pack);
  if (wrong.length) throw Error('character.mjs needs fixing first:\n' + wrong.map((w) => '  ' + w).join('\n'));
  const names = Object.fromEntries(Object.entries(looksOf(pack)).map(([k, v]) => [k, v.name ?? k]));
  const looks = only ? [only] : Object.keys(names);
  if (only && !names[only]) throw Error(`There is no look "${only}". Choose from: ${Object.keys(names).join(', ')}`);
  const from = performance.now(), rows = [], sewn = {};
  const tasks = looks.flatMap((look) => { const r = reviewer(pack, look); sewn[look] = r.sewn; return r.gestures.map((gesture) => ({ look, gesture, fps })); });
  const total = tasks.length;
  await Promise.all(Array.from({ length: Math.min(jobs, total) }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { id } });
    const next = () => { const t = tasks.shift(); t ? w.postMessage(t) : w.terminate().then(done); };
    w.on('message', (row) => { rows.push(row); if (rows.length % 20 === 0) console.log(`  ${rows.length} / ${total} gestures`); next(); });
    w.on('error', fail);
    next();
  })));
  const seconds = (performance.now() - from) / 1000, poses = rows.reduce((n, r) => n + r.marks.length, 0), bad = rows.reduce((n, r) => n + r.marks.split('1').length - 1, 0);
  const faults = rows.flatMap((r) => Object.entries(r.worst).filter(([, w]) => w.fail).map(([check, w]) => ({ look: r.look, gesture: r.id, check, ...w }))).sort((a, b) => b.amount / checks[b.check].limit - a.amount / checks[a.check].limit);
  // The page that people look at draws the pictures, so they match what they see.
  const browser = await launch();
  let pictures = [];
  try {
    const p = await page(browser, `import { portraits } from './engine/review/pictures.mjs'; import pack from 'pack:character'; globalThis.draw = (f) => portraits(pack, f);`, id);
    for (const look of looks) pictures.push(...(await p.evaluate((f) => globalThis.draw(f), faults.filter((f) => f.look === look).slice(0, 8))).map((image, i) => ({ image, fault: faults.filter((f) => f.look === look)[i] })));
    if (p.errors.length) throw Error(p.errors.join('\n'));
  } finally { await browser.close(); }
  const { reportPage } = await import('../engine/review/page.mjs');
  const out = path.join(root, 'dist', id, 'review');
  mkdirSync(out, { recursive: true });
  const order = new Map(Object.keys(gestureNames).map((k, i) => [k, i]));
  rows.sort((a, b) => looks.indexOf(a.look) - looks.indexOf(b.look) || order.get(a.id) - order.get(b.id));
  writeFileSync(path.join(out, 'review.json'), JSON.stringify({ character: id, fps, seconds: +seconds.toFixed(1), poses, bad, checks, rows, sewn }));
  writeFileSync(path.join(out, 'index.html'), reportPage({ name: pack.name ?? id, names, looks, rows, poses, bad, seconds, fps, pictures }));
  console.log(`\n${poses.toLocaleString('en')} poses, ${looks.length} look${looks.length > 1 ? 's' : ''}, in ${Math.round(seconds)} s  ·  ${bad.toLocaleString('en')} with a fault`);
  for (const f of faults) console.log(`  FAIL  ${f.look} · ${gestureNames[f.gesture]} ${f.t.toFixed(2)} s · ${checks[f.check].name} · ${checks[f.check].unit} ${f.amount.toFixed(1)} mm (${f.pair.join(' × ')})`);
  if (!faults.length) console.log('  ok    no sleeve through a collar, no hand in the head or the body');
  console.log('\n' + path.relative(root, path.join(out, 'index.html')));
  process.exitCode = faults.length ? 1 : 0;
}
