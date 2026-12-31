import { clamp, ramp, mix } from '../motion/shape.mjs';
import { layout } from './stage.mjs';

export const angle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
export const ratioOf = (id) => ({ wide: 16 / 9, tall: 9 / 16, square: 1 })[id];
export function fitCanvas(canvas, frame, ratio) {
  const screen = frame.getBoundingClientRect();
  if (screen.width < 2 || screen.height < 2) return;
  const aspect = ratioOf(ratio) || screen.width / screen.height;
  const w = Math.min(screen.width, screen.height * aspect),
    h = w / aspect;
  const d = Math.min(2, Math.max(1.45, devicePixelRatio || 1.5), 2610 / Math.max(w, h));
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const width = Math.round(w * d),
    height = Math.round(h * d);
  if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
    canvas.width = width;
    canvas.height = height;
  }
}
export function orbitControls(canvas, session, changed, view = () => session.view) {
  const pointers = new Map();
  let pan = false,
    spinning = false,
    snap = null,
    movementUntil = 0;
  const edited = (hint = true) => {
    const v = view();
    v.zoom = clamp(v.zoom, 0.55, 3.4);
    v.pitch = clamp(v.pitch, -87, 87);
    v.offset = clamp(v.offset, -920, 920);
    v.dx = clamp(v.dx, -880, 880);
    v.yaw = angle(v.yaw);
    if (hint) {
      movementUntil = performance.now() + 700;
      document.body.classList.add('dragging');
    }
    changed();
  };
  function stop() {
    spinning = false;
    snap = null;
  }
  function setSpin(value) {
    stop();
    spinning = value;
    edited(false);
  }
  function moveTo(yaw, pitch = 0, reset = false) {
    stop();
    const old = { ...view() };
    const target = { ...old, yaw: old.yaw + angle(yaw - old.yaw), pitch };
    if (reset) Object.assign(target, { zoom: 1, offset: 0, dx: 0 });
    snap = { old, target, at: performance.now() };
    edited(false);
  }
  function zoom(delta) {
    snap = null;
    view().zoom *= delta;
    edited(false);
  }
  function changedPointer() {
    const [p, q] = pointers.values();
    if (q) return { x: 0.5 * (p.x + q.x), y: 0.5 * (p.y + q.y), span: Math.hypot(p.x - q.x, p.y - q.y) };
    return p;
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener('pointerdown', (e) => {
    stop();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pan = e.button === 2 || e.button === 1 || e.shiftKey;
    edited();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const before = changedPointer();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = changedPointer(),
      dx = after.x - before.x,
      dy = after.y - before.y;
    const v = view();
    if (pointers.size > 1 || pan || e.shiftKey) {
      const plan = layout(v, session.background, canvas.width, canvas.height);
      const unit = (v.span ?? plan.span) / v.zoom / canvas.clientHeight;
      v.dx -= dx * unit;
      v.offset += dy * unit;
      if (before.span > 6 && after.span > 6) v.zoom *= after.span / before.span;
    } else {
      const rate = 240 / Math.max(325, Math.min(canvas.clientWidth, canvas.clientHeight));
      v.yaw += dx * rate;
      v.pitch += dy * rate * 0.86;
    }
    edited();
  });
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(evt, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('dblclick', () => moveTo(0, view().shot === 'full' ? 3.5 : 0, true));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(
        Math.exp(-clamp(e.deltaY * (e.deltaMode === 0 ? 1 : 18), -180, 180) * (e.ctrlKey ? 0.007 : 0.00115))
      );
    },
    { passive: false }
  );
  canvas.addEventListener('keydown', (e) => {
    const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
    if (delta) {
      e.preventDefault();
      moveTo(view().yaw + delta[0], view().pitch + delta[1]);
    }
    if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      zoom(e.key === '-' ? 0.9 : 1 / 0.9);
    }
  });
  function frame(now, dt) {
    if (now >= movementUntil) document.body.classList.remove('dragging');
    const v = view();
    if (spinning) {
      v.yaw += dt * 0.028;
      edited(false);
    }
    if (snap) {
      const t = ramp(now - snap.at, 0, 420);
      for (const k of ['zoom', 'offset', 'dx', 'yaw', 'pitch']) v[k] = mix(snap.old[k], snap.target[k], t);
      if (t >= 1) snap = null;
      edited(false);
    }
    return spinning || !!snap;
  }
  return {
    edited,
    moveTo,
    stop,
    setSpin,
    zoom,
    frame,
    get spinning() {
      return spinning;
    },
  };
}
