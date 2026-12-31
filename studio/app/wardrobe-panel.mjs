import { icon } from './icons.mjs';
import {
  outfits,
  outfitIds,
  outfitAt,
  insertCostume,
  retimeCostume,
  costumeClips,
  wardrobeFrom,
} from '../../engine/media/wardrobe.mjs';

const $ = (key) => document.getElementById(key);
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const showTime = (t) => {
  const ticks = Math.round(t * 100);
  return (
    String(Math.floor(ticks / 6000)).padStart(2, '0') + ':' + ((ticks % 6000) / 100).toFixed(2).padStart(5, '0')
  );
};
function button(label) {
  const b = document.createElement('button');
  b.title = label;
  b.setAttribute('aria-label', label);
  return b;
}

export function wardrobePanel(session, ops) {
  const grid = $('lookGrid'),
    list = $('lookList');
  const current = () => outfitAt(session.wardrobe, ops.time());
  const change = (next, tryOn = false) => ops.change(wardrobeFrom(next, session.audio.duration), tryOn);
  let clips = [],
    last = -1,
    selected = '';
  function pin(id = current()) {
    const track = session.wardrobe;
    if (!track.follow && track.fixed === id) return;
    const changes = track.changes.length ? track.changes : [{ time: 0, id: track.fixed }];
    change({ fixed: id, follow: false, changes }, true);
  }
  function follow() {
    if (!session.wardrobe.changes.length) return;
    change({ ...session.wardrobe, follow: true }, true);
  }
  function connect() {
    for (const id of outfitIds) {
      const label = outfits[id].name;
      const card = button('试穿' + label);
      card.dataset.outfit = id;
      const im = document.createElement('img');
      im.alt = '';
      im.dataset.thumb = 'look:' + id;
      const name = document.createElement('b');
      name.textContent = label;
      card.innerHTML = icon('check', 17);
      card.append(im, name);
      card.onclick = () => pin(id);
      grid.append(card);
    }
    $('pinLook').onclick = () => pin();
    $('followLooks').onclick = follow;
    $('wearHere').onclick = () => {
      const t = ops.time();
      const id = outfitAt(session.wardrobe, t);
      change(insertCostume(session.wardrobe, t, id, session.audio.duration), true);
      ops.toast(showTime(t) + ' 开始渐变到' + outfits[id].name + '，后面的换装点保留。');
    };
    $('undoLook').onclick = ops.undo;
  }
  function tick(t) {
    const id = outfitAt(session.wardrobe, t);
    if (selected !== id) {
      selected = id;
      for (const b of grid.children) pressed(b, b.dataset.outfit === id);
      $('wearNow').textContent = outfits[id].name;
    }
    const i = session.wardrobe.follow ? clips.findLastIndex((c) => t >= c.time) : -1;
    if (i === last) return;
    last = i;
    for (const [index, row] of Array.from(list.children).entries())
      row.setAttribute('aria-current', String(index === i));
    for (const [index, b] of document.querySelectorAll('[data-mark="wardrobe"]').entries())
      b.setAttribute('aria-current', String(index === i));
  }
  function jump(c) {
    if (!session.wardrobe.follow) follow();
    ops.go(c.time);
    ops.open();
  }
  function draw(canUndo) {
    const track = session.wardrobe;
    list.replaceChildren();
    clips = costumeClips(track, session.audio.duration);
    $('undoLook').disabled = !canUndo;
    $('followLooks').disabled = !track.changes.length;
    pressed($('followLooks'), track.follow);
    pressed($('pinLook'), !track.follow);
    $('wearHere').disabled = track.follow;
    $('wearHint').textContent = track.follow
      ? '从换装点开始，衣服会从上往下渐变。点任意一套可边播边试穿。'
      : '当前服装已固定。点「从这里换上」可在此处开始渐变，保留后面的换装点。';
    for (const [i, c] of clips.entries()) {
      const row = document.createElement('div');
      row.style.setProperty('--dye', outfits[c.id].tint);
      const title = showTime(c.time) + ' · ' + outfits[c.id].name;
      const time = button('定位到 ' + title);
      time.textContent = showTime(c.time);
      time.onclick = () => jump(c);
      const pick = document.createElement('select');
      pick.setAttribute('aria-label', '更换 ' + title);
      for (const id of outfitIds) pick.add(new Option(outfits[id].name, id));
      pick.value = c.id;
      pick.onchange = () => {
        change(insertCostume(track, c.time, pick.value, session.audio.duration));
        if (!ops.playing()) ops.go(c.time);
      };
      const remove = button(i ? '移除换装 ' + title : '开场服装');
      remove.innerHTML = icon('close', 15);
      remove.disabled = i === 0;
      remove.onclick = () => change({ ...track, changes: track.changes.filter((_, j) => i !== j) });
      row.append(time, pick, remove);
      list.append(row);
    }
    last = -2;
    selected = '';
    tick(ops.time());
  }
  function movable(tile, strip, index, c, track) {
    const duration = session.audio.duration;
    const before = strip.lastElementChild;
    let pointer = null;
    const left = (time) => (100 * time) / duration + '%';
    const commit = (next) => {
      if (next === track) return;
      const at = next.changes[index].time;
      change(next);
      ops.go(at);
      ops.open();
      document.querySelectorAll('[data-mark=wardrobe]')[index]?.focus({ preventScroll: true });
    };
    tile.title += ' · 左右拖动换装点';
    tile.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      commit(
        retimeCostume(
          track,
          index,
          c.time + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.5 : 0.1),
          duration
        )
      );
    };
    tile.onpointerdown = (e) => {
      if (e.button !== 0 || pointer) return;
      tile.setPointerCapture(e.pointerId);
      pointer = { id: e.pointerId, x: e.clientX, width: strip.getBoundingClientRect().width, preview: track };
    };
    tile.onpointermove = (e) => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const dx = e.clientX - pointer.x;
      if (!pointer.drag && Math.abs(dx) < 4) return;
      if (!pointer.drag) ops.go(c.time);
      pointer.drag = true;
      pointer.preview = retimeCostume(track, index, c.time + (dx * duration) / pointer.width, duration);
      const time = pointer.preview.changes[index].time;
      before.style.width = left(time - track.changes[index - 1].time);
      tile.style.left = left(time);
      tile.style.width = left(c.until - time);
      tile.textContent = showTime(time);
      tile.classList.add('movingCut');
    };
    function end(cancel) {
      if (!pointer) return;
      const { preview, drag } = pointer;
      pointer = null;
      if (!drag) return;
      tile.classList.remove('movingCut');
      before.style.width = left(c.time - track.changes[index - 1].time);
      tile.style.left = left(c.time);
      tile.style.width = left(c.until - c.time);
      tile.textContent = c.label;
      if (!cancel) commit(preview);
    }
    tile.onpointerup = () => end(false);
    tile.onpointercancel = tile.onlostpointercapture = () => end(true);
  }
  function tracks(root) {
    const track = session.wardrobe;
    if (!track.changes.length) return;
    const row = document.createElement('div');
    row.className = 'lane lookLane' + (track.follow ? '' : ' muted');
    row.style.setProperty('--c', '#925534');
    const control = button(track.follow ? '固定当前服装' : '恢复随时间线换装');
    control.className = 'laneSwitch';
    control.dataset.layer = 'wardrobe';
    control.innerHTML = icon(track.follow ? 'eye' : 'off', 15) + '换装';
    pressed(control, track.follow);
    control.onclick = () => (track.follow ? pin() : follow());
    const strip = document.createElement('div');
    strip.className = 'clips';
    strip.dataset.lane = 'wardrobe';
    for (const [i, c] of costumeClips(track, session.audio.duration).entries()) {
      const tile = button(showTime(c.time) + ' · ' + outfits[c.id].name);
      tile.style.setProperty('--c', outfits[c.id].tint);
      tile.className = 'laneMark';
      tile.dataset.mark = 'wardrobe';
      tile.style.left = (100 * c.time) / session.audio.duration + '%';
      tile.style.width = (100 * (c.until - c.time)) / session.audio.duration + '%';
      tile.textContent = c.label;
      tile.onclick = () => jump(c);
      if (i) movable(tile, strip, i, c, track);
      strip.append(tile);
    }
    control.title += ' · ' + (track.follow ? track.changes.length + ' 段' : '已固定');
    row.append(control, strip);
    root.append(row);
    last = -2;
    tick(ops.time());
  }
  return { connect, draw, tick, tracks };
}
