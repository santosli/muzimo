// One transparent canvas with the figure in it. The stage paints everything
// behind. The same call draws the live preview, a still and a film frame.
import { portraitEngine, studioLight } from '../groom/portrait-engine.mjs';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DEG, clamp, vec, mat, sin, cos } from '../motion/shape.mjs';
import { installRig } from '../motion/kinematics.mjs';
import { figureSteps } from '../figure/figure.mjs';
import { shadeFigure } from './ao.mjs';
import { makeProps } from './props.mjs';
import { garmentReveal } from './reveal.mjs';
import { promenade } from './pier.mjs';
import { runNow, runSliced } from './slices.mjs';

// key, cool side, rim, key strength, sky strength, reflections
const lights = {
  day: [0xfff4f1, 0xe6ebff, 0xffebdf, 1.94, 0.91, 0.24],
  warm: [0xffe0be, 0xdae7ff, 0xffddb2, 2.2, 0.79, 0.26],
  cool: [0xfff3ef, 0xcfdbff, 0xb0c7ff, 1.92, 0.83, 0.23],
  sun: [0xffe3c0, 0xdce8ff, 0xfff8e8, 2.02, 0.95, 0.25],
};
const groomLights = { day: [1.14, 1.22, 0.286], warm: [1.34, 1.05, 0.307], cool: [1.13, 1.1, 0.273], sun: [1.19, 1.28, 0.3] };
export const presets = {
  full: { height: 1120, y: 498, x: -3 },
  half: { height: 705, y: 665, x: -4 },
  head: { height: 504, y: 777, x: -6 },
  face: { height: 363, y: 744, x: 0 },
};
export const defaultFaceFill = 0.8;

export function* studioSteps(canvas, { looks, first }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const world = new T.Scene(), pmrem = new T.PMREMGenerator(renderer), room = new RoomEnvironment();
  world.environment = pmrem.fromScene(room, 0.036).texture;
  room.dispose();
  pmrem.dispose();
  const ortho = new T.OrthographicCamera(-500, 500, 500, -500, 4, 9000), lens = new T.PerspectiveCamera(28, 1, 4, 9000);
  let camera = ortho;
  const add = (x, y, z, color, intensity) => {
    const light = new T.DirectionalLight(color, intensity);
    light.position.set(x, y, z);
    world.add(light);
    return light;
  };
  const key = add(-4.9, 5.5, 5.6, 0xfff4f1, 1.94), bounce = add(5.8, 1.8, 5, 0xe6ebff, 0.39), rim = add(3.8, 3.6, -5, 0xffebdf, 1.02);
  const edge = add(-5, 4.65, -3.75, 0xffe0c0, 1.6);
  const fill = new T.HemisphereLight(0xfff9f3, 0xffe7dc, 0.91);
  world.add(fill);
  let active;
  const daylight = studioLight();
  yield;

  // Every look is a whole figure on the same skeleton, built when it is first
  // needed. A look may therefore change the hair as freely as the clothes.
  const clay = mat('Maquette', 0xd2c8bd, 0.78, 0, { vertexColors: true });
  const figures = new Map();
  let current = null, wasClay = false;
  function* build(id) {
    if (figures.has(id)) return figures.get(id);
    const model = yield* figureSteps(looks[id]);
    if (figures.has(id)) return figures.get(id);
    shadeFigure(renderer, model.root);
    installRig(model, makeProps(model));
    const skins = new Map(), fills = new Set(), rims = new Set();
    model.root.traverse((o) => {
      if (!o.isMesh) return;
      skins.set(o, o.material);
      if (o.material.userData.fill) fills.add(o.material.userData.fill);
      if (o.material.live) fills.add(o.material.live.fill), rims.add(o.material.live);
    });
    const lighting = model.hair.v15 && portraitEngine(renderer, world, model, { key, bounce, rim, edge, fill });
    const figure = { id, lighting, model, skins, fills, rims, clay: false };
    model.root.visible = false;
    world.add(model.root);
    figures.set(id, figure);
    return figure;
  }
  function wear(id) {
    const next = figures.get(id) ?? runNow(build(id));
    if (current !== next) {
      if (current) current.model.root.visible = false;
      next.model.root.visible = true;
      current = next;
    }
    if (next.clay !== wasClay) {
      next.clay = wasClay;
      for (const [mesh, m] of next.skins) mesh.material = wasClay && !m.transparent ? clay : m;
    }
    return next;
  }
  yield* build(first);
  wear(first);
  const sweep = garmentReveal(renderer, () => current.model);
  let pier = null;

  function aim(view, w, h) {
    const { yaw = 0, pitch = 0, zoom = 1, shot = 'full', offset = 0, dx = 0 } = view, style = presets[shot];
    const v = (view.span ?? style.height) / zoom, u = (v * w) / h;
    const distance = view.perspective
      ? clamp((view.distance ?? (shot === 'full' ? 2980 : 2290)) / Math.sqrt(zoom), 1430, Math.max(4500, view.distance || 0))
      : Math.max(3200, view.distance || 0);
    camera = view.perspective ? lens : ortho;
    camera.far = Math.max(9000, distance * 3);
    if (view.perspective) {
      lens.aspect = w / h;
      lens.fov = (2 * Math.atan((v * 0.5) / (distance - 105))) / DEG;
    } else Object.assign(ortho, { left: -u / 2, right: u / 2, top: v / 2, bottom: -v / 2 });
    camera.updateProjectionMatrix();
    const a = -yaw * DEG, b = pitch * DEG;
    const target = vec((view.centerX ?? style.x) + dx * cos(a), (view.centerY ?? style.y) + offset, (view.centerZ ?? 0) - dx * sin(a));
    camera.position.set(distance * sin(a) * cos(b), distance * sin(b), distance * cos(a) * cos(b)).add(target);
    camera.lookAt(target);
  }
  function render(p, view, w, h) {
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    aim(view, w, h);
    const look = lights[view.light] || lights.day;
    wasClay = Boolean(view.clay);
    if (pier) pier.plate.visible = false;
    let scenery = Boolean(view.pier);
    const draw = (id) => {
      active?.reset();
      const { model, fills, rims, lighting } = wear(id ?? first);
      active = lighting || null;
      edge.color.setHex(active ? 0xffd39e : 0xffe0c0);
      edge.intensity = active ? 2.46 : 1.6;
      bounce.intensity = active ? 0.388 : 0.39;
      key.color.setHex(look[0]);
      bounce.color.setHex(look[1]);
      rim.color.setHex(look[2]);
      const powers = groomLights[view.light] ?? groomLights.day;
      key.intensity = active ? powers[0] * 1.7 : look[3];
      fill.intensity = active ? powers[1] * 0.746 : look[4];
      world.environmentIntensity = active ? powers[2] * 0.843 : look[5];
      active?.set(!view.clay && (view.studioLight ?? daylight));
      for (const f of fills) f.value = clamp(view.faceFill ?? defaultFaceFill);
      model.hair.group.visible = view.hair !== false;
      model.face.glasses.visible = view.glasses !== false;
      model.update(p, view);
      active?.capture(p);
      // Their shadow on the face goes with the glasses, also when pushed up.
      for (const r of rims) r.specs.value.set(view.glasses === false ? 0 : r.cast, model.face.glasses.position.y);
      if (scenery) {
        pier ??= promenade(renderer, world);
        pier.draw(view, p, model, w, h);
        scenery = false;
      }
      renderer.render(world, camera);
    };
    const compose = (item) => {
      const outfit = item.outfit ?? view.outfit, { from, progress } = item.reveal ?? {};
      if (!from || from === outfit || progress >= 1) return draw(outfit);
      draw(from);
      if (progress <= 0) return;
      sweep.start();
      draw(outfit);
      sweep.finish(camera, progress);
    };
    if (p.fitting && p.fitting.progress < 1) {
      compose(p.fitting);
      sweep.start(1);
      compose(p);
      sweep.finish(camera, p.fitting.progress, 1);
    } else compose(p);
    return canvas;
  }
  // Hand every shader to the driver at once. It links them side by side while
  // the page carries on, instead of one by one on first use.
  renderer.compile(world, camera);
  async function linked(limit = 6000) {
    const until = performance.now() + limit;
    while (renderer.info.programs.some((program) => !program.isReady()) && performance.now() < until) await new Promise((r) => setTimeout(r, 8));
  }
  return {
    renderer, world, linked, render,
    prepare: (id) => runSliced(build(id), 12),
    figure: (id) => ({ pack: looks[id ?? first], model: (figures.get(id ?? first) ?? runNow(build(id ?? first))).model }),
    ready: (id) => figures.has(id),
    get model() { return current.model; },
    get camera() { return camera; },
  };
}
