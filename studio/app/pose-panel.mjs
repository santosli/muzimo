import { Vector3, Plane, Raycaster } from 'three';
import { targets, bounds, spanKeys, putPin, validPin, mirrorPin } from '../../engine/motion/pose-keys.mjs';
import { clamp, DEG } from '../../engine/motion/shape.mjs';

const $ = (id) => document.getElementById(id);
const fmt = (t) => t.toFixed(2) + ' s';
const toggle = (b, on) => b.setAttribute('aria-pressed', String(!!on));
const button = (text, click, title = '') => {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = click;
  b.title = title || text;
  b.type = 'button';
  return b;
};
function range(root, label, min, max, step, initial, onValue, start, end) {
  const row = document.createElement('label');
  row.className = 'pose-slider';
  const caption = document.createElement('span');
  caption.textContent = label;
  const input = document.createElement('input'),
    val = document.createElement('output');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = initial;
  input.setAttribute('aria-label', label);
  val.value = Number(initial).toFixed(step < 1 ? 2 : 0);
  let changing = false;
  input.oninput = () => {
    if (!changing) {
      start?.();
      changing = true;
    }
    val.value = input.value;
    onValue(+input.value);
  };
  const done = () => {
    if (changing) {
      changing = false;
      end?.();
    }
  };
  input.onchange = done;
  input.onblur = done;
  row.append(caption, input, val);
  root.append(row);
  return {
    input,
    val,
    update(x) {
      if (input !== document.activeElement && !changing) {
        input.value = x;
        val.value = (+input.value).toFixed(step < 1 ? 2 : 0);
      }
    },
  };
}
const point = (node) => node.getWorldPosition(new Vector3());
const deg = (q) => Math.round((2 * Math.acos(clamp(Math.abs(q.w)))) / DEG);
const labels = (name) =>
  name.startsWith('Wrist')
    ? ['左右', '高度', '纵深', '肘朝向', '转腕']
    : name.startsWith('Ankle')
      ? ['左右', '高度', '纵深', '踮脚', '脚尖朝向']
      : name === 'Hips'
        ? ['左右', '下沉', '前后', '转髋', '侧倾']
        : name.startsWith('Shoulder')
          ? ['左右', '耸肩', '前伸', '前转', '侧抬']
          : ['转向', '俯仰', '侧倾', '左右', '前伸'];
const isPin = (n) => /^(Ankle|Wrist)/.test(n);

export function posePanel({
  canvas,
  studio,
  session: s,
  clock,
  seek,
  snapshot,
  refresh,
  dirty,
  undo,
  stop,
  toast,
  changeTab,
}) {
  const nav = button('调姿', () => changeTab('directorRig'));
  nav.dataset.panel = 'directorRig';
  $('tabs').insertBefore(nav, document.querySelector('[data-panel=looks]'));
  const host = document.createElement('section');
  host.id = 'directorRig';
  host.className = 'panel';
  host.hidden = true;
  host.innerHTML = `
    <div class="subhead"><h2>身体控制</h2><button class="link" id="poseUndo">撤回</button></div>
    <div class="rigbar"><button id="armature" class="tool">拖动骨骼</button><button id="rigPlanes" class="tool">正侧视图</button></div>
    <p class="hint">打开骨架，拖动画面里的圆点。左右手和脚按空间定位，空白处拖动可旋转视角。</p>
    <div id="motionGain"></div>
    <label class="puppetCheck"><input type="checkbox" id="deskPin">打字时双手锁定桌面</label>
    <hr>
    <div id="keyHead" class="subhead"><h2>关节</h2><output id="jointStatus"></output></div>
    <div id="joints" class="puppetButtons"></div>
    <div id="dials"></div>
    <label class="puppetCheck"><input type="checkbox" id="keepPin">保持到下一关键帧</label>
    <div class="rigbar"><button id="addPin" class="primary">定格关节</button><button id="dropPin" class="tool">解除固定</button></div>
    <div class="rigbar small"><button id="twinPin">镜像到另一侧</button><button id="copyPin">复制姿势</button><button id="pastePin">粘贴</button></div>
    <div class="subhead"><h2>姿势关键帧</h2><span id="poseCount" class="cap"></span></div>
    <div id="pinList"></div>
    <hr>
    <div class="subhead"><h2>我的姿势</h2><button id="storePose" class="link">保存当前姿势</button></div>
    <p class="hint">和当前作品一起保存。点选姿势放到当前时间。</p>
    <div id="poseBook"></div>
  `;
  $('scroll').append(host);
  // Each look is a figure of its own, so ask for the bones of the one on stage.
  const known = new WeakMap();
  function bones() {
    const { root } = studio.model;
    if (known.has(root)) return known.get(root);
    const scene = new Map(), mass = [];
    root.traverse((o) => {
      if (!o.isBone) return;
      scene.set(o.name, o);
      const weight = { Head: 24, Hips: 21, Chest: 22, Thoracic: 6 }[o.name] || (/Knee/.test(o.name) ? 5 : /Elbow|Wrist|Ankle/.test(o.name) ? 2 : 0);
      if (weight) mass.push([o, weight]);
    });
    known.set(root, { scene, mass });
    return known.get(root);
  }
  const center = () => {
    const v = new Vector3();
    let w = 0;
    for (const [obj, a] of bones().mass) {
      v.addScaledVector(point(obj), a);
      w += a;
    }
    return v.divideScalar(w);
  };
  const boneOn = () => $('rigSwitch').checked;
  let active = 'Wrist_R',
    copy = null,
    axes = false,
    drag = null,
    sliders = [],
    last = '',
    poseMemo = null,
    rememberHold = false;
  let hot = [],
    trail = [],
    prevTime = -1;
  const write = () => {
    refresh();
    dirty();
    sync();
  };
  const now = () => Math.round(clock() * 1000) / 1000;
  const projection = (pt) => {
    const v = pt.clone().project(studio.camera);
    return [(v.x + 1) * 0.5 * canvas.width, (1 - v.y) * 0.5 * canvas.height];
  };
  function value(n, t = now()) {
    const pin = spanKeys(s.view.pins, t)[n];
    if (pin) return pin.v.slice();
    if (isPin(n)) {
      const coords = point(bones().scene.get(n)).toArray();
      return validPin(n, [...coords, 0, n === 'Ankle_L' ? 13 : n === 'Ankle_R' ? -13 : 0]);
    }
    return [0, 0, 0, 0, 0];
  }
  function commit(n, v, off = false, hold = $('keepPin').checked) {
    s.view.pins = putPin(s.view.pins, { node: n, t: now(), v, hold, off });
    dirty();
  }
  function edit(fn) {
    const t = now();
    stop();
    seek(t);
    snapshot();
    fn();
    write();
  }
  function atNode(n) {
    active = n;
    for (const b of $('joints').children) toggle(b, b.dataset.joint === n);
    $('dials').replaceChildren();
    const values = value(n);
    sliders = labels(n).map((label, i) => {
      const [lo, hi] = bounds(n)[i];
      const v = range(
        $('dials'),
        label,
        lo,
        hi,
        1,
        values[i],
        (x) => {
          const a = value(n);
          a[i] = x;
          commit(n, a);
        },
        () => {
          stop();
          seek(now());
          snapshot();
        },
        write
      );
      v.input.dataset.axis = i;
      return v;
    });
    $('twinPin').textContent = /_/.test(n) ? '镜像到另一侧' : '镜像关节';
    trail = [];
    last = '';
    dirty();
  }
  const gain = range(
    $('motionGain'),
    '身体联动',
    0,
    1.4,
    0.01,
    0.75,
    (x) => {
      s.view.drive = x;
      dirty();
    },
    snapshot,
    write
  );
  $('deskPin').onchange = () => {
    snapshot();
    s.view.lockDesk = $('deskPin').checked;
    write();
  };
  $('armature').onclick = () => {
    $('rig').click();
    sync();
  };
  $('rigPlanes').onclick = () => {
    if (!boneOn()) $('rig').click();
    axes = !axes;
    toggle($('rigPlanes'), axes);
    dirty();
  };
  $('poseUndo').onclick = undo;
  for (const [key, label] of Object.entries(targets)) {
    const b = button(label, () => atNode(key));
    b.dataset.joint = key;
    $('joints').append(b);
  }
  $('keepPin').onchange = () => {
    rememberHold = $('keepPin').checked;
    const same = s.view.pins?.find((k) => k.node === active && Math.abs(k.t - now()) < 0.035);
    if (same && !same.off) edit(() => commit(active, same.v, false, rememberHold));
  };
  $('addPin').onclick = () => edit(() => commit(active, value(active)));
  $('dropPin').onclick = () => edit(() => commit(active, value(active), true, false));
  $('twinPin').onclick = () =>
    edit(() => {
      const twin = mirrorPin(active, value(active));
      commit(twin.node, twin.v);
      atNode(twin.node);
    });
  function capture() {
    const t = now();
    const viewKeys = spanKeys(s.view.pins, t);
    return Object.keys(targets)
      .filter((n) => isPin(n) || viewKeys[n] || n === active)
      .map((node) => ({ node, t: 0, v: value(node, t), hold: false, off: false }));
  }
  const paste = (rows) =>
    edit(() => {
      for (const k of rows) commit(k.node, k.v);
    });
  $('copyPin').onclick = () => {
    copy = capture();
    $('pastePin').disabled = false;
    toast('已复制姿势，移动播放头后可粘贴。');
  };
  $('pastePin').disabled = true;
  $('pastePin').onclick = () => copy && paste(copy);
  $('storePose').onclick = () => {
    if ((s.view.book?.length || 0) >= 12) return toast('本项目已保存 12 个姿势。');
    edit(() => {
      s.view.book = [...(s.view.book || []), capture()];
    });
  };
  function row(list, label, action, del) {
    const line = document.createElement('div');
    const remove = button('×', del, '移除 ' + label);
    remove.setAttribute('aria-label', remove.title);
    line.append(button(label, action), remove);
    list.append(line);
  }
  function keyList() {
    if (poseMemo === s.view.pins && $('poseBook')._book === s.view.book) return;
    poseMemo = s.view.pins;
    $('poseBook')._book = s.view.book;
    $('poseBook').replaceChildren();
    $('pinList').replaceChildren();
    $('poseCount').textContent = (poseMemo?.length || 0) + ' 帧';
    for (const [i, k] of (poseMemo || []).entries()) {
      row(
        $('pinList'),
        fmt(k.t) + ' · ' + targets[k.node] + (k.off ? ' · 释放' : k.hold ? ' · 保持' : ''),
        () => {
          seek(k.t);
          atNode(k.node);
        },
        () =>
          edit(() => {
            s.view.pins = s.view.pins.filter((_, j) => i !== j);
          })
      );
    }
    for (const [i, entries] of (s.view.book || []).entries())
      row(
        $('poseBook'),
        '姿势 ' + (i + 1) + ' · ' + entries.length + ' 个关节',
        () => paste(entries),
        () =>
          edit(() => {
            s.view.book = s.view.book.filter((_, j) => j !== i);
          })
      );
  }
  function sync() {
    if (!s.audio) return;
    $('armature').textContent = boneOn() ? '退出骨架' : '拖动骨骼';
    toggle($('armature'), boneOn());
    toggle($('rigPlanes'), axes && boneOn());
    $('deskPin').checked = s.view.lockDesk !== false;
    gain.update(s.view.drive ?? 0.75);
    keyList();
    last = '';
  }
  function newFrame(t) {
    if (host.hidden) return;
    const tag = [t, active, boneOn()].join('|');
    if (last === tag) return;
    last = tag;
    $('armature').textContent = boneOn() ? '退出骨架' : '拖动骨骼';
    toggle($('armature'), boneOn());
    const val = value(active, t);
    sliders.forEach((d, i) => d.update(val[i]));
    const row = s.view.pins?.find((k) => k.node === active && Math.abs(k.t - t) < 0.035);
    if (row) $('keepPin').checked = row.hold;
    else $('keepPin').checked = rememberHold;
    const q = deg(bones().scene.get(active).quaternion);
    $('jointStatus').textContent = targets[active] + ' · ' + q + '° · ' + fmt(t);
  }
  function overlay(t) {
    newFrame(t);
    hot = [];
    if (!boneOn()) return;
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    const scale = w / Math.max(canvas.clientWidth, 1),
      radius = 6 * scale;
    const ink = '#302138';
    ctx.save();
    function line(a, b, color, thick = 1.5) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thick * scale;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
    function dot([x, y], r, fill, stroke) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.45 * scale;
      ctx.fill();
      ctx.stroke();
    }
    if (t < prevTime || t > prevTime + 0.23) trail = [];
    if (t > prevTime + 0.018 || t < prevTime) {
      trail.push(point(bones().scene.get(active)));
      trail = trail.slice(-38);
    }
    prevTime = t;
    const path = trail.map(projection);
    for (let i = 1; i < path.length; i++)
      line(path[i - 1], path[i], 'rgba(235,113,36,' + i / path.length + ')', 2);
    const com = center(),
      balance = projection(com),
      floor = projection(new Vector3(com.x, 0, com.z));
    ctx.setLineDash([scale * 4, scale * 4]);
    line(balance, floor, '#18535da3', 1.1);
    ctx.setLineDash([]);
    dot(balance, 4.4 * scale, '#f7d590', '#624934');
    const pins = spanKeys(s.view.pins, t);
    for (const name of Object.keys(targets)) {
      const p = point(bones().scene.get(name)),
        xy = projection(p);
      const chosen = name === active;
      hot.push({ p, xy, name });
      dot(
        xy,
        radius * (chosen ? 1.36 : 1),
        chosen ? '#643683' : pins[name] ? '#e79b59' : '#fffef5',
        chosen ? '#fff' : ink
      );
      if (chosen) {
        ctx.beginPath();
        ctx.arc(...xy, 21 * scale, -2.45, 0.73);
        ctx.strokeStyle = '#643683bc';
        ctx.lineWidth = 2.15 * scale;
        ctx.stroke();
        ctx.font = '600 ' + 12 * scale + 'px -apple-system, sans-serif';
        const label = targets[name] + '  ' + deg(bones().scene.get(name).quaternion) + '°';
        const l = ctx.measureText(label).width + 16 * scale;
        const x = clamp(xy[0] + 26 * scale, 3, w - l - 4),
          y = clamp(xy[1] - 12 * scale, 3, h - 25 * scale);
        ctx.beginPath();
        ctx.roundRect(x, y, l, 24 * scale, 6 * scale);
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x + 8 * scale, y + 16 * scale);
      }
      if (pins[name] && name.startsWith('Wrist')) {
        const wanted = projection(new Vector3(...pins[name].v.slice(0, 3)));
        if (Math.hypot(xy[0] - wanted[0], xy[1] - wanted[1]) > 4 * scale) {
          line(xy, wanted, '#c24b32');
          dot(wanted, 4 * scale, 'transparent', '#c24b32');
        }
      }
    }
    if (axes) {
      const a = Math.min(w * 0.18, h * 0.196, 116 * scale),
        b = a * 1.48;
      for (const j of [0, 1]) {
        const x = w - a - 12 * scale,
          y = h - (2 - j) * (b + 7 * scale) - 52 * scale;
        ctx.fillStyle = '#281d32d9';
        ctx.beginPath();
        ctx.roundRect(x, y, a, b, 9 * scale);
        ctx.fill();
        const v = (obj) => {
          const p = point(obj);
          return [
            x + a / 2 + ((j ? p.z - studio.model.hips.position.z : p.x) * a) / 640,
            y + b - 9 * scale - (p.y * (b - 24 * scale)) / 843,
          ];
        };
        for (const obj of bones().scene.values())
          if (obj.parent?.isBone)
            line(v(obj.parent), v(obj), obj.name.endsWith('_L') ? '#ffb893' : '#a2e1d8', 1.6);
        for (const obj of bones().scene.values()) dot(v(obj), 1.6 * scale, '#fff', '#ffffff3a');
        ctx.font = '500 ' + 10 * scale + 'px -apple-system,sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(j ? '侧视' : '正视', x + 8 * scale, y + 13 * scale);
      }
    }
    ctx.restore();
  }
  const map = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * canvas.width) / r.width, ((e.clientY - r.top) * canvas.height) / r.height];
  };
  const ray = new Raycaster();
  function hitPlane(e, plane) {
    const [x, y] = map(e);
    ray.setFromCamera({ x: (x / canvas.width) * 2 - 1, y: 1 - (y / canvas.height) * 2 }, studio.camera);
    return ray.ray.intersectPlane(plane, new Vector3());
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!boneOn() || e.button !== 0 || e.shiftKey || drag) return;
      const [x, y] = map(e);
      let best = (15 * canvas.width) / canvas.clientWidth,
        item = null;
      for (const v of hot) {
        const d = Math.hypot(v.xy[0] - x, v.xy[1] - y);
        if (d < best) {
          best = d;
          item = v;
        }
      }
      if (!item) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      stop();
      seek(now());
      changeTab('directorRig');
      atNode(item.name);
      const plane = new Plane().setFromNormalAndCoplanarPoint(
        studio.camera.getWorldDirection(new Vector3()),
        item.p
      );
      drag = { plane, at: hitPlane(e, plane), id: e.pointerId, v: value(item.name), saved: false };
    },
    true
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopImmediatePropagation();
      const here = hitPlane(e, drag.plane);
      if (!here || !drag.at) return;
      const d = here.sub(drag.at);
      if (!drag.saved) {
        if (d.length() < 0.6) return;
        snapshot();
        drag.saved = true;
      }
      const v = drag.v.slice();
      if (active === 'Head' || active === 'Chest') {
        v[0] += d.x * 0.27;
        v[1] -= d.y * 0.21;
      } else {
        v[0] += d.x;
        v[1] += d.y;
        v[2] += d.z;
      }
      commit(active, validPin(active, v));
      last = '';
    },
    true
  );
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(
      evt,
      (e) => {
        if (drag?.id !== e.pointerId) return;
        const { saved } = drag;
        drag = null;
        if (saved) write();
      },
      true
    );
  atNode(active);
  return { overlay, sync };
}
