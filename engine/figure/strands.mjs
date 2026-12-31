// Combed hair. A lock is still one readable shape, but its surface is dyed in
// fine traces, a layer of real strands lies on top, and a few of them come
// loose along the outline. Light runs across the strands wherever the lamps
// are. Every colour is the character's own: nothing here assumes a hue.
import * as T from 'three';
import { vec, mesh, coat, mix, clamp, ramp, bell, sin, cos, abs, PI, TAU, tex, seed, finish } from '../motion/shape.mjs';

// The dye stays below white, so the pigment is lifted by the same amount.
export const middle = 226, lift = 1 / ((middle / 255) ** 2.2);

// Nested traces: neighbouring strands travel together for part of a lock,
// separate, and join again further along.
let printed;
function comb() {
  if (printed) return printed;
  const w = 1024, h = 256, rand = seed(61903), n = w * h;
  const table = Array.from({ length: 7 }, (_, i) => Float32Array.from({ length: 12 << i }, () => rand() + rand() - 1));
  const dye = (i, u) => { const p = table[i], x = (u + 4) * p.length, j = Math.floor(x); return mix(p[j % p.length], p[(j + 1) % p.length], ramp(x - j, 0, 1)); };
  const value = new Float32Array(n), rough = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = (y + 0.5) / h, k = y * w + x;
    const a = u + 0.004 * sin(TAU * (u * 4 + v)) + 0.0023 * cos(TAU * (u * 9 - v)), f = a + 0.0017 * cos(TAU * (v - u * 13)) + 0.00055 * sin(TAU * (u * 61 + v));
    const wide = 0.36 * dye(0, a) + 0.32 * dye(1, a + 0.03) + 0.35 * dye(2, a), mid = 0.51 * dye(3, f) + 0.49 * dye(4, f), hair = 0.67 * dye(5, f) + 0.33 * dye(6, f);
    const fleck = 0.5 + 0.5 * sin(TAU * (v + u * 29));
    value[k] = clamp(middle + 13 * wide + 21 * mid + (25 + 13 * fleck) * hair, 150, 255);
    rough[k] = clamp(214 - 9 * wide - 11 * mid - 24 * hair, 150, 255);
  }
  const map = tex(w, h, (_, v, x, y) => { const b = value[y * w + x]; return [b, b, b]; });
  const normalMap = tex(w, h, (_, v, x, y) => { const d = (value[y * w + ((x + w - 1) % w)] - value[y * w + ((x + 1) % w)]) * 0.0062; return [127.5 + 127.5 * d, 128, 127.5 + 127.5 * Math.sqrt(1 - d * d)]; }, { color: false });
  const roughnessMap = tex(w, h, (_, v, x, y) => [0, rough[y * w + x], 0], { color: false });
  return (printed = { map, normalMap, roughnessMap, metalnessMap: roughnessMap });
}

// In the studio the lift sits in the vertex colours, which may pass 1. A
// model file cuts them off there, and pale hair would turn grey: hand the
// lift to the print instead.
let bright;
// What the silk shader does with a shaded spot, for programs without it.
function shadeOf(rgb, seen) {
  const p = rgb.map((v) => clamp(v / Math.max(seen, 0.002))), top = Math.max(0.02, ...p), pale = ramp(0.25 * p[0] + 0.6 * p[1] + 0.15 * p[2], 0.16, 0.62);
  const day = ramp(0.86 * ramp(seen, 0.1, mix(0.72, 0.94, pale)), 0.12, 0.9);
  const power = mix(3.4, 1.1, ramp(1 - Math.min(...p) / top, 0.2, 0.8));
  return p.map((v) => mix(v * mix(1, Math.max((v / top) ** power, 0.42 * pale), mix(0.3, 1, pale)) * mix(0.25, 0.72, pale), v, day));
}
export function settleStrands(meshes) {
  const done = new Set();
  for (const { material, geometry } of meshes) {
    if (!material.userData.combed || done.has(geometry)) continue;
    done.add(geometry);
    const c = geometry.attributes.color;
    for (let i = 0; i < c.count; i++) {
      const rgb = [c.getX(i) / lift, c.getY(i) / lift, c.getZ(i) / lift];
      c.setXYZ(i, ...(material.userData.silk ? shadeOf(rgb, c.getW(i)) : rgb));
    }
    if (!bright) {
      const { width, height, data } = comb().map.image;
      bright = tex(width, height, (u, v, x, y) => { const b = (data[4 * (y * width + x)] * 255) / middle; return [b, b, b]; });
    }
    material.map = bright;
  }
}

// The head and tail lobes of a strand, taken from the lamps themselves, so
// the bands of light travel when a lamp or the camera moves.
const helpers = `
varying vec4 vColour; varying vec3 vAlong, vSurface, vHeadAt; varying float vDepth;
vec3 strandLight(vec3 L, vec3 flux, vec3 V, vec3 N, vec3 along, vec3 hue) {
  vec3 H = normalize(L + V + 1.e-5);
  float shine = max(0., dot(N, H)), across = dot(along, H), exposure = smoothstep(-.16, .7, dot(N, L));
  float graze = 1. - clamp(dot(N, V), 0., 1.);
  float core = exp(-77. * (across - .138) * (across - .138)) * pow(shine, 14.);
  float bloom = exp(-17. * (across - .083) * (across - .083)) * pow(shine, 5.5);
  float second = exp(-23. * (across + .138) * (across + .138)) * pow(shine, 5.);
  float edge = pow(graze, 2.7) * max(0., dot(N, L)) * (.21 + .79 * exp(-27. * across * across));
  float through = smoothstep(-.08, .55, -dot(L, V)) * smoothstep(.38, .93, dot(N, L)) * pow(graze, 1.38);
  float power = dot(flux, vec3(.25, .54, .21));
  vec3 lamp = mix(flux, vec3(power), .69) * (.16 + .974 * inversesqrt(.059 + power));
  // The first reflection has the colour of the lamp. What went through the
  // strand and came back carries the pigment.
  return lamp * (exposure * (core * vec3(.17) + second * hue * .055 + bloom * hue * .035) + edge * mix(vec3(1.), hue, .5) * .15 + through * hue * .2);
}
`;
// `free` is for hair that grows on a part of its own, an ear or a tail:
// there is no skull underneath to take the broad light from.
// `silk` paints hair the way an illustrator does: a deep tone of the same
// pigment between the strands and where locks overlap, the pigment itself,
// and a pale tone where a crest meets the light. Nothing is ever greyed.
const silken = (gloss, loose) => `
      vec3 V = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);
      vec3 along = normalize(vAlong + 1.e-5), scalp = normalize(vHeadAt), face = normalize(vSurface);
      ${loose ? 'face *= sign(dot(face, scalp) + 1.e-5);' : ''}
      vec3 N = normalize(mix(face, scalp, ${loose ? '.55' : '.36'}));
      // These two lamps mostly follow the viewer, or the back of the head would
      // be all shade.
      vec3 aimA = normalize(vec3(-.36, .78, .62)), aimB = normalize(vec3(.62, .5, .55));
      vec3 lampA = normalize(mix(mat3(viewMatrix) * aimA, aimA, .8)), lampB = normalize(mix(mat3(viewMatrix) * aimB, aimB, .8));
      vec3 hue = purePigment / max(.02, max(purePigment.r, max(purePigment.g, purePigment.b)));
      float ink = clamp((sampledDiffuseColor.r * ${lift.toFixed(3)} - 1.) * 3.4, -1., 1.), pale = smoothstep(.16, .62, dot(purePigment, vec3(.25, .6, .15)));
      float open = smoothstep(.1, mix(.72, .94, pale), seenHere), day = smoothstep(-.95, .68, dot(N, lampA)) * .8 + smoothstep(-.6, .8, dot(N, lampB)) * .2;
      float tone = open * mix(.5, 1., day) + .36 * ink;
      // A tint turns towards its hue in the shade; a full colour only darkens.
      float strong = 1. - min(hue.r, min(hue.g, hue.b)), most = max(purePigment.r, max(purePigment.g, purePigment.b));
      vec3 deep = purePigment * mix(vec3(1.), max(pow(hue, vec3(mix(3.4, 1.1, smoothstep(.2, .8, strong)))), vec3(.42 * pale)), mix(.3, 1., pale)) * mix(.25, .72, pale);
      vec3 base = mix(deep, purePigment, smoothstep(.12, 1.06, tone));
      vec3 H = normalize(lampA + V);
      float across = dot(along, H), shine = max(0., dot(N, H));
      float wash = exp(-7. * (across - .06) * (across - .06)) * pow(shine, 3.), band = exp(-46. * (across - .1) * (across - .1)) * pow(shine, 7.);
      float rimmed = pow(1. - clamp(abs(dot(face, V)), 0., 1.), 2.4) * max(0., dot(N, lampA)) * .55;
      float light = open * mix(1.7, 1., pale) * ${gloss.toFixed(3)} * (max(0., .5 + .9 * ink) * wash + max(0., .5 + 1.1 * ink) * band + rimmed + (1. - pale) * max(0., .5 + ink) * pow(max(0., dot(face, lampA)), 2.));
      // Dark hair shines in its own colour. White on it would look like dust.
      vec3 paleTone = mix(purePigment * (1. + 2.6 * (1. - most)), vec3(1.), mix(.03 + .47 * smoothstep(.03, .8, most), .86, pale));
      vec3 painted = mix(base, paleTone, clamp(light, 0., 1.));
      // The scene still colours it: a warm lamp warms it, dusk dims it.
      vec3 scene = totalDiffuse / max(vec3(.02), diffuseColor.rgb);
      outgoingLight = painted * mix(vec3(1.), clamp(scene, .4, 1.25), .3);
      #include <opaque_fragment>`;
export function strandMaterial({ gloss = 1, soft = 0, loose = false, free = false, silk = false } = {}) {
  const m = finish(loose ? 'Hair_Strands' : 'Hair', 0xffffff, loose ? 0.73 : 0.65, loose ? 0.2 : 0.32, { ...comb(), side: loose ? T.DoubleSide : T.FrontSide });
  Object.assign(m.userData, { hair: true, combed: true, strands: loose, ...(silk && { silk: true }) });
  const f = (v) => v.toFixed(3);
  m.customProgramCacheKey = () => ['muzimo/strands', gloss, soft, loose, free, silk].join('/');
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec4 flow; varying vec4 vColour; varying vec3 vAlong, vSurface, vHeadAt; varying float vDepth;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vColour = color; vDepth = position.z;
      ${loose ? `// A ribbon turns about its own line to face the camera, so a strand
      // on the outline is as wide as one in the middle and never breaks up.
      vec3 middle = position - cross(flow.xyz, objectNormal) * flow.w;
      vec3 seenFrom = isPerspectiveMatrix(projectionMatrix) ? -(modelViewMatrix * vec4(middle, 1.)).xyz : vec3(0., 0., 1.);
      vec3 broad = cross(flow.xyz, seenFrom * mat3(modelViewMatrix));
      transformed = middle + broad * inversesqrt(max(dot(broad, broad), 1.e-6)) * flow.w;` : ''}
      vAlong = mat3(modelViewMatrix) * flow.xyz;
      vSurface = normalMatrix * objectNormal;
      vHeadAt = ${free ? 'vSurface' : 'mat3(modelViewMatrix) * normalize((position - vec3(0., 173., -2.)) / vec3(186., 170., 158.))'};`);
    // The vertex colour arrives already darkened by its fold, and the fourth
    // number says by how much. Take that out again: a deep place in hair is
    // the pigment seen several times over, richer rather than greyer.
    if (silk) {
      shader.fragmentShader = helpers + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float seenHere = clamp(vColour.a, .06, 1.);
      // A place nothing reaches still has the hair's own colour.
      vec3 purePigment = clamp(vColour.rgb / (max(vColour.a, .002) * ${f(lift)}), 0., 1.);`).replace('#include <opaque_fragment>', silken(gloss, loose));
      return;
    }
    shader.fragmentShader = helpers + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float seen = clamp(vColour.a, .06, 1.), open = smoothstep(.12, .86, seen);
      diffuseColor.rgb = pow(clamp(diffuseColor.rgb / seen, 0., 1.), vec3(1. + ${f(0.75 + 0.2 * soft)} * (1. - open))) * mix(${f(0.5 + 0.1 * soft)}, 1., open);`).replace('#include <opaque_fragment>', `
      vec3 V = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);
      vec3 along = normalize(vAlong + 1.e-5), scalp = normalize(vHeadAt), face = normalize(vSurface);
      ${loose ? 'face *= sign(dot(face, scalp) + 1.e-5);' : ''}
      vec3 grain = normal * sign(dot(normal, face) + 1.e-5);
      vec3 N = normalize(mix(mix(face, grain, .69), scalp, ${loose ? '.45' : '.245'}));
      vec3 pigment = diffuseColor.rgb, hue = pigment / max(.02, max(pigment.r, max(pigment.g, pigment.b)));
      float ink = sampledDiffuseColor.r * ${f(lift)} - 1.;
      vec3 bright = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          bright += strandLight(directionalLights[i].direction, directionalLights[i].color, V, N, along, hue);
        }
        #pragma unroll_loop_end
      #endif
      float top = max(0., dot(N, mat3(viewMatrix) * normalize(vec3(-.36, .82, .52))));
      vec3 base = mix(totalDiffuse, pigment * (${f(0.44 + 0.36 * soft)} + ${f(0.5 - 0.2 * soft)} * top), ${f(0.44 + 0.3 * soft)});
      base *= clamp(1. + .66 * ink, .76, 1.16) * mix(.86, 1.03, smoothstep(.03, .83, dot(face, scalp)));
      float response = open * mix(.55, 1., smoothstep(-.47, .11, dot(scalp, V))) * ${f(loose ? 0.8 * gloss : gloss)};
      vec3 glint = (bright * clamp(1. + 1.4 * ink, .62, 1.36) + reflectedLight.indirectSpecular * .5) * response;
      outgoingLight = base + glint / (1. + glint * 1.2);
      #include <opaque_fragment>`);
  };
  return m;
}

// The centre line of a lock with its own frame. Centre and direction are
// smoothed together: a lock wider than the inside of its bend would
// otherwise fold back on itself. `size(t)` gives half width, half depth, roll.
export function strandGuide(points, axis, size) {
  const curve = new T.CatmullRomCurve3(points.map((p) => vec(p[0], p[1], p[2])), false, 'centripetal'), steps = 72, frames = [];
  const span = 0.75 / (points.length - 1), weights = Array.from({ length: 9 }, (_, j) => bell(j - 4, 2.6)), all = weights.reduce((a, b) => a + b);
  const smooth = (t) => {
    const out = vec(), width = Math.min(span, t, 1 - t);
    for (let j = -4; j <= 4; j++) out.addScaledVector(curve.getPoint(clamp(t + (width * j) / 4)), weights[j + 4]);
    return out.divideScalar(all);
  };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = smooth(t), v = smooth(clamp(t + 0.016)).sub(smooth(clamp(t - 0.016))).normalize();
    const n = typeof axis === 'function' ? axis(p, t).clone() : vec(...axis);
    n.addScaledVector(v, -v.dot(n));
    if (n.lengthSq() < 0.002) n.copy(frames.at(-1)?.n ?? vec(0, 1, 0));
    n.normalize();
    if (i && n.dot(frames[i - 1].n) < 0) n.negate();
    n.applyAxisAngle(v, size(t).roll ?? 0);
    frames.push({ p, n, v, x: vec().crossVectors(v, n).normalize() });
  }
  return (t) => {
    const a = clamp(t) * steps, i = Math.min(steps - 1, Math.floor(a)), k = a - i, blend = (name) => frames[i][name].clone().lerp(frames[i + 1][name], k);
    const v = blend('v').normalize(), p = blend('p');
    if (t > 1) p.addScaledVector(v, (t - 1) * curve.getLength());
    return { p, v, n: blend('n').normalize(), x: blend('x').normalize(), ...size(clamp(t)) };
  };
}

// Too thin to be measured for contact shading: a strand takes over what its
// lock receives at the nearest corner. Kept off the mesh, or an exported
// model would carry the list along.
export const borrowed = new WeakMap();
// Each strand is a real tapered ribbon that carries the light of its lock.
function ribbons(parent, m, paths, dye, root = 0.8) {
  let count = 0, cells = 0;
  for (const { samples } of paths) count += 2 * samples.length, cells += 6 * (samples.length - 1);
  const array = (n) => new Float32Array(n * count), xyz = array(3), normal = array(3), flow = array(4), rgba = array(4), uv = array(2), index = new Uint32Array(cells), borrow = new Uint32Array(count);
  let at = 0, cell = 0;
  for (const { samples, radius, shade } of paths) {
    const size = samples.length - 1;
    let before;
    samples.forEach(({ p, n, u, v, near }, i) => {
      const t = i / size, along = samples[Math.min(size, i + 1)].p.clone().sub(samples[Math.max(0, i - 1)].p).normalize(), across = vec().crossVectors(along, n);
      if (across.lengthSq() < 1e-6) across.crossVectors(along, abs(along.y) > 0.7 ? vec(1, 0, 0) : vec(0, 1, 0));
      across.normalize();
      if (before && before.dot(across) < 0) across.negate();
      before = across;
      const up = vec().crossVectors(across, along).normalize(), wide = radius * (0.2 + 0.8 * ramp(t, 0, 0.144) * (1 - 0.518 * t) * ramp(t, 1, 0.665) ** 0.71);
      const k = shade * (root + (1 - root) * ramp(t, 0, root < 0.8 ? 0.34 : 0.27)), c = dye(v, p.y);
      for (const s of [-1, 1]) {
        xyz.set([p.x + across.x * s * wide, p.y + across.y * s * wide, p.z + across.z * s * wide], 3 * at);
        normal.set([up.x, up.y, up.z], 3 * at);
        flow.set([along.x, along.y, along.z, s * wide], 4 * at);
        rgba.set([c[0] * k * lift, c[1] * k * lift, c[2] * k * lift, Math.min(1, k)], 4 * at);
        uv.set([u + s * wide * 0.0028, v], 2 * at);
        borrow[at++] = near;
      }
      if (i) index.set([at - 4, at - 3, at - 2, at - 3, at - 1, at - 2], cell), cell += 6;
    });
  }
  const g = new T.BufferGeometry();
  for (const [name, data, n] of [['position', xyz, 3], ['normal', normal, 3], ['flow', flow, 4], ['color', rgba, 4], ['uv', uv, 2]]) g.setAttribute(name, new T.BufferAttribute(data, n));
  g.setIndex(new T.BufferAttribute(index, 1));
  const o = mesh(parent, parent.name + '_Strands', g, m);
  borrowed.set(o, borrow);
  return o;
}

// One lock: a shallow folded body, the strands on it, and the loose ones.
export function combLock(parent, name, inks, guide, { dye, rand, under = 0.45, strands = 1, loose = 0.5, crease = 1, long = 200, silk = false, free = false }) {
  const wide = Math.max(...[0.2, 0.4, 0.6, 0.8].map((t) => guide(t).w)), nu = wide > 14 ? 30 : 20, nv = Math.round(clamp(long / 6, 16, 44)), cap = 3;
  // A lock that stands free is seen from behind too, so strands go all round.
  const all = under >= 1, spanned = all ? TAU : 3.2, dim = silk ? (all ? 0.1 : 0.2) * crease : all ? 0 : 0.13 * crease;
  const phase = rand() * TAU, start = rand(), frequency = clamp(wide / 26, 0.22, 1.2);
  // Shallow grooves that wander a little and die out before both ends.
  const fold = (a, t) => {
    const b = a + 0.11 * sin(6 * t + phase) + 0.027 * sin(13 * t + 3 * a), cut = 0.14 * bell(sin(2 * b + phase), 0.21) + 0.072 * bell(sin(4.5 * b - 0.53 * phase), 0.172);
    return 1 + (0.102 * sin(3 * b + phase) + 0.067 * cos(6 * b - 0.74 * phase) - cut) * ramp(t, 0.04, 0.23) * ramp(t, 1, 0.81);
  };
  const height = (a) => (cos(a) > 0 ? cos(a) : cos(a) * under), u0 = (a, t) => start + frequency * (a / TAU + 0.5 + 0.009 * sin(5 * t + phase) + 0.009 * sin(2 * a + t * 4));
  const frames = Array.from({ length: nv + 1 }, (_, j) => guide(j / nv)), rows = nv + 2 * cap, flow = new Float32Array(4 * (nu + 1) * (rows + 1)), rgba = new Float32Array(flow.length);
  const body = coat(parent, name, inks[0], nu, rows, (u, _, i, j) => {
    const at = clamp(j - cap, 0, nv), t = at / nv, { p, n, x, v, w, d } = frames[at], a = TAU * (u - 0.5), turn = ((j - cap - at) * PI * 0.5) / cap, round = cos(turn), on = Math.min(w, d) * sin(turn) * 0.71;
    const f = fold(a, t), side = round * w * (sin(a) * (1 + 0.21 * (f - 1)) + 0.026 * sin(4 * a + phase + 6 * t) * ramp(t, 0, 0.2)), rise = round * d * height(a) * f;
    const k = (silk ? (free ? 0.62 : 0.26) + (free ? 0.38 : 0.74) * ramp(t, 0, 0.32) : 0.6 + 0.4 * ramp(t, 0, 0.25)) * (1 - dim * (1 - cos(a))) * (0.9 + 0.1 * ramp(t, 1, 0.86)) * (1 + 0.087 * sin(7 * a + 0.78 * cos(8 * t) + phase) + 0.55 * crease * (f - 1));
    const at4 = 4 * (j * (nu + 1) + i), y = p.y + x.y * side + n.y * rise + v.y * on, c = dye(t, y);
    flow.set([v.x, v.y, v.z, t], at4);
    rgba.set([c[0] * k * lift, c[1] * k * lift, c[2] * k * lift, clamp(k)], at4);
    return [p.x + x.x * side + n.x * rise + v.x * on, y, p.z + x.z * side + n.z * rise + v.z * on, null, u0(a, t), t];
  }, { wrap: true });
  body.geometry.setAttribute('flow', new T.BufferAttribute(flow, 4));
  body.geometry.setAttribute('color', new T.BufferAttribute(rgba, 4));
  const nearest = (a, t) => (cap + Math.round(clamp(t) * nv)) * (nu + 1) + Math.round(clamp((all ? a / TAU - Math.round(a / TAU) : clamp(a, -1.25, 1.25) / TAU) + 0.5) * nu);

  const lean = all ? 1 : 0.63, paths = [], count = Math.round(clamp(wide * 2.9, 14, 90) * strands * (all ? 1.7 : 1)), knots = Math.round(clamp(long / 11, 9, 22));
  for (let j = 0; j < count; j++) {
    const a = ((j + 0.84 * rand()) / count - 0.5) * spanned, cluster = sin(a * 9 + phase) + 0.52 * cos(a * 15.8 - phase), rogue = j % 16 === 5, reaches = j % 5 !== 2, edge = !all && abs(a) > 1.16, size = clamp(wide / 24, 0.35, 1);
    const first = rand() * 0.082 + 0.004, last = reaches ? 0.86 + rand() * 0.14 + 0.02 * cluster - 0.05 * abs(sin(a)) + (rogue ? 0.05 : 0) : 0.61 + rand() * 0.27, sweep = 0.047 * (rand() - 0.5) + 0.106 * sin(a * 4.2 + phase);
    const raise = silk ? (0.45 + 0.5 * rand() + (rogue ? 3 * loose : 0)) * size : (0.9 + rand() ** 1.62 * (rogue ? 1 + 8 * loose : edge ? 3.2 : 1.9) + 0.6 * cluster) * size;
    const spread = 4.6 * size * (0.64 * sin(a) + 0.35 * (rand() - 0.5) + 0.27 * sin(a * 7 + phase)), turn = 4.6 * size * (0.49 * cos(a) + 0.42 * (rand() - 0.5) + 0.32 * sin(a * 6.14)), samples = [];
    for (let k = 0; k <= knots; k++) {
      const v = k / knots, t = mix(first, last, v), g = guide(t), angle = a + sweep * sin(v * 3.38) + 0.035 * sin(6 * v + a * 11 + phase), tail = reaches ? ramp(t, 0.6, 1) : 0;
      const rise = -1.4 * (1 - ramp(v, 0.021, 0.135)) + raise * sin(v * PI) ** 0.849 - (reaches ? 0 : 4 * size * ramp(v, 0.71, 1));
      const p = g.p.clone().addScaledVector(g.x, sin(angle) * (g.w + rise) + tail * spread).addScaledVector(g.n, height(angle) * g.d * fold(angle, t) + cos(angle) * rise + tail * turn);
      samples.push({ p, n: g.n.clone().multiplyScalar(cos(angle * lean)).addScaledVector(g.x, sin(angle * lean)).normalize(), u: u0(angle, t), v: t, near: nearest(angle, t) });
    }
    paths.push({ samples, radius: (0.3 + rand() ** 1.18 * 0.55) * (rogue ? 0.5 : 1) * mix(0.8, 1, size) * (silk ? 0.8 : 1), shade: silk ? 0.62 + 0.4 * rand() + 0.05 * cluster : 0.91 + 0.15 * rand() + 0.02 * cluster });
  }
  // Loose hairs leave from inside the lock, so a nod never bares a root.
  for (let j = 0; j < Math.round(5 * loose * clamp(wide / 16, 0.4, 1.4)); j++) {
    const begin = 0.2 + 0.25 * rand(), end = 1 - 0.2 * rand(), sign = rand() < 0.5 ? -1 : 1, angle = sign * (1.15 + 0.3 * rand()), out = (3 + 5 * rand()) * clamp(wide / 20, 0.5, 1.2), wander = rand() * TAU, samples = [];
    for (let k = 0; k <= 36; k++) {
      const t = k / 36, f = mix(begin, end, t), g = guide(f), crest = sin(PI * t) ** 1.24, free = ramp(t, 0.55, 1), a = angle + 0.19 * sin(5 * t + wander), far = out * (crest * 0.8 + free * 0.9) - 2.4 * ramp(t, 0.25, 0);
      const p = g.p.clone().addScaledVector(g.x, sin(a) * (g.w + far)).addScaledVector(g.n, cos(a) * (g.d + far * 0.6) + crest * 1.6 * sin(6 * t + wander));
      samples.push({ p, n: g.n.clone().multiplyScalar(0.68).addScaledVector(g.x, sign * 0.65).normalize(), u: u0(a, f), v: clamp(f), near: nearest(a, f) });
    }
    paths.push({ samples, radius: 0.26 + 0.2 * rand(), shade: 1 + 0.08 * rand() });
  }
  if (paths.length) ribbons(body, inks[1], paths, dye, silk ? (free ? 0.66 : 0.3) : 0.8);
  return body;
}

// Short fur over any surface: ears, tails, collars. It lies along the
// surface's own second direction and takes the colour it grows on.
export function furOn(surface, m, { count = 900, length = 12, lift: raise = 0.35, width = 0.5, bend = 0.5, seed: from = 7, where } = {}) {
  const g = surface.geometry, { position, normal, uv, color } = g.attributes, index = g.index, rand = seed(from), faces = index.count / 3, sum = new Float32Array(faces);
  const corner = (f) => [0, 1, 2].map((k) => index.getX(3 * f + k)), point = (attribute, i) => vec().fromBufferAttribute(attribute, i);
  let total = 0;
  for (let f = 0; f < faces; f++) { const [a, b, c] = corner(f).map((i) => point(position, i)); total += b.clone().sub(a).cross(c.clone().sub(a)).length(); sum[f] = total; }
  const paths = [], dyes = [];
  for (let tries = 0; paths.length < count && tries < count * 6; tries++) {
    const pick = rand() * total;
    let lo = 0, hi = faces - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sum[mid] < pick) lo = mid + 1; else hi = mid; }
    const ids = corner(lo), [a, b, c] = ids.map((i) => point(position, i)), r = Math.sqrt(rand()), q = rand(), weight = [1 - r, r * (1 - q), r * q];
    const p = a.clone().multiplyScalar(weight[0]).addScaledVector(b, weight[1]).addScaledVector(c, weight[2]), n = ids.reduce((v, i, k) => v.addScaledVector(point(normal, i), weight[k]), vec()).normalize();
    const tone = [0, 1, 2].map((k) => color.array[color.itemSize * ids[0] + k]);
    if (where && !where(p, n, tone)) continue;
    // The direction in which the second surface number grows.
    const e1 = b.clone().sub(a), e2 = c.clone().sub(a), v1 = uv.getY(ids[1]) - uv.getY(ids[0]), v2 = uv.getY(ids[2]) - uv.getY(ids[0]), flat = e1.clone().cross(e2), along = flat.clone().cross(e1).multiplyScalar(v2).sub(flat.clone().cross(e2).multiplyScalar(v1)).normalize();
    if (!(along.lengthSq() > 0.5)) continue;
    const across = vec().crossVectors(n, along), drift = (rand() - 0.5) * 0.7, far = length * (0.6 + 0.7 * rand()), up = raise * (0.6 + 0.8 * rand()), samples = [], u = rand();
    for (let k = 0; k <= 3; k++) { const t = k / 3; samples.push({ p: p.clone().addScaledVector(along, far * t).addScaledVector(across, far * drift * t * t).addScaledVector(n, far * up * (t - bend * t * t) - 0.6), n: n.clone(), u, v: t, near: ids[0] }); }
    paths.push({ samples, radius: width * (0.7 + 0.6 * rand()), shade: 0.95 + 0.1 * rand() });
    dyes.push(tone);
  }
  let turn = -1, before;
  const o = ribbons(surface, m, paths, (v) => { if (v === 0 && before !== 0) turn++; before = v; return dyes[Math.min(turn, dyes.length - 1)]; });
  return o;
}
