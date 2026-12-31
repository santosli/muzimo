import { PI, TAU, sin, cos, clamp, ramp, mix, profile, bell } from './shape.mjs';

// Measurements are in the sculpt's millimetres. A beat is one footfall.
// The first step leaves a still stance. The last brings the feet together.
export const steps = {
  walk: { duration: 3, beat: 0.5, count: 5, length: 169, lag: 0.48, planted: 1.17, lead: 0.25 },
  run: { duration: 2.8, beat: 19 / 60, count: 7, length: 242, lag: 0.265, planted: 0.72, lead: 17 / 60 },
  jump: { duration: 1.75 },
};
export const fullBody = (name) => Object.hasOwn(steps, name);
export function routeDistance(name) {
  const spec = steps[name];
  return spec?.length ? (spec.count - 1) * spec.length : 0;
}
const walkingFoot = profile([
  [0, 0.465],
  [0.05, 0.47],
  [0.22, 0.59],
  [0.46, 0.28],
  [0.73, -0.065],
  [0.857, -0.185],
  [0.947, -0.176],
  [1, -0.176],
]);
const runningFoot = profile([
  [0, 0.54],
  [0.042, 0.55],
  [0.25, 1.091],
  [0.478, 0.874],
  [0.71, 0.092],
  [0.867, -0.109],
  [0.958, -0.079],
  [1, -0.079],
]);
const brakingFoot = profile([
  [0, 0.54],
  [0.045, 0.55],
  [0.246, 0.917],
  [0.476, 0.763],
  [0.72, 0.259],
  [0.911, 0.044],
  [0.99, 0.001],
  [1, 0],
]);
const soften = (x) => x * x * x * (10 + x * (6 * x - 15));
const directions = [-1, 1];

// Integral of a trapezoidal velocity envelope. The camera can follow this
// distance exactly, or keep the true ground displacement in a travel take.
function advance(u, n, lag) {
  const start = 2 * lag - 1;
  if (u < 1) return Math.max(0, u - start) ** 2 / (4 * (1 - lag));
  if (u < n - 1) return u - lag;
  return n - 1 - Math.max(0, n - 1 + 2 * lag - u) ** 2 / (4 * lag);
}

function stride(name, t, cycle) {
  const run = name === 'run';
  const { duration, lead, beat, length, planted, lag, count } = steps[name];
  const u = cycle ? t / beat : (t - lead) / beat;
  const reach = (k) => length * (cycle ? k : clamp(k, 0, count - 1));
  const travel = length * (cycle ? u - lag : advance(u, count, lag));
  const w = cycle ? 1 : ramp(t, 0, lead + 0.21) * ramp(t, duration, lead + beat * (count - 1) + 0.02);
  const swing = cycle ? 1 : ramp(u, -0.11, 0.91) * ramp(u, count + 0.1, count - 1.09);
  const footfall = cos(PI * u);
  const support = cos(PI * (u - (run ? 0.34 : 0.51)));
  const roll = run ? 0.54 : 0.465,
    heel = run ? -0.079 : -0.176;
  const foot = (s) => {
    // Double support spans successive heel strikes for walking. In a run
    // the previous foot has left the ground before the next strike.
    const parity = s > 0 ? 0 : 1;
    const k = 2 * Math.floor((u - parity) / 2) + parity;
    const first = !cycle && k < 0,
      last = !cycle && k >= count - 1;
    const start = first ? 0.06 : k + planted;
    const end = k + 2;
    const q = clamp((u - start) / (end - start));
    const airborne = q > 0 && q < 1 && !last;
    const z0 = reach(k),
      z1 = reach(end);
    const place = (index) => (cycle || (index > 0 && index < count - 1) ? [54, run ? 0.054 : 0.092] : [62, 0.226]);
    const [width, angle] = place(k);
    let x = width,
      yaw = angle,
      pitch = 0,
      z = z0,
      lift = 0;
    const back = !cycle && k <= 0;
    if (airborne) {
      const phase = run ? mix(soften(q), ramp(q, 0, 1), 0.43) : ramp(q, 0, 1);
      const arc = sin(PI * q);
      const [next, turn] = place(end);
      const final = !cycle && end === count;
      z = mix(z0, z1, phase);
      x = mix(width, next, phase) + arc * (run ? 3 : 2.6);
      yaw = mix(angle, turn, phase);
      pitch = (run ? runningFoot : walkingFoot)(q);
      if (first) pitch *= (run ? 0.46 : 0.63) * ramp(q, 0, 0.46) + ramp(q, 0.53, 0.78) * (run ? 0.54 : 0.37);
      if (final) pitch = run ? brakingFoot(q) : pitch * ramp(q, 1, 0.61);
      // As the leg folds, let the heel recover under the hip before
      // extending the knee. The trailing shoe clears the floor toe first.
      z -= (run ? (final ? -18 : first ? 22 : 57) : final ? 9 : 22) * arc ** 2;
      if (run) z -= (first || final ? 6 : 31) * sin(TAU * q) * arc;
      lift = arc ** 1.65 * (run ? 42 : 16) * (1 + 0.21 * cos(PI * q));
      if (first || final) lift *= 0.67;
      if (run && final) lift *= 0.62;
      lift += (run ? 16 : 4) * ramp(q, 0.5, 0.74) * ramp(q, 1, 0.745);
      if (first) lift += 9 * arc ** 2;
    } else if (!first) {
      const age = u - k;
      if (!back && (cycle || k < count)) pitch = heel * ramp(age, run ? 0.16 : 0.225, 0);
      if (!last) pitch += roll * ramp(age, run ? 0.267 : 0.75, planted);
    }
    return {
      x: s * x,
      z: z - travel,
      pitch,
      yaw: yaw * s,
      lift,
      float: airborne ? ramp(q, 0, 0.24) * ramp(q, 1, 0.806) : 0,
      grounded: !airborne,
    };
  };
  let descent;
  if (run) {
    const a = u - Math.floor(u),
      time = beat * (1 - planted);
    // A short ballistic flight joins two compression phases at matching speed.
    const rise = (9810 * time * time) / 8,
      push = (4 * rise) / (1 - planted);
    const compression = sin((PI * a) / planted);
    descent =
      a < planted
        ? -16 - ((push * planted) / PI) * compression * (1 - 0.291 * compression)
        : -16 + (4 * rise * (a - planted) * (1 - a)) / (1 - planted) ** 2;
  } else {
    descent = -12.6 - 8.25 * cos(TAU * (u - 0.095));
  }
  const x = support * (run ? 10.5 : 19) * w;
  const y = 298 + w * descent;
  const bank = (run ? 0.029 : 0.041) * support * w;
  const twist = (run ? 0.143 : 0.104) * cos(PI * (u + 0.06)) * swing;
  const lean = (run ? 0.129 : 0.038) * w + (run ? 0.023 : 0.011) * w * sin(TAU * u);
  const arms = directions.map((s) => {
    const f = -s * cos(PI * (u + (run ? 0.143 : 0.034))) * swing;
    const trailing = -s * cos(PI * (u + (run ? 0.082 : -0.046))) * swing;
    return run
      ? {
          upper: -0.279 + 0.553 * f,
          lower: 1.163 + 0.619 * trailing,
          spread: 0.361 + 0.043 * (1 - f * f),
          side: 0.076 - 0.145 * f,
          palm: 1.104 - 0.626 * s * cos(PI * (u + 0.038)) * swing,
          swivel: 0.18,
          shrug: 0.039 + 0.036 * trailing,
        }
      : {
          upper: 0.004 + 0.431 * f,
          lower: 0.304 + 0.515 * trailing,
          spread: 0.365 + 0.017 * f,
          side: 0.185 - 0.116 * f,
          palm: 0.264 - 0.515 * s * cos(PI * (u - 0.117)) * swing,
          swivel: 0.092,
          shrug: 0.038 + 0.031 * trailing,
        };
  });
  return {
    name,
    w,
    travel,
    x,
    y,
    z: -(run ? 10 : 8) * w,
    yaw: -(run ? 0.128 : 0.108) * footfall * swing,
    bank,
    twist,
    lean,
    roll: -bank * 0.8,
    nod: w * (run ? 0.016 : 0.009) * cos(TAU * (u - 0.123)),
    hair: w * (run ? 0.187 : 0.074) * sin(TAU * (u - 0.136)),
    feet: directions.map(foot),
    arms,
  };
}

// A shared takeoff and landing on the balls of both feet. Hip and ankle
// paths are separate so a tucked knee does not move the centre of flight.
const off = 0.675,
  land = 0.975;
const rise = 99,
  edge = 9.2,
  speed = (4 * rise) / (land - off);
const jumpCurves = {
  // Back-swing, stretch through the takeoff, fold, absorb, recover.
  hips: profile([
    [0, 0],
    [0.115, -0.45],
    [0.434, -53],
    [0.503, -49],
  ]),
  fall: profile([
    [1.094, -51],
    [1.141, -54],
    [1.208, -43],
    [1.421, -0.5],
    [1.568, -1.9],
    [1.75, 0],
  ]),
  back: profile([
    [0, 0],
    [0.415, -53],
    [0.58, -34],
    [0.675, -6],
    [0.82, -3],
    [0.975, -5],
    [1.145, -52],
    [1.42, 0],
    [1.75, 0],
  ]),
  body: profile([
    [0, 0],
    [0.145, 0.021],
    [0.448, 0.224],
    [0.64, 0.023],
    [0.76, -0.045],
    [0.9, 0.01],
    [1.124, 0.217],
    [1.43, -0.01],
    [1.75, 0],
  ]),
  upper: profile([
    [0, 0.06],
    [0.1, 0.089],
    [0.37, -0.781],
    [0.469, -0.52],
    [0.627, 1.122],
    [0.811, 2.01],
    [0.935, 1.512],
    [1.13, 0.298],
    [1.297, -0.278],
    [1.518, 0.119],
    [1.75, 0.06],
  ]),
  lower: profile([
    [0, 0.235],
    [0.13, 0.291],
    [0.399, -0.524],
    [0.515, 0.064],
    [0.688, 1.957],
    [0.817, 2.66],
    [0.984, 1.499],
    [1.161, 0.795],
    [1.345, 0.005],
    [1.591, 0.282],
    [1.75, 0.235],
  ]),
  sole: profile([
    [0, 0],
    [0.545, 0],
    [0.612, 0.054],
    [0.675, 0.309],
    [0.79, 0.656],
    [0.89, 0.56],
    [0.975, 0.301],
    [1.065, 0],
    [1.75, 0],
  ]),
};
function jump(t) {
  const a = clamp((t - off) / (land - off));
  const arc = 4 * a * (1 - a);
  const w = ramp(t, 0, 0.288) * ramp(t, 1.75, 1.34);
  const curves = jumpCurves;
  // Ease into and out of the airborne parabola with continuous velocity.
  const push = (x, span, depth, v) => {
    const end = edge + depth;
    const q = clamp(x / span);
    return -depth + end * q * q * (3 - 2 * q) + span * q * (1 - q) * (v * (1 - q) - speed * q);
  };
  const dy =
    t < 0.503
      ? curves.hips(t)
      : t < off
        ? push(t - 0.503, off - 0.503, 49, 4 / 0.069)
        : t < land
          ? edge + rise * arc
          : t < 1.094
            ? push(1.094 - t, 1.094 - land, 51, 3 / 0.047)
            : curves.fall(t);
  const twinge = bell(t - 0.45, 0.16) + bell(t - 1.145, 0.14);
  const arms = directions.map((s) => ({
    upper: curves.upper(t + 0.008 * s),
    lower: curves.lower(t + 0.009 * s),
    spread: 0.405 + 0.569 * bell(t - 0.817, 0.173),
    side: 0.25 + 0.432 * bell(t - 0.842, 0.187),
    palm: curves.lower(t - 0.024 + 0.01 * s) - 0.089 * bell(t - 0.83, 0.29),
    swivel: 0.13,
    shrug: 0.29 * bell(t - 0.803, 0.203) + 0.058 * twinge,
  }));
  return {
    name: 'jump',
    w,
    x: 0,
    y: 298 + dy,
    z: curves.back(t),
    yaw: 0,
    bank: 0,
    twist: 0,
    lean: curves.body(t),
    roll: 0,
    nod: 0.041 * twinge - 0.047 * bell(t - 0.717, 0.16),
    hair:
      0.16 * bell(t - 0.569, 0.083) -
      0.207 * bell(t - 0.778, 0.115) +
      0.245 * bell(t - 1.092, 0.13) -
      0.048 * bell(t - 1.33, 0.1),
    travel: 0,
    arms,
    feet: directions.map((s) => ({
      x: s * (62 + 3.7 * arc),
      z: -(72 + 6 * s) * arc ** 1.72,
      pitch: curves.sole(t),
      yaw: s * 0.226,
      lift: arc * (75 + arc * (48 + 4 * s) - 69 * Math.exp(-3.6 * arc)),
      grounded: t <= off || t >= land,
    })),
  };
}

export function locomotion(name, t, cycle = false) {
  if (!cycle && (t <= 0 || t >= steps[name].duration)) return null;
  return name === 'jump' ? jump(t) : stride(name, t, cycle);
}
