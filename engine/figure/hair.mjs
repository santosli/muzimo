// Hair from a recipe. A lock is a short list of stations measured on the
// head: azimuth, height and how far it stands off the shell. The builder
// turns the stations into a tapered, grooved ribbon with a rounded back.
import * as T from 'three';
import { vec, coat, sweep, joint, mix, ramp, clamp, sin, cos, abs, PI, TAU, profile, seed } from '../motion/shape.mjs';
import { hairShell } from './skull.mjs';
import { hairMaterial, linear, blend, shade } from './pigment.mjs';
import { strandMaterial, strandGuide, combLock, furOn, lift } from './strands.mjs';

const list = (v, n, fallback) => (Array.isArray(v) ? v : Array(n).fill(v ?? fallback));
const smooth = (values) => profile(values.map((v, i) => [i, v]));

function setFlow(mesh, nu, nv, tint) {
  const g = mesh.geometry, p = g.attributes.position.array, stride = nu + 1;
  const flow = new Float32Array(4 * (p.length / 3)), rgba = new Float32Array(flow.length);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const k = j * stride + i, a = 3 * (Math.min(nv, j + 1) * stride + i), b = 3 * (Math.max(0, j - 1) * stride + i);
      const x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], m = 1 / (Math.hypot(x, y, z) || 1);
      flow.set([x * m, y * m, z * m, j / nv], 4 * k);
      rgba.set(tint(i / nu, j / nv, p[3 * k], p[3 * k + 1], p[3 * k + 2]), 4 * k);
    }
  g.setAttribute('flow', new T.BufferAttribute(flow, 4));
  g.setAttribute('color', new T.BufferAttribute(rgba, 4));
}

import { muziHair } from './v15.mjs';
export function makeHair(head, spec, headSpec = {}) {
  if (spec.finish === 'v15') {
    const shell = hairShell({ width: headSpec.width, top: 335 });
    let extra;
    const kit = () => extra ??= makeHair(new T.Group(), { color: spec.color, finish: 'combed', locks: {} }, headSpec);
    return muziHair(head, spec, shell, { lock: (...a) => kit().lock(...a), fur: (...a) => kit().fur(...a) });
  }
  const group = joint(head, 'Hair');
  const shell = hairShell({ width: headSpec.width, volume: spec.volume, top: spec.top });
  const base = linear(spec.color), tip = linear(spec.tip ?? spec.color), low = linear(spec.shadow ?? spec.color), middle = spec.middle && linear(spec.middle);
  // Pink into blue mixes to violet. `middle` names the colour half way instead.
  const melt = (from, t) => (middle ? (t < 0.5 ? blend(from, middle, 2 * t) : blend(middle, tip, 2 * t - 1)) : blend(from, tip, t));
  // The colour change follows height on the figure, so every layer agrees.
  const [fadeFrom, fadeTo] = spec.fade ?? [60, -260];
  // `finish: 'combed'` builds every lock out of strands. The default is vinyl.
  const inks = (free) => [false, true].map((loose) => { const m = strandMaterial({ gloss: spec.gloss, soft: spec.soft, loose, free, silk: !!spec.silk }); m.userData.shade = spec.shade; return m; });
  const combed = spec.finish === 'combed' && inks(false), apart = combed && inks(true);
  const material = combed ? combed[0] : hairMaterial('Hair', { gloss: spec.gloss, streak: spec.streak, shade: spec.shade, soft: spec.soft });
  const rand = seed(spec.seed ?? 71);
  const swing = [];

  const dyeOf = (o) => {
    const root = shade(o.color ? linear(o.color) : blend(base, low, o.under ? 0.8 : 0.25 * rand()), 1 + 0.1 * (rand() - 0.5) + (o.tone ?? 0)), fade = o.fade ?? 1, tips = o.tips ?? 0;
    return (v, y) => melt(root, clamp(fade * ramp(-y, -fadeFrom, -fadeTo) + tips * ramp(v, 0.45, 1)));
  };
  function paint({ depth = 0, tone = 0, fade = 1, inner = 0, tips = 0, color, seen = 0, gain = 1, whorl = 0 }) {
    const root = shade(color ? linear(color) : blend(base, low, depth), 1 + tone);
    return (u, v, x, y) => {
      const c = blend(root, tip, clamp(fade * ramp(-y, -fadeFrom, -fadeTo) + tips * ramp(v, 0.45, 1)));
      const back = abs(2 * u - 1);
      const k = (1 - whorl * ramp(y, (spec.top ?? 338) - 84, (spec.top ?? 338) - 8)) * (0.78 + 0.22 * ramp(v, 0, 0.22)) * (1 - Math.min(0.8, 0.34 * (spec.crease ?? 1)) * (1 - 0.8 * seen) * ramp(back, 0.45, 1)) * (1 - inner);
      return [c[0] * k * gain, c[1] * k * gain, c[2] * k * gain, k];
    };
  }
  // The cap closes the scalp behind the locks. `hairline` lists the height
  // of its lower edge around the head, front to back.
  const line = profile((spec.hairline ?? [[0, 232], [40, 218], [75, 175], [100, 120], [140, 60], [180, 45]]).map((p) => [...p]));
  const thick = spec.cap ?? 0;
  const cap = coat(
    group, 'Hair_Cap', material, 120, 56,
    (u, t) => {
      const az = (u - 0.5) * 360, y0 = line(abs(az));
      const y = mix(y0, spec.top ?? 338, 1 - (1 - t) ** 1.7);
      const wave = 2.4 * sin((az * PI) / 9 + 2 * sin(t * 4)) * ramp(t, 1, 0.75);
      const p = shell(az, y, thick - 9 * ramp(t, 0.14, 0) + wave);
      // Close the very top, or the scalp shows through from above.
      const shut = Math.sqrt(clamp((1 - t) / 0.12));
      return [p.x * shut, p.y, p.z * shut - 5 * (1 - shut), null, u * 9, t];
    },
    { wrap: true }
  );
  setFlow(cap, 120, 56, paint({ depth: combed ? 0.1 : 0.35, fade: 0, seen: combed ? 1 : 0, gain: spec.silk ? lift : 1, whorl: spec.silk ? 0.62 : 0 }));

  function lock(name, o, side = 1, parent = group) {
    const n = (o.at ?? o.y).length;
    // `at` gives the stations as points in space, for locks copied off a picture.
    const [ax, ay, a2] = o.at ? [0, 1, 2].map((i) => smooth(o.at.map((p) => p[i]))) : [];
    const az = o.at ? null : smooth(list(o.az, n, 0)), y = o.at ? null : smooth(o.y), out = o.at ? null : smooth(list(o.out, n, 8));
    const dx = smooth(list(o.dx, n, 0)), dz = smooth(list(o.dz, n, 0));
    const w = list(o.width, 1, 30)[0], d = o.depth ?? w * 0.5;
    const knots = [], count = o.at ? n - 1 : (n - 1) * 2;
    const steps = combed ? Math.max(4, count) : Math.max(8, (n - 1) * 4);
    const shape = o.shape ?? [0.42, 1, 0.86, 0.04];
    const wide = smooth(shape);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, k = t * (n - 1);
      // `wave` = [size, how many bends, phase]: a loose S that grows to the tip.
      const [size, turns, phase] = o.wave ?? [0, 1, 0];
      const bend = size * t ** 0.8, w0 = TAU * turns * t + phase;
      const p = o.at ? vec(ax(k), ay(k), a2(k)) : shell(az(k) + (bend * sin(w0) * 57.3) / 170, y(k), out(k) + bend * 0.55 * cos(w0));
      const r = Math.max(0.35, w * 0.5 * wide(t * (shape.length - 1)));
      knots.push([side * (p.x + dx(k)), p.y, p.z + dz(k), r, Math.max(0.3, d * 0.5 * wide(t * (shape.length - 1)) ** 0.8), side * (o.roll ?? 0)]);
    }
    if (combed) {
      const radial = (p) => vec(p.x, (p.y - 178) * (p.y > 178 ? 0.9 : 0.1), p.z + 5), long = knots.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - knots[i][0], p[1] - knots[i][1], p[2] - knots[i][2]), 0);
      const size = (t) => { const k = wide(t * (shape.length - 1)); return { w: Math.max(0.3, w * 0.5 * k), d: Math.max(0.25, d * 0.5 * k ** 0.8), roll: side * (o.roll ?? 0) }; };
      const line = strandGuide(knots, o.face ? [side * o.face[0], o.face[1], o.face[2]] : radial, size), sink = o.sink ?? (o.face ? 16 : 5);
      // The root dives into the hair below it, or a row of cut ends would show.
      const rooted = (t) => { const g = line(t); g.p.addScaledVector(radial(g.p).normalize(), -sink * (1 - ramp(t, 0, 0.16))); return g; };
      const m = combLock(parent, name, parent === group ? combed : apart, parent === group ? rooted : line, {
        dye: dyeOf(o), rand, long, silk: !!spec.silk, free: parent !== group, under: o.round ? 1 : 0.45, crease: spec.crease, strands: (spec.strands ?? 1) * (o.under || o.fine ? 0.4 : 1), loose: o.under ? 0 : o.loose ?? spec.loose ?? 0.5,
      });
      if (parent === group) hangFrom(m, knots, o);
      return m;
    }
    const ridges = o.ridges ?? 3;
    const nc = o.fine ? 14 : 30, ns = Math.round(steps * (o.fine ? 2 : 3));
    const m = sweep(parent, name, material, knots, {
      nc, ns,
      // A curl that leaves the head lies flat towards `face` instead.
      axis: o.face ? [side * o.face[0], o.face[1], o.face[2]] : (p) => vec(p.x, (p.y - 178) * (p.y > 178 ? 0.9 : 0.1), p.z + 5),
      detail: (a, v) => {
        // A soft triangular back, carved with a few grooves that die out
        // before both ends. The underside stays plain.
        const outer = ramp(cos(a), -0.1, 0.55);
        const cut = outer * ramp(v, 0.04, 0.3) * ramp(v, 1, 0.72);
        const g = 1 - 0.13 * cut * (0.5 + 0.5 * cos(ridges * 2 * a + 0.5 * sin(v * 5)));
        return { wr: 1, dr: (cos(a) > 0 || o.round ? 1 : 0.45) * g, flat: 0.92 };
      },
    });
    setFlow(m, nc, ns + 6, paint({ depth: o.under ? 0.8 : 0.25 * rand(), tone: 0.1 * (rand() - 0.5) + (o.tone ?? 0), fade: o.fade ?? 1, inner: o.under ? 0.25 : 0, tips: o.tips ?? 0, color: o.color, seen: o.face ? 1 : 0 }));
    if (parent === group) hangFrom(m, knots, o);
    return m;
  }
  function hangFrom(m, knots, o) {
    const root = vec(...knots[0]), end = vec(...knots.at(-1));
    const hang = clamp((root.y - end.y - 150) / 260) * (o.hang ?? 1);
    swing.push({ m, root, start: root, end, hang, gain: (o.sway ?? 1) * clamp(root.distanceTo(end) / 260, 0.15, 1), top: root.y > 270 });
  }
  for (const [id, o] of Object.entries(spec.locks ?? {})) {
    if (!o) continue; // a group of a ready haircut that this character leaves out
    const copies = o.fan
      ? Array.from({ length: o.fan.count }, (_, i) => {
          const t = o.fan.count === 1 ? 0.5 : i / (o.fan.count - 1);
          const j = o.fan.jitter ?? 0.4;
          const turn = mix(o.fan.from, o.fan.to, t);
          const n = o.y.length;
          return {
            ...o,
            az: list(o.az, n, 0).map((a, k) => a + turn * mix(1, o.fan.spread ?? 1, k / (n - 1))),
            y: o.y.map((v, k) => v + (k / (n - 1)) * j * 34 * (rand() - 0.5) + (o.fan.drop ?? 0) * abs(2 * t - 1) * (k / (n - 1))),
            out: list(o.out, n, 8).map((v, k) => v + j * 9 * (rand() - 0.5) + (i % 2) * (o.fan.weave ?? 5)),
            width: o.width * (1 + 0.25 * j * (rand() - 0.5)),
            wave: o.wave && [o.wave[0] * (0.7 + 0.6 * rand()), o.wave[1] * (0.9 + 0.2 * rand()), (o.wave[2] ?? 0) + i * (o.fan.phase ?? 1.7)],
          };
        })
      : [o];
    copies.forEach((c, i) => {
      const name = 'Hair_' + id + (copies.length > 1 ? '_' + i : '');
      lock(name + (o.mirror ? '_L' : ''), c);
      if (o.mirror) lock(name + '_R', c, -1);
    });
  }
  // A bun is a ball wound from a few flattened coils.
  if (spec.bun) {
    const { y = 352, z = -28, x = 0, size = 60, mirror = false, coils = 4 } = spec.bun;
    for (const s of mirror ? [1, -1] : [1]) {
      const name = 'Hair_Bun' + (mirror ? (s > 0 ? '_L' : '_R') : '');
      const ball = coat(group, name, material, 72, 34, (u, v) => {
        const a = u * TAU, b = (v - 0.5) * PI, groove = sin(coils * a + 5 * v * PI) ** 2;
        const r = size * (0.93 + 0.07 * groove);
        return [s * x + r * cos(b) * sin(a), y + 0.84 * r * sin(b), z + r * cos(b) * cos(a), null, u * 4, v];
      }, { wrap: true });
      setFlow(ball, 72, 34, paint({ depth: 0.2, fade: 0 }));
    }
  }
  const q = new T.Quaternion(), e = new T.Euler(), v = vec();
  return {
    group, material, shell,
    /** One more lock of the same hair, on a part of the pack's own. */
    lock: (parent, name, o) => lock(name, o, 1, parent),
    /** Short fur on a surface. Only combed hair has strands to give. */
    fur: (surface, o) => (combed ? furOn(surface, apart[1], o) : null),
    locks: new Map(swing.map((s) => [s.m, s])),
    // `lean` is the head's own pitch and roll. Long hair hangs from its
    // roots, so it gives most of that rotation back.
    update(p, lean = { x: 0, z: 0, y: 0 }) {
      const f = p.follow, sway = clamp(p.ParamHairFront ?? 0, -1, 1);
      for (const { m, root, hang, gain, top } of swing) {
        const x = (f ? (top ? f.crownX : f.fringeX) : 0) * 0.011 * gain + 0.02 * sway * gain;
        const y = (f ? (top ? f.crownY : f.fringeY) : 0) * 0.009 * gain;
        e.set(y - hang * 0.8 * lean.x, -hang * 0.35 * lean.y, x - hang * 0.8 * lean.z);
        q.setFromEuler(e);
        m.quaternion.copy(q);
        m.position.copy(v.copy(root).applyQuaternion(q).negate().add(root));
      }
    },
  };
}
