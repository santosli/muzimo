import { lane, lanes, byTime } from '../../engine/motion/layers.mjs';
import { gestures, gestureLength } from '../../engine/motion/motion.mjs';
import { clamp } from '../../engine/motion/shape.mjs';
import { icon } from './icons.mjs';

// A manual edit must never shift the voice or erase an adjacent cue.
// Snap to either neighbour when an edge comes within 45 milliseconds.
export function moved(cues, index, at, duration) {
  const cue = cues[index],
    len = gestureLength(cue.name);
  let lo = 0,
    hi = duration - len;
  for (const other of cues) {
    if (other === cue || lane(other.name) !== lane(cue.name)) continue;
    if (other.time < cue.time) lo = Math.max(lo, other.time + gestureLength(other.name));
    else hi = Math.min(hi, other.time - len);
  }
  if (hi < lo - 0.00001) return cues;
  const time = at - lo < 0.045 ? lo : hi - at < 0.045 ? hi : clamp(Math.round(at * 1000) / 1000, lo, hi);
  return cues.map((c) => (c === cue ? { ...c, time, ...(c.auto ? { auto: false } : {}) } : c)).sort(byTime);
}

export function editor(root, session, commands) {
  const button = (name, title, html) => {
    const b = document.createElement('button');
    b.className = name;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = html;
    return b;
  };
  const show = (t) => root.style.setProperty('--at', 100 * clamp(t / session.audio.duration) + '%');
  const resize = () => {
    if (root.hidden) return;
    const range = document.getElementById('scrubber').getBoundingClientRect();
    const area = root.getBoundingClientRect();
    root.style.setProperty('--start', Math.max(0, range.left - area.left) + 'px');
    root.style.setProperty('--finish', Math.max(0, area.right - range.right) + 'px');
    // In long takes a word may occupy just a few pixels. Use a compact
    // mark and keep the full label on focus/hover and in the cue list.
    for (const tile of root.querySelectorAll('.piece,.laneMark')) {
      const width = (range.width * parseFloat(tile.style.width)) / 100;
      tile.classList.toggle('compactMark', width < 6 + tile.textContent.length * 11);
    }
  };
  function draw() {
    root.replaceChildren();
    const len = session.audio.duration;
    for (const [key, layer] of lanes.entries()) {
      const row = document.createElement('div');
      row.className = 'lane';
      row.style.setProperty('--c', layer.color);
      const track = document.createElement('div');
      track.className = 'clips';
      track.dataset.lane = layer.name;
      const disabled = session.muted[key];
      row.classList.toggle('muted', disabled);
      const toggle = button(
        'laneSwitch',
        (disabled ? '启用' : '关闭') + layer.title + '层',
        icon(disabled ? 'off' : 'eye', 15) + layer.title
      );
      toggle.dataset.layer = layer.name;
      toggle.setAttribute('aria-pressed', String(!disabled));
      toggle.onclick = () => {
        commands.toggle(key);
        root.querySelector('[data-layer="' + layer.name + '"]').focus({ preventScroll: true });
      };
      const fromPoint = (clientX) => {
        const rect = track.getBoundingClientRect();
        return clamp((clientX - rect.left) / rect.width) * len;
      };
      track.onpointerdown = (e) => {
        if (e.target === track) commands.seek(fromPoint(e.clientX));
      };
      let count = 0;
      for (const [i, cue] of session.cues.entries()) {
        if (lane(cue.name) !== key) continue;
        count++;
        const label = gestures[cue.name][0];
        const c = button('piece', label + ' · ' + cue.time.toFixed(2) + ' 秒，拖动调整起点', label);
        c.dataset.clip = cue.name;
        c.dataset.index = i;
        c.style.left = (100 * cue.time) / len + '%';
        c.style.width = (100 * Math.min(gestureLength(cue.name), len - cue.time)) / len + '%';
        let pointer = null;
        function commit(t) {
          const next = moved(session.cues, i, t, len);
          const entry = next.find((c) => c.name === cue.name && !session.cues.includes(c));
          if (!entry || entry.time === cue.time) return;
          commands.move(next, entry.time);
          root.querySelector('[data-index="' + next.indexOf(entry) + '"]')?.focus({ preventScroll: true });
        }
        c.onpointerdown = (e) => {
          if (pointer || e.button !== 0) return;
          c.setPointerCapture(e.pointerId);
          pointer = { x: e.clientX, at: cue.time, drag: false, id: e.pointerId };
          commands.seek(cue.time);
        };
        c.onpointermove = (e) => {
          if (!pointer || pointer.id !== e.pointerId) return;
          const delta = e.clientX - pointer.x;
          if (!pointer.drag && Math.abs(delta) < 3) return;
          pointer.drag = true;
          const at = cue.time + (delta * len) / track.getBoundingClientRect().width;
          const list = moved(session.cues, i, at, len);
          pointer.at = list.find((x) => !session.cues.includes(x))?.time ?? cue.time;
          c.style.left = (100 * pointer.at) / len + '%';
          c.textContent = pointer.at.toFixed(2);
          c.classList.add('dragging');
          show(pointer.at);
        };
        const end = (cancel = false) => {
          if (!pointer) return;
          const drag = pointer;
          pointer = null;
          c.textContent = label;
          c.classList.remove('dragging');
          c.style.left = (100 * cue.time) / len + '%';
          if (drag.drag && !cancel && drag.at !== cue.time) commit(drag.at);
          else if (!drag.drag && !cancel) commands.play(cue.time);
          else commands.seek(cue.time);
        };
        c.onpointerup = () => end();
        c.onpointercancel = () => end(true);
        c.onlostpointercapture = () => end(true);
        c.onclick = (e) => {
          if (e.detail === 0) commands.play(cue.time);
        };
        c.onkeydown = (e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            commands.remove(i);
            return;
          }
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          commit(cue.time + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.5 : 0.1));
        };
        track.append(c);
      }
      toggle.title += ' · ' + (disabled ? '已关闭' : count + ' 段');
      row.append(toggle, track);
      root.append(row);
    }
    commands.extra?.(root);
    resize();
  }
  return { draw, show, resize };
}
