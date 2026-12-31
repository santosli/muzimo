// Finite response of a damped spring, sampled on the audio clock. The
// impulse at age t is proportional to exp(-z*w*t) sin(w*sqrt(1-z²)*t).
// Integrating a velocity against that kernel gives the lag in mm. This
// has no persistent frame state: slow motion, seeking and drawing two
// different costumes at the same time all return identical deformations.
import { clamp } from './shape.mjs';

const dt = 1 / 30,
  depth = 11;
function response(w, damping) {
  const damped = w * Math.sqrt(1 - damping * damping);
  const weights = Array.from({ length: depth }, (_, i) => {
    const age = (i + 0.5) * dt;
    return Math.exp(-age * damping * w) * Math.sin(damped * age);
  });
  const norm = dt * weights.reduce((a, b) => a + b);
  return weights.map((x) => x / norm);
}
const crown = response(17.6, 0.53),
  fringe = response(24, 0.64),
  cloth = response(20.5, 0.71);

// Use rib cage rotation after compensation by the neck, and accelerations
// local to the stage. A camera cut or a change to travel never pumps a curl.
function input(p) {
  const g = p.gait;
  const yaw = p.ParamBodyAngleX * 0.019;
  return [
    yaw + p.ParamNeckTurn * 0.415 + p.ParamAngleX * 0.0047 + (g?.twist || 0) * 0.19 + (g?.x || 0) * 0.0022,
    p.ParamAngleZ * 0.006 + p.ParamBodyAngleZ * 0.01 + (g?.roll || 0) * 0.4,
    -p.ParamAngleY * 0.0096 + p.ParamBodyAngleY * 0.0095 + (g?.nod || 0) + (g?.lean || 0) * 0.09,
    (g?.y ?? 298) - 298 + p.ParamBreath * 2.2,
    yaw + (g?.twist || 0) - (g?.yaw || 0) + (g?.x || 0) * 0.003,
    (g?.lean || 0) + p.ParamBodyAngleY * 0.0095,
  ];
}
const limit = (x, n) => n * Math.tanh(x / n);
export function withInertia(p, earlier) {
  let prev = input(p),
    tx = 0,
    ty = 0,
    fx = 0,
    fy = 0,
    hem = 0,
    lift = 0;
  for (let i = 0; i < depth; i++) {
    const old = input(earlier((i + 1) * dt));
    const yaw = prev[0] - old[0],
      roll = prev[1] - old[1],
      nod = prev[2] - old[2];
    const rise = prev[3] - old[3];
    tx += crown[i] * (yaw * -4.5 + roll * 9.1);
    ty += crown[i] * (nod * 2.1 - rise * 0.013);
    fx += fringe[i] * (yaw * -4.1 + roll * 5.8);
    fy += fringe[i] * (nod * 3.65 - rise * 0.011);
    hem += cloth[i] * ((prev[4] - old[4]) * -3.87);
    lift += cloth[i] * (-rise * 0.012 + (prev[5] - old[5]) * 2.81);
    prev = old;
  }
  p.follow = {
    crownX: limit(tx, 8.4),
    crownY: limit(ty, 7.3),
    fringeX: limit(fx, 5.7),
    fringeY: limit(fy, 5.3),
    hem: limit(hem, 5.9),
    lift: limit(lift, 6.1),
  };
  return p;
}

export function motionHistory(now, sample, time, cycle = false) {
  return withInertia(now, (lag) => sample(cycle ? time - lag : clamp(time - lag, 0, time)));
}
