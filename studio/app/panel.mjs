import { feelings, phrases, natural } from '../../engine/motion/presence.mjs';
import { icon } from './icons.mjs';
import { indexAt, intents, performReading } from '../../engine/motion/direction.mjs';
import { angles, changeShot, newShots } from '../../engine/motion/shots.mjs';
import { prettyTime } from '../../engine/media/session.mjs';
import { expressions } from '../../engine/motion/motion.mjs';

const $ = (key) => document.getElementById(key);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const button = (cls, text, title) => {
  const node = el('button', cls, text);
  if (title) node.title = title;
  return node;
};
const summaries = (direction) =>
  direction.lines.map((line) => ({ label: expressions[line.mood].label, time: line.from, until: line.until }));
export function directorPanel(session, ops) {
  let previous = -1,
    word = -1,
    shots = [],
    rows = [];
  const here = () => ops.time();
  const enabled = () => !!session.direction && session.view.directed && session.direction.camera !== 'still';
  function change(direction, other = {}) {
    ops.change({ direction, ...other });
  }
  function restyle(style, lines = session.direction.lines) {
    const d = session.direction;
    // Keep individually timed beats on a style change. A transcript edit
    // explicitly requests a new interpretation of the words.
    if (session.acting?.beats && lines === d.lines) {
      change({ ...d, style });
      return;
    }
    const result = performReading({ ...d, lines }, session.audio.duration, style, d.camera, session.cues);
    change(
      { ...result.direction, shots: d.shots, expressions: d.expressions },
      { cues: result.cues, acting: { ...(session.acting || natural()), beats: undefined } }
    );
  }
  function camera(mode) {
    const d = session.direction;
    if (!d) return;
    const fixed = mode === 'still';
    const view = { ...session.view, directed: !fixed };
    if (!fixed) {
      Object.assign(view, {
        yaw: 0,
        zoom: 1,
        offset: 0,
        dx: 0,
        pitch: view.shot === 'full' ? 4.25 : 0,
        perspective: true,
      });
    }
    const direction = fixed || mode === d.camera ? d : newShots(d, mode, session.audio.duration, session.cues);
    change(direction, { view });
  }
  function face() {
    const d = session.direction;
    const held = session.settings.mood !== 'auto';
    if (!d) return;
    change({ ...d, expressions: held || !d.expressions }, { settings: { ...session.settings, mood: 'auto' } });
  }
  function setShot(at, kind) {
    const d = session.direction;
    const next = changeShot(d.shots, at, kind, session.audio.duration);
    if (next !== d.shots) change({ ...d, shots: next });
  }
  function follow(list, item) {
    if (!item || list.matches(':hover,:focus-within') || !list.clientHeight) return;
    const dy = item.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (dy < 0 || dy + item.offsetHeight > list.clientHeight)
      list.scrollTop += dy - (list.clientHeight - item.offsetHeight) * 0.45;
  }
  function tick(t, force = false) {
    const d = session.direction;
    if (!d) return;
    const k = indexAt(d.shots, t, 'time');
    if (force || k !== previous) {
      if (shots[previous]) shots[previous].removeAttribute('aria-current');
      if (shots[k]) shots[k].setAttribute('aria-current', 'true');
      follow($('editList'), shots[k]);
      const cur = d.shots[k];
      if (cur) {
        $('anglePick').value = cur.kind;
        $('cutClock').textContent = prettyTime(cur.time) + ' – ' + prettyTime(cur.until);
      }
      previous = k;
    }
    const active = d.shots[k];
    $('splitShot').disabled = !active || t - active.time < 0.66 || active.until - t < 0.66;
    const j = d.lines.length ? Math.max(0, indexAt(d.lines, t)) : -1;
    if (force || j !== word) {
      if (rows[word]) rows[word].removeAttribute('aria-current');
      if (rows[j]) rows[j].setAttribute('aria-current', 'true');
      follow($('textRows'), rows[j]);
      const part = d.lines[j];
      if (part) {
        const hint =
          part.rise > 2.5
            ? '尾音上扬'
            : part.rise < -3.4
              ? '尾音下落'
              : part.pace > 1.25
                ? '语速加快'
                : part.emphasis > 0.75
                  ? '重读'
                  : part.level < -4
                    ? '轻声'
                    : '平稳';
        $('meaning').textContent = prettyTime(part.from) + '　' + intents[part.intent][0] + ' · ' + hint;
        $('recognized').textContent = part.text || '点下方的句子补上台词';
      }
      word = j;
    }
  }
  function draw() {
    const d = session.direction;
    const mode = enabled() ? d.camera : 'still';
    const voice = d && d.lines.length > 0;
    $('performanceTools').hidden = !voice;
    $('directorTools').hidden = !d;
    $('lineReview').hidden = !voice;
    $('currentPhrase').hidden = !voice;
    $('shotsEdit').hidden = mode === 'still';
    $('recastText').textContent = d ? '重新编排' : '按声音编排';
    $('reading').textContent = !d
      ? '可用当前音频生成一版表演。'
      : d.source === 'speech'
        ? '已按字幕和语气编排 · ' + d.lines.length + ' 句'
        : d.source === 'quiet'
          ? '没有检测到足够的人声，已保留原音频。'
          : '已按语气和停顿编排 · ' + d.lines.length + ' 句';
    $('reading').dataset.source = d?.source || 'none';
    $('autoHint').textContent = d
      ? '重排会保留手动添加和移动过的动作。补上台词后，表情和手势会跟着意思走。'
      : '只听声音的起伏和停顿，不识别文字，任何语言都能用。';
    if (!d) return;
    for (const b of document.querySelectorAll('[data-style]'))
      b.setAttribute('aria-pressed', String(d.style === b.dataset.style));
    for (const b of document.querySelectorAll('[data-camera]'))
      b.setAttribute('aria-pressed', String(mode === b.dataset.camera));
    $('lensCount').textContent = mode === 'still' ? '已固定' : d.shots.length + ' 镜';
    $('faceToggle').textContent = session.settings.mood === 'auto' && d.expressions ? '关闭表情' : '自动表情';
    $('dropShot').disabled = d.shots.length < 2;
    const list = $('editList');
    list.replaceChildren();
    shots = d.shots.map((s) => {
      const b = button('shotLine', null, '定位到 ' + prettyTime(s.time));
      b.append(
        el('time', '', prettyTime(s.time)),
        el('b', '', angles[s.kind]),
        el('span', '', (s.until - s.time).toFixed(1) + ' 秒')
      );
      b.onclick = () => ops.go(s.time);
      list.appendChild(b);
      return b;
    });
    $('textRows').replaceChildren();
    $('phraseCount').textContent = d.lines.length + ' 句';
    rows = d.lines.map((s, i) => {
      const row = el('div', 'words');
      const b = button('toLine', null, '查看该句的动作');
      b.append(el('time', '', prettyTime(s.from)), el('em', '', intents[s.intent][0]));
      b.onclick = () => ops.go(s.accent);
      const field = button('lineText', s.text || '补充这段台词', '点击修改台词');
      field.onclick = () => {
        ops.go(s.from);
        const input = el('input', 'wordInput');
        input.type = 'text';
        input.maxLength = 180;
        input.value = s.text;
        input.setAttribute('aria-label', '修正台词');
        field.replaceWith(input);
        input.focus();
        input.select();
        let cancel = false;
        input.onkeydown = (e) => {
          if (e.isComposing) return;
          if (e.key === 'Escape') {
            cancel = true;
            input.blur();
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            input.blur();
          }
        };
        input.onblur = () => {
          const text = input.value.trim();
          if (cancel || s.text === text || session.direction !== d) {
            input.replaceWith(field);
            return;
          }
          const words = Array.from(
            { length: text.length },
            (_, k) => s.from + ((k + 0.5) * (s.until - s.from)) / text.length
          );
          const lines = d.lines.map((v, j) => (j === i ? { ...v, text, words, score: text ? 1 : 0 } : v));
          restyle(d.style, lines);
          ops.toast('已按修正的台词更新表情和动作。');
        };
      };
      row.append(b, field);
      $('textRows').append(row);
      return row;
    });
    tick(here(), true);
  }
  function tracks(root) {
    const d = session.direction;
    if (!session.audio) return;
    function extra(key, label, color, on, clips, switchLayer) {
      const row = el('div', 'lane directorLane' + (on ? '' : ' muted'));
      row.style.setProperty('--c', color);
      const toggle = button('laneSwitch', null, (on ? '关闭' : '启用') + label + '层');
      toggle.innerHTML = icon(on ? 'eye' : 'off', 15) + label;
      toggle.dataset.layer = key;
      toggle.setAttribute('aria-pressed', String(on));
      toggle.setAttribute('aria-label', toggle.title);
      toggle.onclick = switchLayer;
      const track = el('div', 'clips');
      track.dataset.lane = key;
      if (key === 'details') track.title = '点击空白位置添加神态';
      track.onclick = (e) => {
        if (e.target !== track) return;
        const box = track.getBoundingClientRect();
        ops.go((session.audio.duration * (e.clientX - box.left)) / box.width);
        if (key === 'details') ops.detail.reveal();
      };
      for (const [i, s] of clips.entries()) {
        const title = s.label || angles[s.kind];
        const tile = button('laneMark', title, prettyTime(s.time) + ' · ' + title);
        tile.dataset.mark = key;
        tile.setAttribute('aria-label', tile.title);
        tile.style.left = (100 * s.time) / session.audio.duration + '%';
        tile.style.width = (100 * (s.until - s.time)) / session.audio.duration + '%';
        tile.onclick = () => {
          if (key === 'details') return ops.detail.reveal(i);
          ops.go(s.time);
          ops.panel();
          if (key === 'camera' && shots[i]) shots[i].scrollIntoView({ block: 'nearest' });
        };
        track.append(tile);
      }
      toggle.title += ' · ' + (on ? clips.length + ' 段' : '已关闭');
      row.append(toggle, track);
      root.append(row);
    }
    const marks = d ? summaries(d) : [];
    if (marks.length)
      extra('face', '表情', '#9a4e64', d.expressions && session.settings.mood === 'auto', marks, face);
    const cues = phrases(session, d);
    // Reserve this lane even on a take nobody has planned yet. Enabling
    // the first beat must not change the camera framing above the timeline.
    extra(
      'details',
      '神态',
      '#347c68',
      !!session.acting?.enabled,
      cues.map((b, i) => ({
        time: b.at,
        until: Math.min(cues[i + 1]?.at ?? session.audio.duration, b.at + b.stay + 0.395),
        label: feelings[b.kind],
      })),
      ops.detail.toggle
    );
    if (d)
      extra('camera', '机位', '#276576', enabled(), d.shots, () =>
        camera(enabled() ? 'still' : d.camera === 'still' ? 'story' : d.camera)
      );
  }
  function connect() {
    for (const [key, label] of Object.entries(angles)) $('anglePick').add(new Option(label, key));
    for (const b of document.querySelectorAll('[data-style]')) b.onclick = () => restyle(b.dataset.style);
    for (const b of document.querySelectorAll('[data-camera]')) b.onclick = () => camera(b.dataset.camera);
    $('splitShot').onclick = () => setShot(here(), $('anglePick').value === 'forward' ? 'master' : 'forward');
    $('dropShot').onclick = () => setShot(here(), null);
    $('anglePick').onchange = () =>
      setShot(
        session.direction.shots[indexAt(session.direction.shots, here(), 'time')].time,
        $('anglePick').value
      );
    $('faceToggle').onclick = face;
    $('undoPlan').onclick = ops.undo;
    $('autoNow').onclick = ops.relisten;
    $('toDirector').onclick = ops.panel;
    $('currentPhrase').onclick = () => {
      if (word >= 0) {
        rows[word]?.scrollIntoView({ block: 'nearest' });
        rows[word]?.querySelector('.lineText')?.focus({ preventScroll: true });
      }
    };
  }
  return { connect, tracks, draw, tick, camera };
}
