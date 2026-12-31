import { channels, natural, feelings, phrases } from '../../engine/motion/presence.mjs';
import { prettyTime } from '../../engine/media/session.mjs';
import { clamp } from '../../engine/motion/shape.mjs';
const $ = (id) => document.getElementById(id);
const row = (tag, cls, text) => {
  const b = document.createElement(tag);
  b.className = cls;
  if (text != null) b.textContent = text;
  return b;
};
export function details(s, ops) {
  let nearest = -1;
  const beats = () => phrases(s, s.direction);
  const before = () => s.acting || { ...natural(), enabled: false };
  const put = (patch) => ops.change({ acting: { ...before(), ...patch } });
  const toggle = () => put({ enabled: !before().enabled });
  function tick(t, force = false) {
    if (!$('detailCard')) return;
    if (!s.audio) return;
    const list = beats();
    // Focus the nearest landmark. Keep the user's current selection while
    // they are choosing an alternative in the editor.
    let lo = 0,
      hi = list.length;
    while (lo < hi) {
      const j = (hi + lo) >> 1;
      if (list[j].at <= t + 0.079) lo = j + 1;
      else hi = j;
    }
    const index = lo - 1,
      b = list[index];
    const id = b && t <= b.at + b.stay + 0.39 ? index : -1;
    if (force || id !== nearest) {
      nearest = id;
      $('beatStatus').textContent = id === -1 ? '在此添加' : feelings[b.kind] + ' · ' + prettyTime(b.at);
      $('beatRemove').disabled = id === -1;
      $('beatSet').textContent = id === -1 ? '添加' : '替换';
      $('beatKind').value = id === -1 ? 'invite' : b.kind;
      $('beatSide').value = String(id === -1 ? 1 : b.side);
      $('beatStay').value = String(id === -1 ? 0.32 : b.stay);
      $('beatDuration').textContent = Number($('beatStay').value).toFixed(2) + ' 秒';
    }
  }
  function edit(remove) {
    const arr = beats().map((v) => ({ ...v }));
    const old = nearest === -1 ? null : arr.splice(nearest, 1)[0];
    if (!old && remove) return;
    const at = old?.at ?? clamp(Math.round(ops.time() * 1000) / 1000, 0, s.audio.duration - 0.001);
    if (!remove)
      arr.push({
        kind: $('beatKind').value,
        at,
        side: Number($('beatSide').value),
        gain: old?.gain ?? 1,
        stay: Number($('beatStay').value),
      });
    put({ enabled: true, beats: arr.sort((a, b) => a.at - b.at) });
    ops.go(at);
  }
  function sync() {
    const v = before();
    $('detailPower').setAttribute('aria-pressed', String(v.enabled));
    $('detailPower').textContent = v.enabled ? '已开启' : '已关闭';
    $('detailSliders').classList.toggle('inactive', !v.enabled);
    for (const k in channels) {
      $('detail-' + k).value = String(v[k]);
      $('level-' + k).textContent = Math.round(v[k] * 100) + '%';
    }
    $('beatEditor').hidden = !s.audio;
    tick(ops.time(), true);
  }
  function init() {
    for (const [k, name] of Object.entries(channels)) {
      const group = row('div', 'range');
      const label = row('label', '', name),
        output = row('output', '');
      output.id = 'level-' + k;
      label.htmlFor = 'detail-' + k;
      const input = row('input', '');
      input.type = 'range';
      input.id = label.htmlFor;
      input.min = '0';
      input.max = '1';
      input.step = '.01';
      let editing = false;
      input.oninput = () => {
        const enabled = !!s.acting?.enabled;
        if (!editing) ops.snapshot();
        editing = true;
        s.acting = { ...before(), enabled: true, [k]: Number(input.value) };
        if (!enabled) ops.tracks();
        sync();
        ops.dirty();
      };
      input.onchange = input.onblur = () => {
        editing = false;
      };
      label.append(output);
      group.append(label, input);
      $('detailSliders').append(group);
    }
    for (const [key, label] of Object.entries(feelings)) $('beatKind').add(new Option(label, key));
    $('beatStay').oninput = () => ($('beatDuration').textContent = Number($('beatStay').value).toFixed(2) + ' 秒');
    $('beatSet').onclick = () => edit(false);
    $('beatRemove').onclick = () => edit(true);
    $('detailPower').onclick = toggle;
    $('detailReset').onclick = () => put(natural());
  }
  function reveal(idx) {
    const b = idx === undefined ? null : beats()[idx];
    ops.open();
    if (b) ops.go(b.at);
    $('beatEditor').open = true;
    tick(ops.time(), true);
    $('beatEditor').scrollIntoView({ block: 'nearest' });
  }
  return { sync, init, tick, reveal, toggle };
}
