import * as T from 'three';
import { clamp, mix, vec, cos, sin, ramp } from '../motion/shape.mjs';

// Roll over the actual rubber sole. At tilt p the highest support value
// gives the ankle's height. Integrating it gives the horizontal travel of
// the ankle for a stationary point of contact, including the curved toe.
export const toeCurl = (pitch, free = 0) => clamp(pitch || 0, 0, 0.9) * (0.11 + 0.21 * free);
export function rocker(shoe, flexible = false) {
  const vertices = [],
    v = vec();
  for (const o of shoe.children) {
    if (!/^(Sole|Gum_Edge|Outsole|Tread)_/.test(o.name)) continue;
    o.updateMatrix();
    const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(o.matrix);
      vertices.push(60 - v.y, v.z, flexible ? ramp(v.z, 44, 76) : 0);
    }
  }
  const sole = Float64Array.from(vertices);
  const rate = 200,
    zero = 60,
    height = [],
    distance = [];
  for (let i = 0; i <= 300; i++) {
    const theta = (i - zero) / rate,
      c = cos(theta),
      s = sin(theta);
    let y = 0;
    const curl = toeCurl(theta);
    for (let k = 0; k < sole.length; k += 3) {
      const depth = sole[k],
        z = sole[k + 1],
        weight = sole[k + 2];
      if (!curl || !weight) {
        y = Math.max(y, depth * c + z * s);
        continue;
      }
      // Bend the support points around the same hinge used by the
      // rendered toe. During swing the leg solver adds its own lift.
      const r = -curl * weight;
      const d = 56 + (depth - 56) * cos(r) + (z - 60) * sin(r);
      const flexZ = 60 - (depth - 56) * sin(r) + (z - 60) * cos(r);
      y = Math.max(y, d * c + flexZ * s);
    }
    height.push(y);
    distance.push(i ? distance[i - 1] + (0.5 * (y + height[i - 1])) / rate : 0);
  }
  return (p) => {
    const x = clamp(p * rate + zero, 0, height.length - 1),
      i = Math.min(height.length - 2, Math.floor(x)),
      a = x - i;
    return [
      60 + mix(height[i], height[i + 1], a) - height[zero],
      mix(distance[i], distance[i + 1], a) - distance[zero],
    ];
  };
}
function legSolver(limb) {
  const { thigh, calf, foot } = limb;
  const a = calf.position.length(),
    b = foot.position.length();
  const rawUpper = calf.position.clone().normalize(),
    rawLower = foot.position.clone().normalize();
  const rest = calf.position.clone().add(foot.position).normalize();
  const pole0 = rawUpper.clone().projectOnPlane(rest).normalize();
  const s = Math.sign(thigh.position.x);
  const sole = foot.children[0],
    tilt = rocker(sole);
  const unturn = sole.quaternion.clone().invert();
  const origin = vec(),
    target = vec();
  const soleQ = new T.Quaternion();
  function aim(m, p, hips) {
    let [dy, dz] = (limb.rocker || tilt)(p.pitch);
    // Across level pitch the contact switches abruptly from toe to heel.
    // In the air keep the ankle on a smooth arc instead.
    if (p.float) {
      const u = sin(p.pitch);
      const h = 60 * cos(p.pitch) + 22 * u + Math.hypot(72 * u, 6.2);
      dy = mix(dy, h, p.float);
    }
    target.set(p.x + dz * sin(p.yaw), dy + p.lift, p.z + dz * cos(p.yaw));
    soleQ.setFromEuler(new T.Euler(p.pitch, p.yaw, 0, 'YXZ')).multiply(unturn);
    origin.copy(thigh.position).applyQuaternion(hips.quaternion);
    origin.x += hips.position.x;
    origin.z += hips.position.z;
    const horizontal = (target.x - origin.x) ** 2 + (target.z - origin.z) ** 2;
    // Keep a slight, continuous bend at full extension, without scaling
    // either bone. Both feet limit the same pelvis before either is solved.
    return target.y - origin.y + Math.sqrt(Math.max(0, (a + b - 0.048 - 1.12 * m.w) ** 2 - horizontal));
  }
  function solve(m, hips) {
    origin.y += hips.position.y;
    const line = target.clone().sub(origin);
    const d = line.length();
    line.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const reach = Math.sqrt(Math.max(0, a * a - along * along));
    const pole = pole0
      .clone()
      .lerp(vec(0.113 * s, 0, 1), m.w)
      .projectOnPlane(line)
      .normalize();
    const knee = origin.clone().addScaledVector(line, along).addScaledVector(pole, reach);
    const high = new T.Quaternion().setFromUnitVectors(rawUpper, knee.clone().sub(origin).normalize());
    const low = new T.Quaternion().setFromUnitVectors(rawLower, target.clone().sub(knee).normalize());
    thigh.quaternion.copy(hips.quaternion).invert().multiply(high);
    calf.quaternion.copy(high).invert().multiply(low);
    foot.quaternion.copy(low).invert().multiply(soleQ);
  }
  return { aim, solve };
}
export function bindSteps(hips, bones) {
  const legs = bones.map(legSolver);
  return (m) => {
    if (!m) {
      hips.position.set(0, 298, 0);
      hips.quaternion.identity();
      for (const { thigh, calf, foot } of bones) {
        thigh.quaternion.identity();
        calf.quaternion.identity();
        foot.quaternion.identity();
      }
      return;
    }
    hips.position.set(m.x, m.y, m.z);
    hips.rotation.set(0, m.yaw, m.bank, 'YXZ');
    let y = m.y;
    for (const [i, leg] of legs.entries()) {
      const top = leg.aim(m, m.feet[i], hips);
      const width = 4 * m.w;
      const u = width ? clamp(1 - Math.abs(top - y) / width) : 0;
      y = Math.min(y, top) - width * u * u * 0.25;
    }
    hips.position.y = y;
    for (const leg of legs) leg.solve(m, hips);
  };
}
