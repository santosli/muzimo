// A character pack is plain data, plus an optional function for the pieces
// only this character has. This file fills in what a pack leaves out, checks
// it, and lists the looks (outfits) the studio can switch between.
import { faceDefaults } from './face.mjs';
import { outfitDefaults } from './outfit.mjs';
import { weaves } from './loom.mjs';

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function merge(base, over) {
  if (!plain(base) || !plain(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = merge(base[k], v);
  return out;
}

// { id: { name, label, tint, pack } }. A pack without `looks` has one.
export function looksOf(pack) {
  const list = pack.looks && Object.keys(pack.looks).length ? pack.looks : { original: { name: '原装' } };
  return Object.fromEntries(Object.entries(list).map(([id, look]) => {
    const { name = id, label = name, tint, parts, ...change } = look;
    const whole = merge({ ...pack, looks: undefined }, change);
    // Another haircut replaces the first one. Only its colours carry over.
    if (change.hair?.locks) {
      const { color, tip, middle, shadow, fade, gloss, streak, shade, soft, crease, finish, strands, loose, silk } = pack.hair ?? {};
      whole.hair = Object.fromEntries(Object.entries({ color, tip, middle, shadow, fade, gloss, streak, shade, soft, crease, finish: finish === 'v15' ? 'combed' : finish, strands, loose, silk, ...change.hair }).filter(([, v]) => v !== undefined));
    }
    whole.parts = (kit) => [pack.parts?.(kit), parts?.(kit)].flat();
    return [id, { name, label, tint: tint ?? whole.outfit?.top?.color ?? '#6b6f86', pack: whole }];
  }));
}

// What this character can do beyond talking, see motion/contacts.mjs.
export function abilities(pack) {
  const collar = pack.outfit?.top?.collar ?? outfitDefaults.top.collar, bottom = pack.outfit?.bottom?.type ?? outfitDefaults.bottom.type;
  return [...(pack.has ?? []), ...(pack.glasses ? ['glasses'] : []), ...(collar !== 'none' ? ['collar'] : []), ...(bottom !== 'skirt' ? ['pocket'] : [])];
}

const known = {
  '': ['id', 'name', 'head', 'skin', 'eyes', 'brows', 'mouth', 'ears', 'nose', 'hair', 'glasses', 'outfit', 'looks', 'has', 'parts', 'credit'],
  head: ['width', 'cheeks', 'chin', 'jaw', 'short', 'flat', 'nose', 'noseSize', 'noseY', 'neck'],
  ...Object.fromEntries(['skin', 'eyes', 'brows', 'mouth', 'ears', 'nose'].map((k) => [k, Object.keys(faceDefaults[k] ?? {})])),
  hair: ['color', 'tip', 'middle', 'shadow', 'fade', 'volume', 'top', 'cap', 'seed', 'hairline', 'gloss', 'streak', 'shade', 'soft', 'crease', 'finish', 'strands', 'loose', 'silk', 'locks', 'bun'],
  outfit: Object.keys(outfitDefaults),
  ...Object.fromEntries(Object.entries(outfitDefaults).map(([k, v]) => ['outfit.' + k, [...Object.keys(v), ...({ top: ['zip'], bottom: ['frill'] }[k] ?? [])]])),
};
const choices = {
  'hair.finish': ['vinyl', 'combed', 'v15'],
  'skin.finish': ['smooth', 'fine'],
  'brows.finish': ['solid', 'combed'],
  'eyes.iris.finish': ['silk', 'glass'],
  'eyes.lash.style': ['drawn', 'swept'],
  'ears.style': ['human', 'none'],
  ...Object.fromEntries(['top.weave', 'top.trimWeave', 'sleeve.weave', 'bottom.weave', 'legs.weave', 'shoes.weave'].map((k) => ['outfit.' + k, Object.keys(weaves)])),
  'outfit.top.collar': ['round', 'high', 'hood', 'peter', 'shirt', 'none'],
  'outfit.sleeve.type': ['long', 'short', 'puff', 'none'],
  'outfit.bottom.type': ['trousers', 'shorts', 'skirt'],
  'outfit.legs.type': ['bare', 'socks', 'stockings'],
  'outfit.shoes.type': ['sneaker', 'boot', 'maryjane', 'clog'],
  'outfit.legs.form': ['straight', 'shaped'],
};
// Outside these a number is almost always a slip of the pen or of the ruler.
const ranges = {
  head: { width: [0.85, 1.15], cheeks: [0, 1.2], chin: [0, 1.2], jaw: [0, 1.3], short: [0, 12], flat: [0, 1.5], nose: [0, 1.6], noseSize: [0.4, 1.4], noseY: [-10, 10], neck: [0.7, 1.15] },
  skin: { blushAmount: [0, 2], blushSize: [0.4, 2.5], blushX: [-30, 20], blushY: [-30, 40], bright: [0, 0.4], depth: [0, 1] },
  eyes: { x: [44, 76], y: [84, 126], width: [18, 46], up: [6, 46], down: [6, 42], tilt: [-12, 12], round: [0, 1], crease: [0, 10] },
  'eyes.iris': { rx: [6, 40], ry: [6, 46], dx: [-10, 10], glow: [0, 1.5], spark: [0, 1] },
  'eyes.lash': { weight: [0, 3], wing: [0, 3], lower: [0, 2], spikes: [0, 5], point: [0.6, 1.8] },
  brows: { y: [-20, 30], weight: [0.2, 3], length: [0.4, 1.6], tilt: [-5, 5], airy: [0, 1] },
  mouth: { y: [30, 56], width: [0.55, 1.6], line: [0.4, 2] },
  ears: { size: [0.6, 1.6] },
  nose: { tint: [0, 2], shine: [0, 1], ball: [0, 30] },
  glasses: { r: [26, 60], wire: [0.8, 7], metal: [0, 1], square: [0, 1], tall: [0.5, 1.4], bridge: [-16, 12] },
  hair: { volume: [0.85, 1.4], top: [312, 370], cap: [0, 40], gloss: [0, 2], streak: [0, 2], shade: [0, 1.2], soft: [0, 1], crease: [0, 2.3], strands: [0, 2], loose: [0, 1.5] },
  'outfit.top': { length: [-60, 110], puffy: [0, 3], buttons: [0, 10], buttonSize: [2, 16], stripeWidth: [6, 60], collarSize: [0.5, 2.6] },
  'outfit.sleeve': { wide: [-4, 16] },
  'outfit.bottom': { length: [-20, 270], flare: [0, 140], pleats: [0, 40], frill: [0, 40] },
  'outfit.legs': { top: [70, 290], knee: [0, 45] },
};
const colourKeys = new Set(['color', 'trim', 'tip', 'middle', 'shadow', 'inner', 'blush', 'top', 'bottom', 'pupil', 'rim', 'white', 'lip', 'inside', 'tongue', 'tint', 'cuff', 'stripe', 'piping', 'buttonColor', 'sole', 'accent']);
const lockKeys = ['az', 'y', 'out', 'dx', 'dz', 'width', 'depth', 'shape', 'mirror', 'wave', 'ridges', 'tips', 'fade', 'tone', 'under', 'fine', 'sway', 'hang', 'roll', 'fan', 'at', 'face', 'round', 'color', 'loose', 'sink'];
const fanKeys = ['count', 'from', 'to', 'jitter', 'weave', 'drop', 'spread', 'phase'];
const number = (v) => typeof v === 'number' && Number.isFinite(v);
function lockProblems(name, o) {
  const at = `hair.locks.${name}`, out = [];
  if (!plain(o)) return [`${at} must be an object like { az: [...], y: [...], out: [...], width: 40 }.`];
  for (const k of Object.keys(o)) if (!lockKeys.includes(k)) out.push(`${at}.${k} is not a setting. Known: ${lockKeys.join(', ')}.`);
  if (o.at !== undefined) {
    if (!Array.isArray(o.at) || o.at.length < 2 || !o.at.every((p) => Array.isArray(p) && p.length === 3 && p.every(number))) return [...out, `${at}.at needs at least two points written [x, y, z], root first.`];
    if (o.fan) out.push(`${at} has both at and fan. A fan spreads locks by azimuth, so give it az, y and out.`);
    if (!number([o.width].flat()[0])) out.push(`${at}.width is missing.`);
    return out;
  }
  if (!Array.isArray(o.y) || o.y.length < 2) return [...out, `${at}.y needs at least two heights, root first.`];
  for (const k of ['az', 'out', 'dx', 'dz']) if (Array.isArray(o[k]) && o[k].length !== o.y.length) out.push(`${at}.${k} has ${o[k].length} numbers but y has ${o.y.length}. They have to be the same length.`);
  for (const k of ['az', 'y', 'out', 'dx', 'dz', 'width', 'depth', 'shape', 'wave']) if (o[k] !== undefined && ![o[k]].flat().every(number)) out.push(`${at}.${k} contains something that is not a number.`);
  if (!number([o.width].flat()[0])) out.push(`${at}.width is missing.`);
  if (o.fan) {
    for (const k of Object.keys(o.fan)) if (!fanKeys.includes(k)) out.push(`${at}.fan.${k} is not a setting. Known: ${fanKeys.join(', ')}.`);
    for (const k of ['count', 'from', 'to']) if (!number(o.fan[k])) out.push(`${at}.fan.${k} is missing.`);
  }
  return out;
}
// Returns sentences, not codes: whoever wrote the pack has to act on them.
export function problems(pack) {
  const out = [], at = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(pack?.id ?? '')) out.push('id must be lowercase letters, digits and dashes, and match the folder name.');
  if (!pack?.name) out.push('name is missing: it is the title on the page.');
  const inspect = (p, where) => {
    for (const [path, keys] of Object.entries(known)) {
      const node = path ? at(p, path) : p;
      if (node === undefined || node === null) continue;
      if (!plain(node)) { out.push(`${where}${path} must be an object.`); continue; }
      for (const k of Object.keys(node)) if (!keys.includes(k)) out.push(`${where}${path ? path + '.' : ''}${k} is not a setting. Known: ${keys.join(', ')}.`);
    }
    for (const [path, list] of Object.entries(choices)) { const v = at(p, path); if (v !== undefined && !list.includes(v)) out.push(`${where}${path} is "${v}". Use one of: ${list.join(', ')}.`); }
    for (const [path, list] of Object.entries(ranges)) for (const [k, [lo, hi]] of Object.entries(list)) {
      const v = at(p, path)?.[k];
      if (v !== undefined && v !== null && !(number(v) && v >= lo && v <= hi)) out.push(`${where}${path}.${k} is ${v}. It has to be a number from ${lo} to ${hi}.`);
    }
    if (p.hair?.finish === 'v15' && (p.hair.locks || p.hair.bun)) out.push(where + 'v15 is a fitted haircut. Remove locks and bun or use combed.');
    for (const [name, o] of Object.entries(p.hair?.locks ?? {})) if (o) for (const w of lockProblems(name, o)) out.push(where + w);
    const colours = (o, path) => { for (const [k, v] of Object.entries(o ?? {})) { if (plain(v)) colours(v, path + k + '.'); else if (typeof v === 'string' && (v.startsWith('#') || colourKeys.has(k)) && !/^#[0-9a-f]{6}$/i.test(v)) out.push(`${where}${path}${k} is "${v}". Write colours as #rrggbb.`); } };
    colours({ ...p, looks: undefined }, '');
  };
  inspect(pack ?? {}, '');
  for (const [id, look] of Object.entries(pack?.looks ?? {})) { const { name, label, tint, ...change } = look; inspect(change, `looks.${id}.`); if (!name) out.push(`looks.${id}.name is missing.`); }
  if (pack?.hair?.finish !== 'v15' && !pack?.hair?.locks) out.push('hair.locks is empty: the character would be bald.');
  return out;
}
