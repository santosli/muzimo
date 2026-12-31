// Can this machine draw? Run it once before anything else: npm run doctor
import { existsSync } from 'node:fs';
import path from 'node:path';
import { root } from './paths.mjs';
import { findPainter } from './painter.mjs';

const line = (ok, text) => { console.log((ok ? '  ok    ' : '  FAIL  ') + text); if (!ok) process.exitCode = 1; return ok; };
line(Number(process.versions.node.split('.')[0]) >= 20, `Node ${process.versions.node} (20 or newer)`);
if (line(existsSync(path.join(root, 'node_modules/three')) && existsSync(path.join(root, 'node_modules/playwright-core')), 'packages installed (npm install)')) {
  const { findBrowser, launch } = await import('./browser.mjs'), found = findBrowser();
  if (line(!!found, found ? 'browser: ' + path.basename(found) : 'no Chrome found. Install Google Chrome, or run: npx playwright-core install chromium')) {
    const browser = await launch();
    try {
      const page = await browser.newPage(), gl = await page.evaluate(() => {
        const g = document.createElement('canvas').getContext('webgl2');
        if (!g) return null;
        const info = g.getExtension('WEBGL_debug_renderer_info');
        return { name: info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown', size: g.getParameter(g.MAX_TEXTURE_SIZE), film: 'VideoEncoder' in window };
      });
      if (line(!!gl, 'WebGL 2' + (gl ? ' · ' + gl.name : ' is not available in this browser')) && /swiftshader|llvmpipe|software/i.test(gl.name)) console.log('        Drawn without a graphics card. It works, but every sheet takes longer.');
    } finally { await browser.close(); }
  }
}
const painter = findPainter();
console.log(painter.ready ? `  ok    image generator: ${painter.name}` : `  note  no image generator. ${painter.why}\n        Ask the user for one before starting a character. It works without, but the result will look much less like the picture.`);
console.log(process.exitCode ? '\nFix the lines marked FAIL first.' : '\nReady. Start a character: npm run new -- <id> --name 名字 --image picture.png');
