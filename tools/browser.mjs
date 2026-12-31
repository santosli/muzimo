// A headless browser that never goes online and never takes the screen.
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { localGroom } from './groom-source.mjs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

import { root, folder, exampleId } from './paths.mjs';
export { characterId } from './paths.mjs';
export { root, folder };
export function findBrowser() {
  const list = [process.env.MUZIMO_CHROME || process.env.CHIBI_CHROME];
  const caches = { darwin: 'Library/Caches/ms-playwright', linux: '.cache/ms-playwright', win32: 'AppData/Local/ms-playwright' }[process.platform];
  const cache = path.join(homedir(), caches ?? '');
  if (caches && existsSync(cache))
    for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium')).sort().reverse())
      for (const sub of readdirSync(path.join(cache, dir)))
        for (const name of ['chrome-headless-shell', 'chrome-headless-shell.exe', 'chrome', 'chrome.exe']) list.push(path.join(cache, dir, sub, name));
  list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
  try { list.push(chromium.executablePath()); } catch {}
  return list.find((f) => f && existsSync(f)) ?? null;
}
export async function launch() {
  const executablePath = findBrowser();
  if (!executablePath) throw Error('No Chrome found. Install Google Chrome, run "npx playwright-core install chromium", or set MUZIMO_CHROME to the executable.');
  return chromium.launch({
    headless: true, executablePath,
    args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
}
// `pack:character` is whichever character is being built.
export const packPlugin = (id) => ({
  name: 'character',
  async setup(b) {
    const pack = (await import(pathToFileURL(path.join(folder(id), 'character.mjs')).href)).default;
    const v15 = [pack, ...Object.values(pack.looks ?? {})].some(p => p.hair?.finish === 'v15');
    if (v15) localGroom(b);
    const light = path.join(root, 'characters/muzi/hair-light.bin');
    b.initialOptions.define = { ...b.initialOptions.define, MUZIMO_GROOM: JSON.stringify(v15 ? readFileSync(light).toString('base64') : '') };
    b.onResolve({ filter: /^pack:character$/ }, () => ({ path: path.join(folder(id), 'character.mjs') }));
  },
});
export async function bundle(code, id, options = {}) {
  const result = await build({ stdin: { contents: code, resolveDir: root }, bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, logLevel: 'silent', plugins: [packPlugin(id)], ...options });
  return result;
}
export async function page(browser, code, id = exampleId) {
  const { outputFiles } = await bundle(code, id);
  const p = await browser.newPage();
  await p.context().setOffline(true);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.addScriptTag({ content: outputFiles[0].text });
  return Object.assign(p, { errors });
}
export async function loadPack(id) {
  const file = path.join(folder(id), 'character.mjs');
  if (!existsSync(file)) throw Error(`There is no characters/${id}/character.mjs. Start one with: npm run new -- ${id}`);
  // Node reports a slip in the file without saying where it is, esbuild does.
  await build({ entryPoints: [file], bundle: true, write: false, logLevel: 'silent', format: 'esm' }).catch((e) => {
    throw Error((e.errors ?? []).map((x) => `${x.location ? `${path.relative(root, file)}:${x.location.line}:${x.location.column + 1}  ` : ''}${x.text}${x.location ? '\n    ' + x.location.lineText.trim() : ''}`).join('\n') || e.message);
  });
  const pack = (await import(pathToFileURL(file).href + '?' + Date.now())).default;
  if (!pack) throw Error(`characters/${id}/character.mjs has to "export default { … }".`);
  return pack;
}
