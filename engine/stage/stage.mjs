import { vec, DEG, sin, clamp, ramp } from '../motion/shape.mjs';
import { compose } from '../motion/shots.mjs';
import { drawRig } from './inspection.mjs';
import { dusk } from './dusk.mjs';
import { studioSteps, presets, defaultFaceFill } from './render.mjs';
import { runSliced } from './slices.mjs';

export const solids = {
  linen: { label: '柔光棚', light: '#f9f5ed', dark: '#e0d8cf', floor: '#d2c6bb' },
  sienna: { label: '暖灰影棚', light: '#d8c5b7', dark: '#a28b84', floor: '#907973' },
  dusk: { label: '薄暮', light: '#cf94a0', dark: '#424f7a', floor: '#a88487' },
  pier: { label: '灯影栈桥', light: '#f5af68', dark: '#453262', floor: '#412939' },
  mist: { label: '雾蓝', light: '#eff8f9', dark: '#c5d7e1', floor: '#b8cbd7' },
  night: { label: '暮色', light: '#514b63', dark: '#242434', floor: '#211f2c' },
  white: { label: '纯白', color: '#ffffff' },
  green: { label: '绿幕', color: '#00b140' },
  transparent: { label: '透明' },
};
export const defaultView = {
  shot: 'full',
  yaw: 0,
  pitch: 3.5,
  zoom: 1,
  faceFill: defaultFaceFill,
  dx: 0,
  offset: 0,
  glasses: true,
  clay: false,
  perspective: false,
  travel: false,
  directed: false,
  light: 'auto',
};
export const newView = () => ({ ...defaultView });
const sceneLight = { pier: 'warm', dusk: 'warm', night: 'cool' };
export function layout(view, id, w, h) {
  const { shot } = view, ratio = w / h, span = presets[shot].height;
  const minWidth = view.safeWidth ?? { full: 620, half: 602 }[shot] ?? 421;
  const fit = Math.max(span, minWidth / ratio), top = presets[shot].y + span * 0.5;
  return {
    ...view,
    light: view.light === 'auto' || !view.light ? sceneLight[id] || 'day' : view.light,
    span: fit,
    centerX: presets[shot].x,
    centerY: shot === 'full' ? 498 : shot === 'half' ? Math.max(639, top - fit * 0.5) : top - fit * 0.5,
  };
}
function shadow(ctx, x, y, rw, rh, amount, channel = '34,24,36') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rw, rh);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(' + channel + ',' + amount + ')');
  shade.addColorStop(0.37, 'rgba(' + channel + ',' + 0.61 * amount + ')');
  shade.addColorStop(0.77, 'rgba(' + channel + ',' + 0.11 * amount + ')');
  shade.addColorStop(1, 'rgba(' + channel + ',0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function backdrop(ctx, w, h, id, full) {
  const tone = solids[id] || solids.linen;
  if (tone.color) {
    ctx.fillStyle = tone.color;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (id === 'transparent') return;
  const end = Math.hypot(w * 0.58, h * 0.73);
  const gradient =
    id === 'sienna'
      ? ctx.createRadialGradient(0.41 * w, 0.55 * h, 0, 0.45 * w, 0.59 * h, end * 1.15)
      : ctx.createRadialGradient(0.46 * w, 0.34 * h, 0, 0.46 * w, 0.37 * h, end);
  gradient.addColorStop(0, tone.light);
  gradient.addColorStop(0.69, tone.dark);
  gradient.addColorStop(1, full ? tone.floor : tone.dark);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  if (full) {
    const grad = ctx.createLinearGradient(0, h * 0.73, 0, h);
    grad.addColorStop(0, tone.light + '00');
    grad.addColorStop(0.46, tone.light + '35');
    grad.addColorStop(1, tone.light + '20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.73, w, h * 0.27);
  }
}
// A picture of the user's own fills the frame, shifted a little by the lens.
function drawPhoto(ctx, photo, w, h, plan) {
  const iw = photo.naturalWidth || photo.width, ih = photo.naturalHeight || photo.height;
  const cover = Math.max(w / iw, h / ih) * (plan.side != null ? 1.02 + 0.26 * plan.push : 1), sw = w / cover, sh = h / cover;
  let left = (iw - sw) * 0.5;
  if (plan.side != null) left = clamp(left + (iw - sw) * (0.33 * plan.side + 0.68 * plan.pan), 0, iw - sw);
  ctx.drawImage(photo, left, (ih - sh) * 0.5, sw, sh, 0, 0, w, h);
}

function ground(ctx, w, h, plan, camera, object) {
  const u = (h * plan.zoom) / plan.span,
    fall = sin(plan.pitch * DEG),
    gain = ramp(plan.pitch, -14, 0);
  if (gain < 0.001) return;
  const spot = (v) => {
    const c = v.project(camera);
    return [(c.x * 0.5 + 0.5) * w, (0.5 - 0.5 * c.y) * h];
  };
  const centre = object.hips.position;
  const [cx, cy] = spot(vec(centre.x, 0, centre.z + 20));
  const high = clamp((centre.y - 298) / 118);
  shadow(
    ctx,
    cx + 28 * u,
    cy - 5 * u,
    (290 + high * 38) * u,
    (28 + 93 * fall + high * 6) * u,
    (0.24 - 0.092 * high) * gain
  );
  for (const f of object.legs.bones) {
    for (const z of [-24, 2, 29, 56, 76]) {
      const at = f.foot.children[0].localToWorld(vec(0, 0, z));
      const gap = Math.max(0, at.y);
      at.y = 0;
      const [x, y] = spot(at);
      shadow(
        ctx,
        x,
        y,
        (73 + 0.31 * gap) * u,
        (10 + 40 * fall + 0.11 * gap) * u,
        0.22 * gain * Math.exp(-gap / 47)
      );
      if (gap < 39) shadow(ctx, x, y, 51 * u, (4.2 + 30 * fall) * u, 0.26 * gain * Math.exp(-gap / 8));
    }
  }
}

// Fit the whole path once. The lens never zooms in response to a bent
// knee. Perspective shots need extra space for the nearer end of the run.
export function frameRoute(plan, route, ratio) {
  if (!route || plan.shot !== 'full') return plan;
  const y = plan.yaw * DEG,
    p = plan.pitch * DEG;
  const length = route.extent;
  const room = route.jump ? 110 : 0;
  const depth = length * Math.abs(Math.cos(y) * Math.cos(p));
  const height = presets.full.height + room + Math.abs(Math.cos(y) * sin(p)) * length;
  const width = (plan.safeWidth ?? 620) + length * Math.abs(sin(y));
  const distance = 2980 + depth * 0.63;
  plan.span =
    Math.max(plan.span, height, width / ratio) * (plan.perspective ? distance / (distance - depth * 0.5) : 1);
  plan.centerY += room * 0.48;
  plan.distance = distance;
  return plan;
}

export function framing(view, id, w, h, perf) {
  const ratio = w / h, plan = frameRoute(layout(view, id, w, h), perf.route, ratio);
  return perf.lens && view.directed ? compose(plan, perf, ratio) : plan;
}
export const prepareStage = (options) => runSliced(stageSteps(options));
function* stageSteps(options) {
  const source = document.createElement('canvas'), studio = yield* studioSteps(source, options);
  function paint(canvas, perf, view, id = 'linen', photo = null, { clear = false, rig = false } = {}) {
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { alpha: true });
    const plan = framing(view, id, w, h, perf);
    plan.pier = !clear && id === 'pier' && !photo;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    if (!clear && !plan.pier) {
      if (photo) drawPhoto(ctx, photo, w, h, plan);
      else if (id === 'dusk') dusk(ctx, w, h, plan);
      else backdrop(ctx, w, h, id, plan.shot === 'full');
    }
    // The same view and pose feed live playback, PNG and video export.
    const image = studio.render(perf, plan, w, h);
    if (!clear && solids[id]?.floor && plan.shot === 'full' && plan.below !== false) ground(ctx, w, h, plan, studio.camera, studio.model);
    ctx.drawImage(image, 0, 0);
    if (rig) drawRig(ctx, studio, 1);
    return canvas;
  }
  // Small pictures for the buttons. Drawn at the size the canvas already has,
  // because resizing the drawing buffer costs more than the extra pixels.
  function thumb(target, perf, view, id = 'linen') {
    const { width: w, height: h } = source, ctx = target.getContext('2d');
    studio.render(perf, framing(view, id, w, h, perf), w, h);
    backdrop(ctx, target.width, target.height, id, false);
    const aspect = target.width / target.height, ch = Math.min(h, w / aspect), cw = ch * aspect;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, target.width, target.height);
  }
  return { studio, paint, thumb, source };
}
