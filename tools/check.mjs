// Everything that can be checked without eyes, on the page people will open.
//   npm run check -- <id>
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import validator from 'gltf-validator';
import { launch, page, loadPack, root } from './browser.mjs';
import { problems, looksOf } from '../engine/figure/pack.mjs';

const id = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!id) throw Error('Usage: npm run check -- <character id>');
let failed = 0, doubts = 0;
// The sections run side by side, so each keeps its lines until it is done.
const report = () => {
  const lines = [], add = (mark, what, detail) => lines.push('  ' + mark.padEnd(6) + what + (detail ? '  ·  ' + detail : ''));
  const r = { lines, pass: (what, detail) => add('ok', what, detail), fail: (what, detail) => { failed++; add('FAIL', what, detail); }, doubt: (what) => { doubts++; add('look', what); } };
  r.test = (ok, what, detail) => (ok ? r.pass : r.fail)(what, detail);
  return r;
};

const pack = await loadPack(id), wrong = problems(pack), looks = Object.keys(looksOf(pack));
if (pack.id !== id) wrong.push(`id is "${pack.id}" but the folder is characters/${id}.`);
if (wrong.length) { for (const w of wrong) console.log('  FAIL  ' + w); process.exit(1); }
if (spawnSync(process.execPath, [path.join(root, 'tools/build.mjs'), id], { stdio: 'inherit' }).status) process.exit(1);
const file = path.join(root, 'dist', id, 'studio.html'), downloads = path.join(root, 'dist', id, 'check');
rmSync(downloads, { recursive: true, force: true });
mkdirSync(downloads, { recursive: true });

const browser = await launch();
async function character({ pass, fail, doubt }) {
  const p = await page(browser, `import { examine } from './engine/stage/examine.mjs'; import pack from 'pack:character'; globalThis.run = () => examine(pack);`, id);
  const list = await p.evaluate(() => globalThis.run());
  for (const r of list) {
    if (!r.wrong.length) pass(`${r.look}: mouth, eyes and ${r.gestures} gestures work`, `${r.parts} parts, ${Math.round(r.points / 1000)}k points, eyes ${Math.round(100 * r.eyes.seen)}% visible`);
    for (const w of r.wrong) fail(`${r.look}: ${w}`);
    for (const w of r.doubt) doubt(`${r.look}: ${w}`);
  }
  if (p.errors.length) fail('Errors while drawing: ' + p.errors.join(' | '));
  await p.close();
}
// One copy of the page, offline, with everything it says and asks for written down.
async function visit(name, job) {
  const r = report(), context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await context.newPage(), errors = [], calls = [];
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('request', (q) => { if (!/^(file|data|blob):/.test(q.url())) calls.push(q.url()); });
  await context.route(/^https?:/, (route) => route.abort());
  await p.goto(pathToFileURL(file).href);
  await p.waitForFunction(() => document.body.dataset.pictures === 'true');
  const pixels = () => p.evaluate(() => { const c = document.getElementById('scene'), s = Object.assign(document.createElement('canvas'), { width: 160, height: 100 }), g = s.getContext('2d'); g.drawImage(c, 0, 0, 160, 100); return [...g.getImageData(0, 0, 160, 100).data]; });
  const differs = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n; };
  const save = async (trigger, name, wait = 60000) => {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: wait }), trigger()]);
    const to = path.join(downloads, name + path.extname(d.suggestedFilename()));
    await d.saveAs(to);
    return { to, bytes: readFileSync(to) };
  };
  try { await job({ ...r, p, errors, pixels, differs, save }); } catch (e) { r.fail(name + ' stopped: ' + e.message.split('\n')[0]); }
  if (calls.length) r.fail('goes online', calls.slice(0, 3).join(' '));
  if (errors.length) r.fail('errors on the page', errors.slice(0, 3).join(' | '));
  await context.close();
  return r.lines;
}
async function opens({ p, test }) {
  const ready = await p.evaluate(() => Math.round(performance.getEntriesByName('studio:frame')[0].startTime));
  test(ready < 6000, 'opens offline and is ready to use', ready + ' ms');
  test(await p.evaluate(() => [...document.querySelectorAll('img[data-thumb]')].every((i) => i.dataset.done === '')), 'every button has a picture of this character');
}
async function layout({ p, test, errors, pixels, differs }) {
  // Layout at the sizes people use.
  const over = [];
  for (const [width, height] of [[1440, 900], [1180, 760], [820, 900], [390, 844]]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(120);
    over.push(...await p.evaluate((w) => {
      const bad = [], name = (e) => e.id || e.textContent.trim().slice(0, 12) || e.tagName;
      const look = (where) => {
        if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(`${w}px ${where}: the page is wider than the window`);
        for (const e of document.querySelectorAll('button, select, input:not([type=file]), h2, output')) {
          if (!e.checkVisibility() || e.closest('#markers, .clips, #cueList, #textRows, #editList')) continue;
          const r = e.getBoundingClientRect();
          if (r.right > innerWidth + 1 || r.left < -1) bad.push(`${w}px ${where}: ${name(e)} is cut off`);
          if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) bad.push(`${w}px ${where}: the words on ${name(e)} do not fit`);
        }
      };
      for (const tab of document.querySelectorAll('#tabs [data-panel]')) {
        if (tab.hidden) continue;
        tab.click();
        const parts = [...document.querySelectorAll('#' + tab.dataset.panel + ' .partbar button')];
        if (!parts.length) look(tab.textContent);
        for (const b of parts) { b.click(); look(tab.textContent + ' / ' + b.textContent); }
      }
      return bad;
    }, width));
  }
  test(!over.length, 'all panels fit at 1440, 1180, 820 and 390 px', over.slice(0, 6).join('; '));
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => document.querySelector('[data-panel=acting]').click());
  // Press everything once. Nothing may throw, whatever the order.
  const before = errors.length, pressedAll = await p.evaluate(async () => {
    const skip = '#record, #import, #export, #loadTake, #saveTake, #changePhoto, #loadCaptions, #about, #autoNow, #toggle, #audition, #restart, #focus, [data-close]';
    let n = 0;
    for (const tab of [...document.querySelectorAll('#tabs [data-panel]')].filter((b) => !b.hidden)) {
      const parts = () => [...document.querySelectorAll('#' + tab.dataset.panel + ' .partbar button')];
      tab.click();
      for (let i = 0; i < Math.max(1, parts().length); i++) {
        for (const b of [...document.querySelectorAll('#' + tab.dataset.panel + ' button, .viewer button')]) {
          parts()[i]?.click();
          if (!b.isConnected || b.disabled || !b.checkVisibility() || b.matches(skip) || b.closest('.partbar')) continue;
          b.click(); n++;
          if (n % 6 === 0) await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        }
      }
    }
    return n;
  });
  await p.waitForTimeout(300);
  test(errors.length === before && pressedAll > 80, 'every button can be pressed', pressedAll + ' presses');
  await p.reload();
  await p.waitForFunction(() => document.body.dataset.pictures === 'true');
  // The skeleton: show it, then take a hand and move it.
  await p.click('[data-panel=directorRig]');
  const plainView = await pixels();
  await p.click('#armature');
  await p.waitForTimeout(250);
  const boned = differs(plainView, await pixels());
  const frames = () => p.evaluate(() => document.querySelectorAll('#pinList > div').length);
  const spot = await p.evaluate(() => { const r = document.getElementById('scene').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  let moved = false;
  // The hand hangs beside the hip; look for its handle there.
  search: for (let fx = 0.41; fx < 0.47 && !moved; fx += 0.008) for (let fy = 0.6; fy < 0.76; fy += 0.02) {
    const [x, y] = [spot[0] + fx * spot[2], spot[1] + fy * spot[3]];
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 40, y - 60, { steps: 4 }); await p.mouse.up();
    if (await frames()) { moved = true; break search; }
  }
  test(boned > 300 && moved, 'the skeleton shows and a joint can be dragged');
}
async function performing({ p, test, pixels, differs, save }) {
  // Play, and watch the figure move.
  await p.click('#audition');
  await p.waitForTimeout(700);
  // Compare two clocks read together. Waiting "0.9 s" takes longer on a busy machine.
  const clocks = () => p.evaluate(() => [performance.now() / 1000, +document.getElementById('seek').value]);
  const [t0, at] = await clocks(), a = await pixels();
  await p.waitForTimeout(900);
  const [t1, later] = await clocks(), b = await pixels(), pace = (later - at) / (t1 - t0);
  test(pace > 0.75 && pace < 1.25 && differs(a, b) > 12, 'plays with sound and moves', `${(later - at).toFixed(2)} s of the take in ${(t1 - t0).toFixed(2)} s`);
  await p.keyboard.press('Space');
  // Add a gesture, change clothes, then see whether a project keeps both.
  const gesture = await p.evaluate(() => { document.querySelector('#acting .partbar [data-show-part=hands], #acting .partbar button').click(); const b = document.querySelector('#handActions [data-action]:nth-child(2)'); b.click(); return b.dataset.action; });
  await p.evaluate(() => { const s = document.getElementById('seek'); s.value = '3'; });
  await p.click('#addSign');
  await p.evaluate(() => document.getElementById('toggle').getAttribute('aria-label') === '暂停' && document.getElementById('toggle').click());
  test(await p.evaluate((g) => !!document.querySelector(`#score [data-clip="${g}"]`), gesture), 'a gesture can be put on the timeline');
  if (looks.length > 1) {
    const before = await pixels();
    await p.evaluate(() => { document.querySelector('[data-panel=looks]').click(); document.querySelectorAll('#lookGrid button')[1].click(); });
    await p.waitForTimeout(1500);
    test(differs(before, await pixels()) > 60, 'clothes can be changed', looks.length + ' outfits');
  }
  const project = await save(() => p.click('#saveTake'), 'project');
  test(project.to.endsWith('.muzimo') && project.bytes.subarray(0, 8).toString() === 'MUZIMO01', 'saves a Muzimo project');
  const cues = await p.evaluate(() => document.querySelectorAll('#cueList .cue').length);
  await p.reload();
  await p.waitForFunction(() => document.body.dataset.ready === 'true');
  await p.setInputFiles('#projectFile', project.to);
  await p.waitForFunction((n) => document.querySelectorAll('#cueList .cue').length === n, cues, { timeout: 15000 }).catch(() => {});
  const kept = await p.evaluate((g) => ({ cues: document.querySelectorAll('#cueList .cue').length, clip: !!document.querySelector(`#score [data-clip="${g}"]`), look: document.querySelector('#lookGrid [aria-pressed=true]') && [...document.querySelectorAll('#lookGrid button')].findIndex((x) => x.getAttribute('aria-pressed') === 'true') }), gesture);
  test(kept.cues === cues && kept.clip && (looks.length < 2 || kept.look === 1), 'a saved project opens the same', `${cues} clips, ${(project.bytes.length / 1e6).toFixed(1)} MB`);
}
async function exporting({ p, test, doubt, save }) {
  // Exports.
  await p.evaluate(() => document.querySelector('[data-panel=acting]').click());
  await p.click('#handActions [data-action]:nth-child(2)');
  const choose = async (format, set = {}) => {
    await p.evaluate(({ format, set }) => { document.getElementById('export').click(); document.querySelector(`[data-format=${format}]`).click(); for (const [k, v] of Object.entries(set)) { const e = document.getElementById(k); e.value = v; e.dispatchEvent(new Event('change')); } }, { format, set });
    await p.waitForFunction(() => !document.getElementById('saveBtn').disabled || /不支持/.test(document.getElementById('exportNote').textContent), null, { timeout: 15000 });
    return p.evaluate(() => !document.getElementById('saveBtn').disabled);
  };
  await choose('png');
  const png = await save(() => p.click('#saveBtn'), 'picture');
  test(png.bytes.length > 60e3 && png.bytes.subarray(1, 4).toString() === 'PNG', 'exports a picture', Math.round(png.bytes.length / 1024) + ' KB');
  if (await choose('movie', { sequence: 'gesture', outRatio: 'square' })) {
    const t = Date.now(), film = await save(() => p.click('#saveBtn'), 'film', 180000), isFilm = film.bytes.subarray(4, 8).toString() === 'ftyp' || film.bytes.readUInt32BE(0) === 0x1a45dfa3;
    test(isFilm && film.bytes.length > 40e3, 'exports a film', `${path.extname(film.to).slice(1)}, ${Math.round(film.bytes.length / 1024)} KB in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  } else { doubt('This browser cannot encode video, so film export was not tested.'); await p.keyboard.press('Escape'); }
  await choose('glb');
  const glb = await save(() => p.click('#saveBtn'), 'model', 120000);
  const report = await validator.validateBytes(new Uint8Array(glb.bytes), { maxIssues: 400 });
  // The report leaves the summary out when it stops at the limit.
  const info = report.info ?? { animationCount: 0 }, issues = report.issues;
  test(issues.numErrors === 0 && info.animationCount > 10, 'exports a valid model', `${(glb.bytes.length / 1e6).toFixed(1)} MB, ${info.animationCount} animations, ${issues.numErrors} errors, ${issues.numWarnings} warnings`);
  if (issues.numErrors) console.log(issues.messages.filter((m) => m.severity === 0).slice(0, 5).map((m) => '        ' + m.message + ' ' + m.pointer).join('\n'));
  await choose('wav');
  const sound = await save(() => p.click('#saveBtn'), 'sound');
  test(sound.bytes.subarray(0, 4).toString() === 'RIFF', 'exports the sound');
  // Bring your own sound: the page has to listen and plan again.
  await p.setInputFiles('#audioFile', sound.to);
  await p.waitForFunction(() => document.getElementById('filename').textContent.startsWith('sound'), null, { timeout: 60000 }).catch(() => {});
  test(await p.evaluate(() => document.getElementById('filename').textContent.startsWith('sound') && document.querySelectorAll('#textRows .words').length > 1), 'plans a performance for imported sound');
}
const print = (title, lines) => console.log(`\n${title}\n${lines.join('\n')}`);
try {
  // The loading time is only fair while nothing else is running.
  print('Page', await visit('Opening', opens));
  const figure = report(), jobs = [
    ['Character', character(figure).then(() => figure.lines)],
    ['Performing', visit('Performing', performing)],
    ['Controls', visit('Controls', layout)],
    ['Files', visit('Files', exporting)],
  ];
  for (const [title, lines] of jobs) print(title, await lines);
} finally { await browser.close(); }
rmSync(downloads, { recursive: true, force: true });
console.log(`\n${failed ? failed + ' failed' : 'All passed'}${doubts ? `, ${doubts} to look at` : ''}. Now look at the sheets: npm run sheet -- ${id}${looks.length > 1 ? `, and again with --look ${looks.slice(1).join(' / ')}` : ''}`);
process.exitCode = failed ? 1 : 0;
