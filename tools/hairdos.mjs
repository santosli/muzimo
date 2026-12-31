// Draw every ready haircut and every weave: references/hairdos.jpg, weaves.jpg
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, page, root } from './browser.mjs';

const browser = await launch();
try {
  const p = await page(browser, `import { gallery, swatches } from './engine/stage/gallery.mjs'; globalThis.make = { hairdos: () => gallery(), weaves: swatches };`, 'sprout');
  for (const name of ['hairdos', 'weaves']) {
    writeFileSync(path.join(root, `references/${name}.jpg`), Buffer.from((await p.evaluate((n) => globalThis.make[n](), name)).split(',')[1], 'base64'));
    console.log(`references/${name}.jpg`);
  }
  if (p.errors.length) throw Error(p.errors.join('\n'));
} finally { await browser.close(); }
