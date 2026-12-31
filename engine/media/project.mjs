import { gestures, expressions, gestureLength } from '../motion/motion.mjs';
import { byTime, lanes, lane, overlaps } from '../motion/layers.mjs';
import { readPresence } from '../motion/presence.mjs';
import { poseKeys } from '../motion/pose-keys.mjs';
import { wardrobeFrom } from './wardrobe.mjs';
import { defaults } from './session.mjs';
import { solids, newView } from '../stage/stage.mjs';
import { clamp } from '../motion/shape.mjs';
import { angles, cameras } from '../motion/shots.mjs';
import { markLines, styles } from '../motion/direction.mjs';

// An editable local take is a small JSON header followed by the original
// audio bytes and, if supplied, the original background bytes. No file
// paths, remote resources or executable code are part of a project.
// Eight ASCII bytes, then a little-endian JSON length. Keep v1 media
// offsets stable so importing an earlier take never requires re-encoding.
const magic = 'MUZIMO01';
const readable = new Set([magic, 'CHIBI3D1']);
export const projectExtension = '.muzimo';
export const isProjectName = (name) => /\.(?:muzimo|chibi)$/i.test(name);
export function pack(session) {
  const { view, settings, stance, cues, background, filename, raw, photo, ratio } = session;
  const extra = background === 'custom' ? photo : null;
  const head = new TextEncoder().encode(
    JSON.stringify({
      version: 1,
      acting: session.acting || undefined,
      muted: session.muted,
      wardrobe: session.wardrobe,
      direction: session.direction || undefined,
      view,
      settings,
      stance,
      cues,
      background,
      filename,
      audioLength: raw.byteLength,
      imageType: extra?.type || null,
      ratio,
    })
  );
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, head.length, true);
  return new Blob([magic, length, head, raw, ...(extra ? [extra] : [])], { type: 'application/octet-stream' });
}
const num = (v, range, fallback) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, range[0], range[1]) : fallback;
const one = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
export async function unpack(file) {
  const fail = () => {
    throw new Error('无法读取这个项目，请选择 .muzimo 或旧版 .chibi 文件。');
  };
  const head = await file.slice(0, 12).arrayBuffer();
  if (head.byteLength !== 12 || !readable.has(new TextDecoder().decode(head.slice(0, 8)))) fail();
  const skip = new DataView(head).getUint32(8, true) + 12;
  if (skip >= file.size || skip > 4 * 1024 * 1024) fail();
  let cfg;
  try { cfg = JSON.parse(await file.slice(12, skip).text()); } catch { fail(); }
  if (
    cfg?.version !== 1 ||
    !Number.isInteger(cfg.audioLength) ||
    cfg.audioLength <= 0 ||
    skip + cfg.audioLength > file.size
  )
    fail();
  const raw = await file.slice(skip, skip + cfg.audioLength).arrayBuffer();
  const view = newView(),
    settings = defaults(),
    v = cfg.view || {},
    s = cfg.settings || {};
  Object.assign(view, {
    shot: one(v.shot, ['full', 'half', 'head'], 'full'),
    light: one(v.light, ['auto', 'day', 'cool', 'warm', 'sun'], 'auto'),
    yaw: num(v.yaw, [-36000, 36000], 0),
    pitch: num(v.pitch, [-87, 87], 0),
    zoom: num(v.zoom, [0.55, 3.4], 1),
    faceFill: num(v.faceFill, [0, 1], view.faceFill),
    dx: num(v.dx, [-880, 880], 0),
    offset: num(v.offset, [-920, 920], 0),
    travel: v.travel === true,
    directed: v.directed === true,
    clay: v.clay === true,
    perspective: v.perspective === true,
    glasses: v.glasses !== false,
    ...(Array.isArray(v.pins) ? { pins: poseKeys(v.pins) } : {}),
    ...(Array.isArray(v.book)
      ? {
          book: v.book
            .slice(0, 12)
            .map((entry) => poseKeys(Array.isArray(entry) ? entry.slice(0, 12) : []))
            .filter((a) => a.length),
        }
      : {}),
    ...(Number.isFinite(v.drive) ? { drive: clamp(v.drive, 0, 1.4) } : {}),
    ...(typeof v.lockDesk === 'boolean' ? { lockDesk: v.lockDesk } : {}),
  });
  Object.assign(settings, {
    mood: one(
      s.mood,
      Object.values(expressions).map((o) => String(o.value)),
      'auto'
    ),
    sensitivity: num(s.sensitivity, [0.35, 1.8], 1),
    amount: num(s.amount, [0, 1.18], 0.8),
    face: num(s.face, [0, 1.4], 1),
    lipOffsetMs: num(s.lipOffsetMs, [-300, 300], 0),
  });
  const recent = lanes.map(() => null);
  const cues = Array.isArray(cfg.cues)
    ? cfg.cues
        .filter(
          (o) =>
            o &&
            typeof o.name === 'string' &&
            Object.hasOwn(gestures, o.name) &&
            Number.isFinite(o.time) &&
            o.time >= 0
        )
        .map(({ name, time, auto, strength }) => ({
          time,
          name,
          ...(auto === true ? { auto: true } : {}),
          ...(Number.isFinite(strength) ? { strength: num(strength, [0, 1], 1) } : {}),
        }))
        .sort(byTime)
        .filter((cue) => {
          // Sorted, so only the previous cue on the same lane can collide.
          const key = lane(cue.name);
          if (recent[key] && overlaps(recent[key], cue, gestureLength)) return false;
          recent[key] = cue;
          return true;
        })
    : [];
  const photo =
    cfg.background === 'custom' && ['image/jpeg', 'image/webp', 'image/png'].includes(cfg.imageType)
      ? file.slice(skip + cfg.audioLength, undefined, cfg.imageType)
      : null;
  const background = photo
    ? 'custom'
    : Object.hasOwn(solids, cfg.background)
      ? cfg.background
      : 'linen';
  const direction = readDirection(cfg.direction);
  return {
    view,
    direction,
    // An unplanned take has no known duration until its audio is decoded.
    acting: readPresence(cfg.acting, direction?.shots.at(-1).until ?? Infinity),
    wardrobe: wardrobeFrom(cfg.wardrobe),
    muted: lanes.map((_, i) => Array.isArray(cfg.muted) && cfg.muted[i] === true),
    stance: one(cfg.stance, ['auto', 'stand', 'talk'], 'auto'),
    filename: String(cfg.filename || '本地音频').slice(0, 168),
    background,
    raw,
    photo,
    settings,
    cues,
    ratio: one(cfg.ratio, ['wide', 'tall', 'square', 'auto'], 'auto'),
  };
}

// Keep only numbers, short transcript strings and known cameras.
function readDirection(d) {
  if (
    !d ||
    !['speech', 'tone', 'quiet'].includes(d.source) ||
    !Array.isArray(d.lines) ||
    !Array.isArray(d.shots)
  )
    return null;
  const shots = [],
    lines = [];
  for (const s of d.shots) {
    if (
      !s ||
      typeof s.kind !== 'string' ||
      !Object.hasOwn(angles, s.kind) ||
      !Number.isFinite(s.time) ||
      !Number.isFinite(s.until) ||
      s.until <= s.time ||
      s.time !== (shots.at(-1)?.until ?? 0)
    )
      return null;
    shots.push({ kind: s.kind, time: s.time, until: s.until });
  }
  if (!shots.length) return null;
  for (const s of d.lines) {
    if (
      !s ||
      typeof s.text !== 'string' ||
      !Number.isFinite(s.from) ||
      !Number.isFinite(s.until) ||
      s.until <= s.from ||
      s.from < (lines.at(-1)?.from ?? 0) ||
      s.until > shots.at(-1).until + 0.03
    )
      return null;
    const text = s.text.slice(0, 180),
      from = s.from,
      until = s.until;
    const line = {
      text,
      from,
      until,
      at: num(s.at, [from, until], from),
      words: Array.isArray(s.words)
        ? s.words.slice(0, text.length).map((t) => num(t, [from, until], from))
        : [],
    };
    for (const [key, low, high] of [
      ['score', 0, 1],
      ['emphasis', 0, 1],
      ['pitch', -18, 18],
      ['range', 0, 36],
      ['rise', -12, 12],
      ['pace', 0, 2],
      ['prominence', -150, 150],
      ['level', -150, 150],
      ['pauseIn', 0, 1e6],
      ['pauseOut', 0, 1e6],
    ])
      line[key] = num(s[key], [low, high], 0);
    lines.push(line);
  }
  return {
    style: one(d.style, Object.keys(styles), 'natural'),
    source: d.source,
    expressions: d.expressions !== false,
    camera: one(d.camera, Object.keys(cameras), 'story'),
    shots,
    lines: markLines(lines),
  };
}
