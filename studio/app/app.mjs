// The studio page: one figure, one take, and the tools around them.
import pack from 'pack:character';
import { icon, hydrate, setIcon } from './icons.mjs';
import { pose, expressions, gestures, gestureLength, fullBody, livePose } from '../../engine/motion/motion.mjs';
import { newView, prepareStage, solids } from '../../engine/stage/stage.mjs';
import { fitCanvas, orbitControls, angle } from '../../engine/stage/orbit.mjs';
import { looksOf, abilities } from '../../engine/figure/pack.mjs';
import { defaults, prettyTime, prepareAudio, decode, Player, addCue, samplePerformance } from '../../engine/media/session.mjs';
import { saveSheet, download } from './saving.mjs';
import { beginRecording } from '../../engine/media/record.mjs';
import { wav } from '../../engine/media/wav.mjs';
import { pack as packProject, unpack, projectExtension, isProjectName } from '../../engine/media/project.mjs';
import { sampleWave } from '../../engine/media/sample.mjs';
import { listen, readCaptions } from '../../engine/media/listening.mjs';
import { clamp } from '../../engine/motion/shape.mjs';
import { lanes, lane } from '../../engine/motion/layers.mjs';
import { editor } from './timeline.mjs';
import { performReading } from '../../engine/motion/direction.mjs';
import { directorPanel } from './panel.mjs';
import { stockWardrobe, fixedCostume, outfitAt, wardrobeFrom, outfitIds, revealSeconds, wardrobeFrame } from '../../engine/media/wardrobe.mjs';
import { posePanel } from './pose-panel.mjs';
import { activeInteraction, interactions, offered } from '../../engine/motion/contacts.mjs';
import { signs } from '../../engine/motion/signs.mjs';
import { natural, presence, readPresence } from '../../engine/motion/presence.mjs';
import { details } from './detail-panel.mjs';
import { wardrobePanel } from './wardrobe-panel.mjs';
import { splitPanel, showPart } from './panel-parts.mjs';
import { thumbnails } from './thumbs.mjs';

const $ = (id) => document.getElementById(id);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const on = (id, fn) => $(id).addEventListener('click', fn);
const pressed = (el, value) => { if (el.getAttribute('aria-pressed') !== String(!!value)) el.setAttribute('aria-pressed', String(!!value)); };
const choose = (attr, value, root = document) => { for (const b of root.querySelectorAll(`[data-${attr}]`)) pressed(b, b.dataset[attr] === String(value)); };

const looks = looksOf(pack), can = abilities(looks[Object.keys(looks)[0]].pack);
stockWardrobe(looks);
const hands = Object.fromEntries(Object.entries({ ...interactions, ...signs }).filter(([id]) => offered(id, can)));
const canvas = $('scene'), frame = $('frame'), wave = $('wave'), seek = $('seek');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const session = {
  view: newView(), wardrobe: fixedCostume(), settings: defaults(), acting: natural(), stance: 'auto', ratio: 'auto', background: 'linen',
  images: Object.create(null), photo: null, audio: null, direction: null, selected: null, cues: [], muted: lanes.map(() => false), filename: '示例声音', raw: null,
};
let stage, puppet, controls, saving, toastTimer, analyser;
let preview = null, editing = false, loop = false, recording = null, pending = null, liveState = null, loadId = 0, scrubbing = false;
let dirty = true, previous = 0, dragDepth = 0, origin = performance.now(), rendered = 0, stalled = false, lastTouch = 0;
let lastPose = pose(0, null, { front: true, amount: 0 }), chores = [];
const history = [];

function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3100);
}
const plainWords = {
  EncodingError: '无法解码这段音频，请试用 WAV、MP3 或 M4A。', NotAllowedError: '没有麦克风权限。仍可导入本地音频。', NotFoundError: '没有找到麦克风。可以先导入音频。',
};
const guard = (fn) => async (...args) => {
  try { await fn(...args); } catch (e) { console.warn(e); toast(plainWords[e?.name] || e?.message || '未能完成，请重试。'); }
};
async function localImage(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file?.type)) throw Error('请使用 JPG、PNG 或 WebP 图片。');
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => bad(Error('背景图片读取失败。'));
      im.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}

// --- playing --------------------------------------------------------------
const player = new Player(() => { updateTime(player.elapsed); updatePlay(); dirty = true; if (loop) play(0); });
const quiet = () => !editing && !player.playing;
function pause() { player.pause(); updatePlay(); dirty = true; }
function updatePlay() {
  setIcon($('toggle'), player.playing ? 'pause' : 'play', 20);
  $('toggle').setAttribute('aria-label', player.playing ? '暂停' : '播放');
  pressed($('loop'), loop);
}
const play = guard(async (start) => {
  if (!session.audio || pending || saving?.busy) return;
  preview = null;
  editing = true;
  const t = start ?? player.time();
  await player.play(session.audio.buffer, t >= session.audio.duration - 0.005 ? 0 : t);
  updatePlay();
  dirty = true;
});
const toggle = () => (player.playing ? pause() : play());
function go(t) {
  fittingPreview = null;
  pause();
  preview = null;
  player.elapsed = clamp(t, 0, session.audio.duration);
  editing = true;
  updateTime(player.elapsed);
  dirty = true;
}

// --- editing --------------------------------------------------------------
function takeSnapshot(extra = false) {
  const entry = { cues: session.cues.slice(), muted: session.muted.slice(), wardrobe: session.wardrobe };
  if (extra) Object.assign(entry, { direction: session.direction, acting: session.acting, view: { ...session.view }, settings: { ...session.settings } });
  history.push(entry);
  if (history.length > 60) history.shift();
}
function undo() {
  if (!history.length) return;
  pause();
  const saved = history.pop();
  if (saved.view) controls.stop();
  Object.assign(session, saved);
  sync();
  updateCues();
  go(player.time());
}
function applyDirection(patch) {
  const t = player.time();
  takeSnapshot(true);
  Object.assign(session, patch);
  controls.stop();
  session.selected = null;
  $('insert').disabled = $('addSign').disabled = true;
  go(t);
  sync();
  updateCues();
}
function replaceCues(list, muted = session.muted) {
  takeSnapshot();
  session.cues = list;
  session.muted = muted;
  updateCues();
  dirty = true;
}
function remove(index) {
  replaceCues(session.cues.filter((_, i) => i !== index));
  if (!player.playing) go(player.time());
}

// --- listening ------------------------------------------------------------
async function analyseTake(buffer, words) {
  analyser?.abort();
  const controller = (analyser = new AbortController()), modal = $('analyseDialog');
  const advance = (v) => {
    $('planStage').textContent = v < 0.9 ? '正在听声音起伏' : '正在安排动作和机位';
    $('listenPercent').textContent = Math.round(v * 100) + '%';
    $('listenProgress').value = v;
  };
  advance(0.01);
  if (!modal.open) modal.showModal();
  modal.oncancel = (e) => { e.preventDefault(); controller.abort(); };
  $('skipAnalysis').onclick = () => controller.abort();
  try {
    await new Promise((r) => setTimeout(r, 32));
    return await listen(buffer, controller.signal, advance, words);
  } catch (e) {
    if (e?.name !== 'AbortError') { console.warn(e); toast('这次没有完成分析，仍可播放和重新编排。'); }
    return null;
  } finally {
    if (analyser === controller) { modal.close(); analyser = null; }
  }
}
const seated = { shot: 'half', yaw: 0, pitch: 0, zoom: 1, offset: 0, dx: 0, travel: false, perspective: true, directed: true };
const relisten = guard(async (words) => {
  if (pending || !session.audio || analyser) return;
  pause();
  const reading = await analyseTake(session.audio.buffer, Array.isArray(words) ? words : undefined);
  if (!reading) return;
  const auto = performReading(reading, session.audio.duration, session.direction?.style, session.direction?.camera, session.cues);
  const view = { ...session.view, ...seated };
  if (session.cues.some((c) => fullBody(c.name))) Object.assign(view, { shot: 'full', directed: false, travel: session.view.travel });
  applyDirection({ ...auto, acting: natural(), view, muted: lanes.map(() => false), settings: { ...session.settings, mood: 'auto' } });
  go(0);
  expand(true);
  toast('编排已更新，可以直接播放。');
});

const detail = details(session, {
  dirty: () => { dirty = true; }, time: () => player.time(),
  snapshot: () => { takeSnapshot(true); $('undoPlan').disabled = $('undo').disabled = false; },
  change: applyDirection, idle: () => !player.playing && !preview && !pending, hint: toast, tracks: () => score.draw(), go,
  open: () => setPanel('acting', 'detail'), orbitStop: () => controls.stop(),
});
const board = directorPanel(session, { detail, time: () => player.time(), go, toast, undo, panel: () => setPanel('direct'), change: applyDirection, relisten });

// Trying clothes on uses the wall clock, even while paused. Keep only what was
// worn, never a frozen picture of the face.
let fittingPreview = null;
const clothesAt = ({ outfit, reveal }) => ({ outfit, reveal });
function tryOutfit(next) {
  const now = performance.now(), source = clothesAt(lastPose);
  source.outfit ??= outfitAt(session.wardrobe, player.time());
  if (lastPose.fitting) {
    // Finish the visible band quickly, then start the latest choice.
    const prior = lastPose.fitting;
    fittingPreview = { source: clothesAt(prior), via: source, start: now - (prior.progress * revealSeconds * 1000) / 3 };
    return;
  }
  const target = wardrobeFrame(next, player.time(), session.audio.duration);
  fittingPreview = source.outfit === target.outfit && !source.reveal && !target.reveal ? null : { source, start: now };
}
function previewClothes(p, now) {
  if (!fittingPreview) return;
  const { source, via, start } = fittingPreview, progress = Math.max(0, ((now - start) * (via ? 3 : 1)) / (1000 * revealSeconds));
  if (progress >= 1) {
    fittingPreview = null;
    if (via && (via.outfit !== p.outfit || via.reveal || p.reveal)) {
      fittingPreview = { source: via, start: now };
      p.fitting = { ...via, progress: 0 };
    }
    return;
  }
  if (via) Object.assign(p, via);
  p.fitting = { ...source, progress };
}
const wardrobe = wardrobePanel(session, {
  time: () => player.time(), playing: () => player.playing, go, undo, toast, open: () => setPanel('looks', 'track'),
  change(next, tryOn) {
    takeSnapshot();
    if (tryOn) tryOutfit(next);
    else if (next.follow) fittingPreview = null;
    session.wardrobe = next;
    updateCues();
    dirty = true;
  },
});
const score = editor($('score'), session, {
  extra(root) { board.tracks(root); if (outfitIds.length > 1) wardrobe.tracks(root); },
  toggle(key) { replaceCues(session.cues, session.muted.map((v, i) => (i === key ? !v : v))); if (!player.playing) go(player.time()); },
  move(list, time) { replaceCues(list); go(time); },
  remove, seek: go, play: (t) => play(t),
});
function expand(open) {
  $('score').hidden = !open;
  $('markers').hidden = open;
  $('tracks').setAttribute('aria-expanded', String(open));
  if (session.audio) resize();
}

// --- opening a take -------------------------------------------------------
async function loadAudio(raw, filename, { project = null, plan = $('automatic').checked } = {}) {
  const ticket = ++loadId;
  analyser?.abort();
  const buffer = await decode(raw), audio = prepareAudio(buffer), im = project?.photo ? await localImage(project.photo) : null;
  if (ticket !== loadId) return;
  pause();
  const reading = !project && plan ? await analyseTake(buffer) : null;
  if (ticket !== loadId) return;
  controls.stop();
  $('beatEditor').open = false;
  if (project) {
    if (project.direction && Math.abs(project.direction.shots.at(-1).until - audio.duration) > 0.045) project.direction = null;
    Object.assign(session, project);
    session.acting = readPresence(project.acting, audio.duration);
    session.wardrobe = wardrobeFrom(project.wardrobe, audio.duration);
    session.cues = session.cues.filter((o) => o.time < audio.duration);
    if (im) session.images.custom = im;
  } else {
    const { pins, book, ...view } = session.view;
    Object.assign(session, { view: { ...view, directed: false }, acting: natural(), direction: null, cues: [], muted: lanes.map(() => false), wardrobe: fixedCostume(outfitAt(session.wardrobe, 0)), stance: 'auto' });
  }
  if (reading) {
    Object.assign(session, performReading(reading, audio.duration), { acting: natural(), settings: { ...session.settings, mood: 'auto' } });
    session.view = { ...session.view, ...seated, directed: reading.source !== 'quiet' };
    setPanel('direct');
  }
  Object.assign(session, { raw, audio, filename });
  showAudio();
  sync();
  resize();
}
function showAudio(at = 0) {
  fittingPreview = preview = null;
  $('filename').textContent = $('filename').title = session.filename;
  $('total').textContent = prettyTime(session.audio.duration);
  seek.max = session.audio.duration;
  history.length = 0;
  player.elapsed = at;
  editing = !!session.direction || session.cues.length > 0;
  session.selected = null;
  $('stepTools').hidden = true;
  $('insert').disabled = $('addSign').disabled = true;
  $('actionHint').textContent = '不同层的动作可以同时播放。同层重叠时替换，可撤回。';
  updateCues();
  updateTime(at);
  updatePlay();
  dirty = true;
}
async function loadFile(file, mode) {
  if (!file || pending || saving.busy) return;
  if (mode === 'project' || isProjectName(file.name)) {
    const project = await unpack(file);
    await loadAudio(project.raw, project.filename, { project });
    toast('已恢复项目和动作时间线。');
  } else if (mode === 'captions' || /\.(srt|vtt)$/i.test(file.name)) {
    const words = readCaptions(await file.text(), session.audio.duration);
    if (!words.length) throw Error('字幕里没有找到落在这段音频内的句子。');
    await relisten(words);
  } else if (mode === 'image' || file.type.startsWith('image/')) {
    session.images.custom = await localImage(file);
    session.photo = file;
    changeSet('custom');
    setPanel('sets');
  } else {
    await loadAudio(await file.arrayBuffer(), file.name);
    const source = session.direction?.source;
    toast(source === 'quiet' ? '人声不足，已保留原音频。' : source ? '已按语气和停顿编排，点「看表演」从头播放。' : '已载入音频，可以播放。');
  }
}

// --- drawing the controls -------------------------------------------------
// The bars only change with the take or the width, not with the playhead.
let bars = {};
function loudness(peaks, w, dx) {
  const heights = [];
  for (let x = 3; x < w; x += dx) {
    const from = Math.floor((x / w) * peaks.length), to = clamp(Math.ceil(((x + dx) / w) * peaks.length), from + 1, peaks.length);
    let energy = 0;
    for (let j = from; j < to; j++) energy += peaks[j] ** 2;
    heights.push(Math.pow(energy / (to - from), 0.51));
  }
  return heights;
}
let ink = null;
function updateTime(t) {
  if (!session.audio) return;
  const { duration, peaks } = session.audio, part = clamp(t / duration);
  score.show(t);
  board.tick(t);
  detail.tick(t);
  wardrobe.tick(t);
  if (!scrubbing) seek.value = String(t);
  $('now').textContent = prettyTime(t);
  const ctx = wave.getContext('2d'), w = wave.width, h = wave.height, dx = 6.5;
  if (bars.peaks !== peaks || bars.w !== w) bars = { peaks, w, heights: loudness(peaks, w, dx) };
  if (!ink) { const s = getComputedStyle(document.documentElement); ink = { played: s.getPropertyValue('--wave').trim(), rest: s.getPropertyValue('--wave-rest').trim(), mark: s.getPropertyValue('--mark').trim() }; }
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 3.56;
  ctx.lineCap = 'round';
  for (let x = 3, i = 0; x < w; x += dx, i++) {
    const a = Math.max(2.4, bars.heights[i] * h * 0.394);
    ctx.strokeStyle = x <= part * w ? ink.played : ink.rest;
    ctx.beginPath();
    ctx.moveTo(x, h * 0.52 - a);
    ctx.lineTo(x, h * 0.52 + a);
    ctx.stroke();
  }
  const mark = clamp(part * w, 2, w - 2);
  ctx.fillStyle = ink.mark;
  ctx.fillRect(mark - 1.8, 6, 3.6, h - 10);
  ctx.beginPath();
  ctx.arc(mark, 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
}
function resize() {
  fitCanvas(canvas, frame, session.ratio);
  wave.width = Math.max(80, 2 * wave.clientWidth);
  wave.height = Math.max(50, 2 * wave.clientHeight);
  score.resize();
  updateTime(player.time());
  dirty = true;
}
function setPanel(id, part) {
  choose('panel', id);
  for (const el of all('.panel')) el.hidden = el.id !== id;
  if (part) showPart(id, part);
  $('scroll').scrollTop = 0;
  puppet?.sync();
  dirty = true;
}
function setShot(id) {
  controls.stop();
  Object.assign(session.view, { shot: id, zoom: 1, offset: 0, dx: 0, pitch: id === 'full' ? 3.5 : 0 });
  sync();
}
function changeSet(id) { session.background = id; sync(); }
function audition() {
  if (!session.audio) return;
  controls.stop();
  if (!session.direction) { setShot('half'); session.view.yaw = 0; }
  play(0);
}
function syncLens() {
  const v = session.view;
  choose('yaw', Math.round(angle(v.yaw)) === -180 ? 180 : Math.round(angle(v.yaw)), $('directions'));
  choose('shot', v.shot);
  $('coord').textContent = Math.round(angle(v.yaw)) + '° · ' + Math.round(v.pitch) + '°';
  $('scale').textContent = Math.round(100 * v.zoom) + '%';
  pressed($('spin'), controls.spinning);
  for (const b of all('[data-angle]')) { const [yaw, pitch] = b.dataset.angle.split(',').map(Number); pressed(b, Math.abs(angle(v.yaw - yaw)) < 1 && Math.abs(v.pitch - pitch) < 1); }
  updateSliders('view');
  dirty = true;
}
function sync() {
  syncLens();
  detail.sync();
  choose('stance', session.stance);
  choose('route', session.view.travel ? 'travel' : 'follow');
  choose('mood', session.settings.mood);
  choose('bg', session.background);
  choose('ratio', session.ratio);
  document.body.classList.toggle('alpha', session.background === 'transparent');
  $('changePhoto').innerHTML = icon('photo') + (session.background === 'custom' ? '更换背景图' : '用自己的背景图');
  $('directorLabel').hidden = !session.direction;
  for (const k of ['directed', 'perspective', 'glasses', 'clay']) $(k).checked = session.view[k];
  $('light').value = session.view.light;
  updateSliders('settings');
  puppet?.sync();
  dirty = true;
}
function focus() {
  const active = document.body.classList.toggle('focus');
  $('focus').innerHTML = icon(active ? 'shrink' : 'fit');
  $('focus').title = active ? '退出放大 · Esc' : '放大预览 · F';
  $('focus').setAttribute('aria-label', $('focus').title);
  resize();
}
const sliders = [];
function makeRanges(id, target, rows) {
  for (const [key, label, min, max, step, format] of rows) {
    const line = document.createElement('div');
    line.className = 'range';
    line.innerHTML = `<label for="${key}">${label}<output></output></label><input type="range" id="${key}" min="${min}" max="${max}" step="${step}">`;
    $(id).append(line);
    const input = $(key);
    sliders.push({ input, output: line.querySelector('output'), target, key, format });
    input.oninput = () => {
      session[target][key] = Number(input.value);
      if (target === 'view') { controls.stop(); syncLens(); } else { updateSliders(target); dirty = true; }
    };
  }
}
function updateSliders(target) {
  for (const o of sliders) {
    if (o.target !== target) continue;
    const value = session[target][o.key];
    if (o.input !== document.activeElement || Number(o.input.value) !== value) o.input.value = String(value);
    o.input.style.setProperty('--fill', (100 * (value - o.input.min)) / (o.input.max - o.input.min) + '%');
    o.output.textContent = o.format(value);
  }
}
function updateCues() {
  const list = $('cueList'), markers = $('markers');
  markers.replaceChildren();
  list.replaceChildren();
  $('cueBlock').hidden = session.cues.length + history.length === 0;
  $('noCues').hidden = !$('cueBlock').hidden;
  $('undo').disabled = $('undoPlan').disabled = !history.length;
  board.draw();
  wardrobe.draw(history.length > 0);
  score.draw();
  for (const [index, cue] of session.cues.entries()) {
    const key = lane(cue.name), layer = lanes[key], label = gestures[cue.name][0], flag = document.createElement('i'), { duration } = session.audio;
    Object.assign(flag.style, { background: layer.color, top: key * 4 + 'px', left: (100 * cue.time) / duration + '%', width: (100 * Math.min(gestureLength(cue.name), duration - cue.time)) / duration + '%' });
    flag.hidden = session.muted[key];
    markers.append(flag);
    const row = document.createElement('div');
    row.className = 'cue';
    row.classList.toggle('muted', session.muted[key]);
    row.style.setProperty('--c', layer.color);
    row.innerHTML = `<button><time>${prettyTime(cue.time)}</time><span class="laneName">${layer.title}</span>${label}</button><button class="square quiet" aria-label="移除${label}" title="移除${label}">${icon('close', 15)}</button>`;
    row.firstElementChild.onclick = () => { go(cue.time); play(cue.time); };
    row.lastElementChild.onclick = () => remove(index);
    list.append(row);
  }
}

// --- trying gestures ------------------------------------------------------
const scrubbable = (id) => fullBody(id) || activeInteraction(id) || Object.hasOwn(signs, id);
function insert() {
  if (!session.selected || !session.audio) return;
  pause();
  const result = addCue(session.cues, session.selected, player.time(), session.audio.duration), key = lane(session.selected);
  replaceCues(result.list, session.muted.map((v, i) => (i === key ? false : v)));
  expand(true);
  go(result.time);
  toast((result.replaced ? '已替换同层动作 · ' : '已加入 · ') + prettyTime(result.time) + ' ' + gestures[session.selected][0]);
  play(result.time);
}
function scrubStep(t, paused = true) {
  const id = session.selected;
  if (!scrubbable(id)) return;
  pause();
  const at = clamp(t, 0, gestureLength(id));
  preview = { name: id, start: performance.now() - at * 1000, at, paused };
  drawStep();
  dirty = true;
}
function drawStep() {
  const visible = scrubbable(session.selected);
  if ($('stepTools').hidden === visible) $('stepTools').hidden = !visible;
  if (!visible) return;
  const cue = !preview && !quiet() && session.cues.find((c) => c.name === session.selected && player.time() >= c.time && player.time() < c.time + gestureLength(c.name));
  const at = preview?.at ?? (cue ? player.time() - cue.time : 0), playing = Boolean(preview && !preview.paused), button = $('stepPlay');
  if (button.dataset.state !== String(playing)) {
    button.dataset.state = String(playing);
    setIcon(button, playing ? 'pause' : 'play', 15);
    button.setAttribute('aria-label', playing ? '暂停动作' : '播放动作');
  }
  const text = at.toFixed(2) + ' 秒';
  if ($('stepTime').textContent !== text) { $('stepTime').textContent = text; $('stepSeek').value = String(at); }
}
function startPreview(id) {
  if (pending) return;
  pause();
  session.selected = id;
  const sign = Object.hasOwn(hands, id);
  if ((id === 'wave' || sign) && session.view.shot === 'head') setShot('half');
  if (id === 'deskKeys' && session.view.shot !== 'full') setShot('full');
  $(sign ? 'handTools' : 'stepHome').append($('stepTools'));
  $(sign ? 'handTools' : 'moveTip').append($('actionHint'));
  if (scrubbable(id)) {
    if (!sign && (session.view.shot !== 'full' || session.view.zoom > 1.12)) setShot('full');
    $('stepSeek').setAttribute('aria-label', sign ? '手势进度' : '全身动作进度');
    $('stepSeek').max = String(gestureLength(id));
    $('routeModes').hidden = sign || id === 'jump';
    scrubStep(0, false);
  } else {
    preview = { name: id, start: performance.now() };
    drawStep();
  }
  const short = session.audio.duration < gestureLength(id) - 0.0001;
  $('insert').disabled = short;
  $('addSign').disabled = short || !sign;
  $('actionHint').textContent = short ? '当前音频放不下完整动作。可单独导出「' + gestures[id][0] + '」。'
    : scrubbable(id) ? '拖动动作进度可停在任意姿势。点「加入时间线」让动作跟随口播。'
      : lanes[lane(id)].title + '层 · ' + gestures[id][0] + '，' + gestureLength(id) + ' 秒。只替换同层重叠的动作。';
  dirty = true;
}

// --- filling the page -----------------------------------------------------
const blank = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function populate() {
  hydrate();
  $('notice').textContent = NOTICES;
  $('moods').innerHTML = Object.values(expressions).map(({ value, label }) => `<button data-mood="${value}" class="mood"><img alt="" draggable="false" src="${blank}" data-thumb="mood:${value}"><span>${label}</span></button>`).join('');
  $('handActions').innerHTML = Object.entries(hands).map(([id, [label, tip]]) => `<button data-action="${id}" title="${tip}"><img alt="" draggable="false" src="${blank}" data-thumb="hand:${id}">${label}</button>`).join('');
  for (const group of ['bodyActions', 'actions'])
    $(group).innerHTML = Object.entries(gestures).filter(([id]) => !Object.hasOwn(signs, id) && !activeInteraction(id) && fullBody(id) === (group === 'bodyActions'))
      .map(([id, [label, tip]]) => `<button data-action="${id}" title="${tip}">${icon(id === 'wave' ? 'waveHand' : id, 19)}${label}</button>`).join('');
  $('solids').innerHTML = Object.entries(solids).map(([id, s]) => `<button data-bg="${id}" class="swatchBtn"><span class="swatch" data-swatch="${id}" style="${s.color ? 'background:' + s.color : s.light ? `background:linear-gradient(150deg,${s.light},${s.dark})` : ''}"></span>${s.label}</button>`).join('');
  $('angles').innerHTML = [['正面', 0, 0], ['斜侧', 38, 2], ['侧面', 90, 0], ['背面', 180, 0], ['俯视', 12, 55], ['仰视', 0, -32]].map(([label, y, p]) => `<button data-angle="${y},${p}">${label}</button>`).join('');
  const pct = (n) => Math.round(100 * n) + '%', degree = (n) => Math.round(n) + '°';
  makeRanges('viewSliders', 'view', [['yaw', '水平旋转', -180, 180, 1, degree], ['pitch', '俯仰角度', -87, 87, 1, degree], ['zoom', '画面缩放', 0.55, 3.4, 0.01, pct], ['faceFill', '脸部补光', 0, 1, 0.01, pct]]);
  makeRanges('voiceSliders', 'settings', [['sensitivity', '嘴形幅度', 0.35, 1.8, 0.01, pct], ['lipOffsetMs', '口型时间偏移', -300, 300, 5, (n) => (n > 0 ? '+' : '') + n + ' ms'], ['face', '下巴和脸颊', 0, 1.4, 0.01, pct], ['amount', '身体动作幅度', 0, 1.18, 0.01, pct]]);
  detail.init();
  wardrobe.connect();
  $('glassesLine').hidden = !can.includes('glasses');
  document.querySelector('[data-panel=looks]').hidden = outfitIds.length < 2;
  splitPanel('acting', [
    ['hands', '手势', ['handHead', 'handActions', 'handTools']],
    ['mood', '表情', ['moodHead', 'moods']],
    ['moves', '全身', ['moveHead', 'bodyActions', 'stepHome', 'stepTools', 'actions', 'moveTip']],
    ['detail', '细节', ['detailCard']],
    ['cues', '片段', ['cueBlock', 'noCues']],
  ]);
  splitPanel('looks', [['sets', '整套', ['wearHead', 'lookGrid', 'wearHint', 'wearMode', 'wearHere']], ['track', '时间线', ['wearTrackHead', 'lookList']]]);
  splitPanel('lens', [['camera', '相机', ['cameraHead', 'angles', 'viewSliders', 'cameraTip']], ['frame', '画幅与显示', ['ratioHead', 'ratios', 'stanceHead', 'stances', 'viewSettings', 'viewTip']]]);
}

// --- recording ------------------------------------------------------------
function recLock(onAir) {
  $('live').hidden = !onAir;
  for (const id of ['record', 'import', 'export', 'loadTake', 'saveTake', 'toggle', 'audition', 'restart', 'tracks']) $(id).disabled = onAir;
  $('insert').disabled = onAir || !session.selected;
  $('addSign').disabled = onAir || !Object.hasOwn(hands, session.selected);
  $('seek').disabled = onAir;
  $('score').inert = onAir;
}
async function capture() {
  if (pending) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw Error('当前浏览器无法直接录音，可以导入录好的音频。');
  pause();
  preview = null;
  const controller = (pending = new AbortController());
  recLock(true);
  $('recTime').textContent = '正在连接麦克风…';
  $('stopRecord').disabled = true;
  try {
    const take = await beginRecording({ signal: controller.signal, onDeviceEnd: () => { cancelRecording(); toast('麦克风已断开。'); } });
    if (controller.signal.aborted) return;
    recording = take;
    liveState = { time: 0, energy: 0, jaw: 0 };
    $('stopRecord').disabled = false;
  } catch (e) {
    if (controller !== pending) return;
    cancelRecording();
    throw e;
  }
}
function cancelRecording() {
  pending?.abort();
  pending = recording = null;
  recLock(false);
  dirty = true;
}
async function stopRecording() {
  if (!recording) return;
  const take = recording, id = pending;
  recording = null;
  $('recTime').textContent = '正在处理录音…';
  $('stopRecord').disabled = true;
  try {
    const buffer = await take.stop();
    if (id !== pending) return;
    if (!buffer) throw Error('没录到足够的声音，请再试一次。');
    await loadAudio(await wav(buffer).arrayBuffer(), '新录音');
    toast('录音已载入，可以试听或保存。');
  } finally { cancelRecording(); }
}

// --- wiring ---------------------------------------------------------------
function connect() {
  board.connect();
  const reset = () => controls.moveTo(0, session.view.shot === 'full' ? 3.5 : 0, true);
  const each = (attr, fn) => { for (const b of all(`[data-${attr}]`)) b.onclick = () => fn(b.dataset[attr], b); };
  each('panel', (id) => setPanel(id));
  each('action', startPreview);
  each('bg', changeSet);
  each('shot', (id) => { if (session.direction && session.view.directed) board.camera('still'); setShot(id); });
  each('ratio', (id) => { session.ratio = id; sync(); resize(); });
  each('stance', (id) => { session.stance = id; sync(); });
  each('yaw', (v) => controls.moveTo(Number(v), 0));
  each('angle', (v) => controls.moveTo(...v.split(',').map(Number)));
  each('close', (id) => $(id).close());
  each('mood', (id) => {
    session.settings.mood = id;
    if (!player.playing) { editing = false; preview = null; origin = performance.now(); }
    choose('mood', id);
    board.draw();
    score.draw();
    dirty = true;
  });
  each('route', (id) => {
    if (session.view.shot !== 'full') setShot('full');
    session.view.travel = id === 'travel';
    // A head-on flat shot hides forward travel.
    if (session.view.travel && !session.view.perspective && Math.abs(Math.sin((session.view.yaw * Math.PI) / 180)) < 0.19) { controls.stop(); session.view.yaw = 64; }
    sync();
    scrubStep(0, false);
  });
  $('stepSeek').addEventListener('input', () => scrubStep(Number($('stepSeek').value)));
  on('stepPlay', () => {
    const at = preview?.at ?? Number($('stepSeek').value);
    if (preview && !preview.paused) scrubStep(at);
    else scrubStep(at >= gestureLength(session.selected) - 0.001 ? 0 : at, false);
  });
  for (const id of ['reset', 'resetCamera']) on(id, reset);
  on('about', () => $('helpDialog').showModal());
  on('spin', () => controls.setSpin(!controls.spinning));
  on('focus', focus);
  on('minus', () => controls.zoom(1 / 1.134));
  on('plus', () => controls.zoom(1.134));
  const rigView = (enabled) => { $('rigSwitch').checked = enabled; $('keyGuide').hidden = !enabled; pressed($('rig'), enabled); puppet.sync(); dirty = true; };
  on('rig', () => rigView(!$('rigSwitch').checked));
  $('rigSwitch').onchange = () => rigView($('rigSwitch').checked);
  $('bare').onchange = () => { dirty = true; };
  on('scale', () => { Object.assign(session.view, { zoom: 1, dx: 0, offset: 0 }); syncLens(); });
  on('resetVoice', () => { session.settings = { ...defaults(), mood: session.settings.mood }; sync(); });
  for (const k of ['clay', 'glasses', 'light', 'perspective', 'directed'])
    $(k).onchange = () => {
      if (k === 'directed' && session.direction) return board.camera($(k).checked ? session.direction.camera : 'still');
      session.view[k] = k === 'light' ? $(k).value : $(k).checked;
      dirty = true;
    };
  on('loop', () => { loop = !loop; pressed($('loop'), loop); });
  on('toggle', toggle);
  on('restart', () => { const resume = player.playing; go(0); if (resume) play(0); });
  on('audition', audition);
  on('tracks', () => expand($('score').hidden));
  let wasPlaying = false;
  seek.addEventListener('pointerdown', () => { wasPlaying = player.playing; scrubbing = true; pause(); });
  seek.addEventListener('input', () => go(Number(seek.value)));
  const release = () => { const resume = wasPlaying && scrubbing; scrubbing = wasPlaying = false; if (resume) play(); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  for (const id of ['insert', 'addSign']) on(id, insert);
  on('undo', undo);
  on('saveTake', () => { download(packProject(session), pack.name + projectExtension); toast('已导出 .muzimo 项目，含声音、神态、动作、机位和换装时间线。'); });
  on('export', () => { if (!session.audio || pending) return; pause(); controls.stop(); syncLens(); saving.show(); });
  for (const [input, mode, button] of [['audioFile', 'audio', 'import'], ['photoFile', 'image', 'changePhoto'], ['projectFile', 'project', 'loadTake'], ['captionFile', 'captions', 'loadCaptions']]) {
    on(button, () => $(input).click());
    $(input).onchange = guard(async () => { const file = $(input).files?.[0]; $(input).value = ''; await loadFile(file, mode); });
  }
  on('record', guard(capture));
  on('stopRecord', guard(stopRecording));
  on('discard', cancelRecording);
  window.addEventListener('pagehide', () => { player.pause(); pending?.abort(); analyser?.abort(); player.context?.close(); });
  const showDrop = (visible) => { $('dropHint').hidden = !visible; };
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragenter', (e) => { e.preventDefault(); if (e.dataTransfer?.types.includes('Files')) { dragDepth++; showDrop(true); } });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; showDrop(false); } });
  window.addEventListener('drop', guard(async (e) => { e.preventDefault(); dragDepth = 0; showDrop(false); if (!document.querySelector('dialog[open]')) await loadFile(e.dataTransfer?.files[0]); }));
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select,textarea') || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (e.key === 'Escape' && document.body.classList.contains('focus')) focus();
    if (e.repeat || e.isComposing) return;
    if (key === 'f') focus();
    if (key === 'r') reset();
    if ({ x: 1, c: 1, h: 1 }[key]) $({ x: 'rig', c: 'clay', h: 'bare' }[key]).click();
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { ink = null; updateTime(player.time()); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resize(); });
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input']) window.addEventListener(type, () => (lastTouch = performance.now()), { capture: true, passive: true });
  new ResizeObserver(resize).observe(frame);
  new ResizeObserver(resize).observe($('scrubber'));
}

// --- the loop -------------------------------------------------------------
function getPose(now) {
  if (recording) {
    const t = recording.elapsed, p = livePose(t, recording.level(), session.settings, liveState);
    $('recTime').textContent = '录音中  ' + prettyTime(t);
    p.ParamHost = session.stance === 'stand' ? 0 : 1;
    presence(p, t, { ...session, acting: session.acting ?? natural(), muted: [], cues: [] }, null, false);
    return p;
  }
  if (preview) {
    const duration = gestureLength(preview.name), t = preview.paused ? preview.at : Math.max(0, (now - preview.start) / 1000);
    if (scrubbable(preview.name)) {
      preview.at = Math.min(t, duration);
      if (t >= duration) preview.paused = true;
      return samplePerformance(session, 0, { quiet: true, gesture: preview.name, at: preview.at });
    }
    if (t < duration) return samplePerformance(session, 0, { quiet: true, gesture: preview.name, at: t });
    preview = null;
  }
  if (!quiet()) {
    const t = player.time(now);
    if (player.playing) updateTime(t);
    return samplePerformance(session, t);
  }
  return samplePerformance(session, still || session.settings.mood !== 'auto' ? 0 : (now - origin) / 1000, { quiet: true, idle: true });
}
function setActive() {
  const t = player.time();
  const active = preview ? [preview.name] : quiet() ? [] : session.cues.filter((c) => !session.muted[lane(c.name)] && t >= c.time && t < c.time + (c.name === 'blink' ? 0.412 : gestureLength(c.name))).map((c) => c.name);
  drawStep();
  const label = preview?.paused ? '' : active.map((id) => gestures[id][0]).join(' · '), tag = $('gestureTag');
  if (tag.textContent !== label) { tag.textContent = label; tag.hidden = !label; }
  for (const b of all('[data-action]')) pressed(b, active.length ? active.includes(b.dataset.action) : b.dataset.action === session.selected);
}
function draw(now) {
  requestAnimationFrame(draw);
  if (stalled || document.querySelector('dialog[open]') || saving.busy) return;
  const delta = Math.min(66, now - (previous || now));
  previous = now;
  const moving = controls.frame(now, delta), realtime = player.playing || (preview && !preview.paused) || recording || moving || fittingPreview;
  const idle = !preview && quiet() && !still && session.settings.mood === 'auto' && now - rendered >= 1000 / 24;
  if (!dirty && !realtime && !idle && !chores.length) return;
  if (document.hidden && !dirty && !player.playing && !recording) return;
  // Always followed by the real frame below, so nobody sees the chore.
  if (!realtime && now - lastTouch > 220) chores.shift()?.();
  lastPose = getPose(now);
  if (!lastPose.outfit) Object.assign(lastPose, wardrobeFrame(session.wardrobe, player.time(now), session.audio?.duration));
  previewClothes(lastPose, now);
  setActive();
  stage.paint(canvas, lastPose, { ...session.view, hair: !$('bare').checked }, session.background, session.images[session.background], { rig: $('rigSwitch').checked });
  puppet.overlay(player.time(now));
  rendered = now;
  dirty = false;
}
const mark = (step) => performance.mark('studio:' + step);
async function init() {
  document.body.inert = true;
  populate();
  setPanel('acting');
  mark('start');
  stage = await prepareStage({ looks: Object.fromEntries(Object.entries(looks).map(([id, l]) => [id, l.pack])), first: outfitIds[0] });
  mark('built');
  controls = orbitControls(canvas, session, syncLens);
  puppet = posePanel({
    canvas, studio: stage.studio, session, clock: () => player.time(), seek: go, snapshot: () => takeSnapshot(true), refresh: () => { sync(); updateCues(); },
    dirty: () => { dirty = true; }, undo, stop: () => { controls.stop(); pause(); }, toast, changeTab: setPanel,
  });
  saving = saveSheet(session, stage, () => (fittingPreview ? { ...lastPose, fitting: undefined, reveal: undefined, ...wardrobeFrame(session.wardrobe, player.time(), session.audio.duration) } : { ...lastPose }), toast, pack.name);
  const voice = sampleWave(), buffer = new AudioBuffer({ length: voice.length, numberOfChannels: 1, sampleRate: 48000 });
  buffer.copyToChannel(voice, 0);
  await loadAudio(await wav(buffer).arrayBuffer(), session.filename, { plan: false });
  const reading = await listen(session.audio.buffer, new AbortController().signal, () => {});
  Object.assign(session, performReading(reading, session.audio.duration));
  history.length = 0;
  updateCues();
  editing = false;
  expand(!matchMedia('(max-width:720px), (max-height:650px)').matches);
  connect();
  sync();
  resize();
  mark('project');
  await stage.studio.linked();
  mark('shaders');
  stage.source.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stalled = true; pause(); $('loadNotice').textContent = '图形环境暂停，等待浏览器恢复。'; $('poster').hidden = false; });
  stage.source.addEventListener('webglcontextrestored', () => { stalled = false; dirty = true; $('poster').hidden = true; });
  for (const id of ['saveDialog', 'helpDialog', 'analyseDialog']) $(id).addEventListener('close', () => { dirty = true; });
  draw(performance.now());
  mark('frame');
  $('poster').hidden = true;
  document.body.inert = false;
  document.body.dataset.ready = 'true';
  // The other outfits are whole figures. Build them while nothing is urgent.
  for (const id of outfitIds.slice(1)) await stage.studio.prepare(id);
  chores = thumbnails(stage, () => outfitIds[0]);
  chores.push(() => { document.body.dataset.pictures = 'true'; });
}
init().catch((error) => {
  console.error(error);
  document.body.inert = false;
  $('loadNotice').textContent = '3D 预览没有启动。请用开启了硬件加速的 Chrome、Edge 或 Safari 打开。' + (error?.message ?? '');
  $('poster').hidden = false;
});
