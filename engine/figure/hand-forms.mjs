import * as T from 'three';
import { clamp, vec, cos, sin, ramp, mix } from '../motion/shape.mjs';

// The only runtime controls are four complete sculpts and OpenPalm.
// Build a smooth displacement field on the original connected surface
// once. Coordinates use +u along the hand and -x toward the palm.
// Parallel transport of each cross-section (including the round end cap)
// prevents a short finger being pinched flat by a longer neighbour.
const count = 40;
function guide(points) {
  const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => vec(x, -y, z)));
  return curve.getSpacedPoints(count);
}
function offsets(rest, which, form) {
  const result = [];
  const index = which === 0,
    thumb = which === 4;
  const t = rest[0].clone(),
    segment = vec();
  for (let j = 0; j <= count; j++) {
    const k = j / count,
      prev = rest[Math.max(0, j - 1)],
      next = rest[Math.min(count, j + 1)];
    const angle = Math.atan2(prev.x - next.x, next.y - prev.y);
    let bend = 0,
      fan = 0;
    if (!thumb) {
      if (form === 'Point') {
        bend = index
          ? (0.009 - angle) * ramp(k, 0.17, 0.48)
          : (0.969 - 0.07 * (which - 1)) * ramp(k, 0.215, 0.82);
        fan = (index ? 2.6 : -1.43) * ramp(k, 0.23, 0.94);
      } else if (form === 'SupportRim') {
        // Bend the index in a shallow arc. The remaining three fingertips
        // curl back towards the palm at slightly different heights.
        bend = index
          ? (0.38 + 0.23 * ramp(k, 0.42, 0.95) - angle) * ramp(k, 0.14, 0.51)
          : (1.98 - 0.07 * (which - 1)) * ramp(k, 0.095, 0.775);
        fan = (index ? 0.32 : -1.6) * ramp(k, 0.21, 0.94);
      } else if (form === 'Cradle') {
        bend = 0.236 * ramp(k, 0.21, 0.91);
        fan = next.z * 0.078 * ramp(k, 0.19, 1);
      } else if (form === 'Pinch') {
        bend = (index ? 0.37 : 0.498) * ramp(k, 0.202, 0.764);
        fan = (index ? 4.35 : -3.5) * ramp(k, 0.18, 0.89);
      } else {
        bend = -0.115 * ramp(k, 0.2, 0.94);
        fan = next.z * 0.2 * ramp(k, 0.16, 0.96);
      }
    }
    if (j > 0) {
      segment.subVectors(rest[j], prev);
      const a = (result[j - 1].angle + bend) * 0.5;
      t.x += segment.x * cos(a) - segment.y * sin(a);
      t.y += segment.y * cos(a) + segment.x * sin(a);
      t.z += segment.z;
    }
    const shift = t.clone().sub(rest[j]);
    shift.z += fan;
    if (thumb) {
      const pad = ramp(k, 0.154, 0.962);
      const vector = {
        Point: [-3.04, -1.18, -8.75],
        SupportRim: [4.25, -6.2, -18],
        Pinch: [-2.68, 6.52, -4.43],
        Cradle: [-6.32, -0.97, 4.1],
        Loose: [-3.2, 1.33, 5.68],
      }[form];
      shift.addScaledVector(vec(...vector), pad);
    }
    result.push({ angle: bend, shift });
  }
  return result;
}
function nearest(p, paths) {
  let distance = 1e15,
    key = 0,
    part = 0,
    f = 0;
  for (const [k, path] of paths.entries()) {
    for (let i = 0; i < count; i++) {
      const a = path[i],
        b = path[i + 1];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        x = p.x - a.x,
        y = p.y - a.y,
        z = p.z - a.z;
      const t = clamp((dx * x + dy * y + dz * z) / (dx * dx + dy * dy + dz * dz));
      const d = (x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2;
      if (d < distance) {
        key = k;
        part = i;
        f = t;
        distance = d;
      }
    }
  }
  return { key, part, f };
}
function smooth(g, delta) {
  const index = g.index.array;
  const q = new Float32Array(delta.length),
    degree = new Uint16Array(g.attributes.position.count);
  for (const i of index) degree[i]++;
  // Diffuse displacements along real triangles only. Two fingers can be
  // close in space while still being far apart on the surface.
  for (let iter = 0; iter < 14; iter++) {
    q.fill(0);
    for (let i = 0; i < index.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const a = index[i + k] * 3,
          b = index[i + ((k + 1) % 3)] * 3;
        for (let j = 0; j < 3; j++) q[a + j] += delta[b + j];
      }
    for (let i = 0; i < delta.length; i++)
      if (degree[Math.floor(i / 3)]) delta[i] = mix(delta[i], q[i] / degree[Math.floor(i / 3)], 0.72);
  }
}
export function bakeHands(g, paths, forms = ['Point', 'Cradle', 'Pinch', 'Loose']) {
  const curves = paths.map(guide);
  const rest = g.attributes.position,
    p = vec(),
    center = vec();
  const out = forms.map((id) => ({
    id,
    curves: curves.map((c, i) => offsets(c, i, id)),
    delta: new Float32Array(rest.array.length),
  }));
  for (let i = 0; i < rest.count; i++) {
    p.fromBufferAttribute(rest, i);
    p.y *= -1;
    if (p.y < 13) continue;
    const { key, part, f } = nearest(p, curves);
    center.lerpVectors(curves[key][part], curves[key][part + 1], f);
    const a = p.x - center.x,
      b = p.y - center.y;
    for (const pose of out) {
      const v = pose.curves[key][part],
        w = pose.curves[key][part + 1],
        angle = mix(v.angle, w.angle, f);
      const dx = mix(v.shift.x, w.shift.x, f) + (cos(angle) - 1) * a - sin(angle) * b;
      const du = mix(v.shift.y, w.shift.y, f) + sin(angle) * a + (cos(angle) - 1) * b;
      const dz = mix(v.shift.z, w.shift.z, f);
      pose.delta.set([dx, -du, dz], 3 * i);
    }
  }
  for (const entry of out) smooth(g, entry.delta);
  return out;
}
export function handShapes(s, origin, sculpts) {
  // Keep the wave's own sculpt. A mirrored sculpt is also available for
  // opening the second hand during a presentation.
  function OpenPalm(x, y, z) {
    const u = origin - y,
      fan = ramp(u, 36, 83),
      fingers = 1 - ramp(z, 27, 35),
      curl = clamp((u - 46) / 38);
    const extend = (16.9 * curl * curl + 2.6 * fan) * fingers;
    return [
      x + s * extend,
      y - 4.5 * fan * fingers,
      z * (1 + 0.29 * fan) + ramp(z, 25, 36) * ramp(u, 14, 57) * 5.1,
    ];
  }
  const poses = { OpenPalm };
  for (const { id, delta } of sculpts) {
    poses[id] = (x, y, z, i) => [x + s * delta[i * 3], y + delta[i * 3 + 1], z + delta[i * 3 + 2]];
  }
  return poses;
}
