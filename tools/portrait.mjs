// The look this character is modelled towards: the user's picture redrawn as a
// 3D chibi on our own body, by an image generator.
//   npm run portrait -- <id>                 the front view. Show it to the user first.
//   npm run portrait -- <id> --note "…"      again, changing only what the note says
//   npm run portrait -- <id> --turn          four views of the body and of the head, once the front is approved
//   npm run portrait -- <id> --ruler         the approved look under a grid in model units, to read measurements off
//   npm run portrait -- <id> --brief         only write the grey body and the prompt, for any other image tool
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, page, folder, root } from './browser.mjs';
import { findPainter, paint } from './painter.mjs';

const args = process.argv.slice(2), id = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--note');
const known = ['--note', '--turn', '--ruler', '--brief'], odd = args.filter((a, i) => a !== id && !known.includes(a) && args[i - 1] !== '--note');
if (!id || odd.length) throw Error(`${odd.length ? 'Not understood: ' + odd.join(' ') + '\n' : ''}Usage: npm run portrait -- <character id> [--note "what to change"] [--turn] [--ruler] [--brief]`);
const dir = folder(id), rel = (f) => path.relative(root, f), note = args.includes('--note') ? args[args.indexOf('--note') + 1] : null;
if (!existsSync(dir)) throw Error(`There is no characters/${id}. Start with: npm run new -- ${id} --image picture.png`);
const find = (name) => { const f = readdirSync(dir).find((n) => new RegExp(`^${name}\\.(png|jpe?g|webp)$`, 'i').test(n)); return f && path.join(dir, f); };
const reference = find('reference'), front = find('portrait');
if (!reference) throw Error(`Put the user's picture into characters/${id} as reference.png first.`);
if (args.includes('--turn') && !front) throw Error('Make the front view first, and let the user approve it: npm run portrait -- ' + id);
if (args.includes('--note') && !note) throw Error('--note needs a sentence: what should change?');
if (note && !front) throw Error('There is no portrait to change yet.');

// The grid is laid by the camera that photographed the grey body, so its
// numbers are the pack's own. Every picture is labelled with the axis it shows.
if (args.includes('--ruler')) {
  if (!front) throw Error('There is no approved look to measure yet: npm run portrait -- ' + id);
  const heads = find('portrait-head'), sheets = path.join(dir, 'sheets');
  mkdirSync(sheets, { recursive: true });
  const browser = await launch();
  try {
    const p = await page(browser, `import { places, size } from './engine/stage/template.mjs'; globalThis.measure = async () => ({ at: await places(), size });`, 'sprout');
    const { at, size } = await p.evaluate(() => globalThis.measure()), [W, H] = size.head, [fx, chin, floor, unit] = at.front[0];
    // name, file, width it was made for, part to show, zoom, zero, pixels a unit, axis across, its sign, what height counts from
    const cuts = [
      ['head', front, size.front[0], [fx - 326, chin - 552, 652, 610], 2.4, [fx, chin], unit, 'x', 1, 'the chin'],
      ['body', front, size.front[0], [fx - 290, chin - 12, 580, 850], 2, [fx, floor], unit, 'x', 1, 'the floor'],
      ...(heads ? [['side', 2, 'z', -1], ['back', 3, 'x', -1]].map(([name, i, axis, sign]) => [name, heads, W, [(i % 2) * W / 2, H / 2, W / 2, H / 2 - 140], 2.5, at.head[i].slice(0, 2), at.head[i][3], axis, sign, 'the chin']) : []),
    ];
    for (const [name, file, wide, box, zoom, zero, unit, axis, sign, from] of cuts) {
      const src = `data:image/${path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg')};base64,` + readFileSync(file).toString('base64');
      const url = await p.evaluate(async ({ src, wide, box: [x, y, w, h], zoom, zero, unit, axis, sign }) => {
        const im = new Image(); im.src = src; await im.decode();
        const f = im.naturalWidth / wide, c = Object.assign(document.createElement('canvas'), { width: w * zoom, height: h * zoom }), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high'; g.drawImage(im, x * f, y * f, w * f, h * f, 0, 0, c.width, c.height); g.font = '600 15px sans-serif';
        const rule = (u, at, end, draw) => { if (at <= 0 || at >= end) return; g.lineWidth = u % 100 ? 0.6 : 1.6; g.strokeStyle = u % 100 ? '#30303055' : '#d0202099'; g.beginPath(); draw(); g.stroke(); };
        for (let u = -600; u <= 1000; u += 20) {
          const X = (zero[0] + sign * u * unit - x) * zoom, Y = (zero[1] - u * unit - y) * zoom; g.fillStyle = '#c00000';
          rule(u, X, c.width, () => { g.moveTo(X, 0); g.lineTo(X, c.height); if (u % 40 === 0) g.fillText(u ? u : axis + ' 0', X + 2, 14); });
          rule(u, Y, c.height, () => { g.moveTo(0, Y); g.lineTo(c.width, Y); if (u % 40 === 0) g.fillText(u, 2, Y - 2); });
        }
        return c.toDataURL('image/jpeg', 0.92);
      }, { src, wide, box, zoom, zero, unit, axis, sign });
      const out = path.join(sheets, `ruler-${name}.jpg`);
      writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
      console.log(`  ${rel(out)}  ·  across ${axis === 'z' ? 'z, forward is positive' : "x, the character's left is positive"}; up y, from ${from}`);
    }
  } finally { await browser.close(); }
  if (heads) console.log('\nThe generator draws side and back more freely: see where the chin and the crown fall there, and convert to the front view.');
  process.exit(0);
}

const style = `Style: a finely made stylised 3D character, like a hero figure from an animated film, in soft studio light. Clear simple shapes, rich surfaces.
Hair: big readable locks first, and every lock is combed from fine strands that follow its curve, with soft light running across them and a few loose hairs along the outline.
Skin: matte with a very fine grain, and a touch of warm red where light turns into shadow. Eyebrows are made of short hairs.
Cloth: the weave, the ribs of a knit and the stitching are visible and have real relief.
No outlines, no painted shading.`;
const once = `Call the image generation tool exactly once and make one picture. Do not run commands and do not touch any files. When the picture is done, answer with the single word: done.`;
const takes = `1. The face: eye shape, eye size, iris colours, eyelashes, eyebrows, glasses if any. Redraw it the way this character would look as a chibi, with the mouth closed in the gentle version of the character's own expression, looking straight ahead.
2. The hair: silhouette, parting, fringe, length, curls, colour changes, animal ears and hair ornaments if any.
3. The clothes, shoes and accessories with their real colours and trims, simplified to what reads at toy size.`;
const prompts = {
  front: `${once}

Image 1 is a character. Image 2 is a grey toy body.
Turn image 2 into the character of image 1: a finished 3D chibi figure of that character, standing exactly where the grey body stands.

Keep from image 2, unchanged: the framing, the straight-on front camera, the size and place of the head, the length of the neck, the body proportions, the relaxed standing pose with empty hands hanging down, the feet on the same spot, the plain pale blue background. The grey body's own face does not matter.

Take from image 1 everything that makes this character recognisable, in this order:
${takes}
Whatever the character holds in image 1 is put away: in a pocket, on the belt, or left out. What image 1 does not show, invent quietly to match.

${style}
One figure only. No text, no labels, no frame, no second view.`,
  views: (what, cells) => `${once}

Image 1 is the approved 3D chibi figure of a character, seen from the front. Image 2 shows a grey toy ${what} in four views on a 2 by 2 grid. Image 3 is the original drawing; use it only to look up details.
Redraw image 2 as the character of image 1, four views of the very same figure:
${cells}

Keep from image 2, unchanged: the 2 by 2 grid, and in every cell the camera, the size and place of the head and body, the pose and the plain pale blue background. No lines between the cells.
Take everything else from image 1: the same face, hair shape, colours, clothes and ornaments in all four cells. Things worn on one side stay on that side of the character: what is on the right half of the picture in the front view is on the left half in the back view. In the three-quarter view the figure looks towards the left edge, so the side that is on the right half of the front view faces us; the profile shows that same side. Invent the back to match the front.

${style}
No text, no labels, no frame.`,
};
const jobs = args.includes('--turn')
  ? [
    ['body', 'portrait-body', [front, null, reference], prompts.views('body', 'top left the front, top right three-quarter, bottom left the profile, bottom right the back.')],
    ['head', 'portrait-head', [front, null, reference], prompts.views('head', 'close-ups of the head: top left the front, top right three-quarter, bottom left the profile, bottom right the back of the hair.')],
  ]
  : [['front', 'portrait', [reference, null], prompts.front]];

// The brief is always written, so another tool, or the user in a chat window,
// can do the same job.
const briefs = path.join(dir, 'brief');
mkdirSync(briefs, { recursive: true });
const browser = await launch();
try {
  const p = await page(browser, `import { template } from './engine/stage/template.mjs'; globalThis.make = template;`, 'sprout');
  for (const job of jobs) {
    const [kind, , images] = job, file = path.join(briefs, kind + '-body.png');
    writeFileSync(file, Buffer.from((await p.evaluate((k) => globalThis.make(k), kind)).split(',')[1], 'base64'));
    images[images.indexOf(null)] = file;
    if (note) { images.push(front); job[3] += `\n\nThe last image is the previous version. Keep everything about it and change only this: ${note}`; }
    writeFileSync(path.join(briefs, kind + '.txt'), job[3] + '\n');
  }
} finally { await browser.close(); }

const byHand = jobs.map(([kind, name, images]) => `  prompt ${rel(path.join(briefs, kind + '.txt'))}\n  images, in this order: ${images.map(rel).join(', ')}\n  save the result as ${rel(path.join(dir, name + '.png'))}`).join('\n\n');
const painter = args.includes('--brief') ? { ready: false, why: 'Ready for any image tool that accepts pictures as input.', asked: true } : findPainter();
if (!painter.ready) {
  console.log(`${painter.why}\n\n${byHand}\n`);
  if (painter.inside) console.log('Use your own image tool with these files, once for each prompt.');
  else if (!painter.asked) console.log(`No image generator was found. Before going on, ask the user for one: a command line tool, an MCP server, or a website where they paste the prompt and the images themselves.
Tell them what it is for: without this picture the model is built straight from the drawing, and it will look much less like the character.
Only when they say they have none, go on without it and say so again when you hand over the result.`);
  process.exitCode = painter.asked || painter.inside ? 0 : 3;
} else {
  console.log(`Asking ${painter.name} for ${jobs.length === 1 ? 'one picture' : jobs.length + ' pictures'}. The character's picture is sent to that service and counts towards the user's allowance.`);
  const results = await Promise.allSettled(jobs.map(async ([, name, images, prompt]) => {
    const out = path.join(dir, name + '.png'), fresh = path.join(briefs, name + '-new.png');
    await paint({ prompt, images, out: fresh });
    // Earlier versions are kept, the user may prefer one.
    const old = find(name);
    if (old) { let n = 1; while (existsSync(path.join(briefs, `${name}-${n}${path.extname(old)}`))) n++; renameSync(old, path.join(briefs, `${name}-${n}${path.extname(old)}`)); }
    renameSync(fresh, out);
    console.log('  ' + rel(out));
  }));
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) {
    console.log(`\n${failed.map((r) => r.reason.message).join('\n')}\nNothing was tried again. Run the command once more, or use another tool:\n\n${byHand}\n\nWithout this picture the model will look much less like the character. Tell the user before going on without it.`);
    process.exitCode = 3;
  } else console.log(args.includes('--turn') ? `\nOpen both and check that ornaments sit on the same side in every view. Next: npm run sheet -- ${id} --view shape` : `\nOpen it, then show it to the user and wait for a yes. Changes: --note "…". After the yes: npm run portrait -- ${id} --turn`);
}
