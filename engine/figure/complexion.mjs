// Fine skin. Light wraps a little past the edge of a shape and comes out in
// the skin's own deep tone, thin parts let some through, the oily spots of a
// face shine more than the rest, and glasses throw a soft shadow. Nothing
// here knows a skin colour or a face: both arrive as numbers.
import * as T from 'three';
import { finish, tex, seed, mix, ramp } from '../motion/shape.mjs';
import { linear } from './pigment.mjs';

// The tone a skin turns to where it is deep or thin: its own hue, taken
// further. Peach goes red, brown goes redder, a blue creature stays blue.
export const deepTone = (colour) => { const c = linear(colour), top = Math.max(...c, 0.02); return c.map((v) => (v / top) ** 3); };

let pores;
function poreMaps() {
  if (pores) return pores;
  const size = 256, rand = seed(3568), noise = (n) => {
    const q = Float32Array.from({ length: n * n }, () => 2 * rand() - 1), at = (i, j) => q[((j + n) % n) * n + ((i + n) % n)];
    return (u, v) => { const a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), s = ramp(a - i, 0, 1), t = ramp(b - j, 0, 1); return mix(mix(at(i, j), at(i + 1, j), s), mix(at(i, j + 1), at(i + 1, j + 1), s), t); };
  };
  const fine = noise(96), mid = noise(41), wide = noise(9), field = new Float32Array(size * size);
  const map = tex(size, size, (u, v, x, y) => { const f = fine(u, v), m = mid(u, v); field[y * size + x] = 0.62 * f + 0.38 * m; const a = 250 + 2.6 * f + 2 * m + 1.6 * wide(u, v); return [a, a, a]; });
  const h = (x, y) => field[((y + size) % size) * size + ((x + size) % size)];
  const normalMap = tex(size, size, (u, v, x, y) => { const a = 0.34 * (h(x - 1, y) - h(x + 1, y)), b = 0.34 * (h(x, y - 1) - h(x, y + 1)), k = 127.5 / Math.hypot(a, b, 1); return [127.5 + a * k, 127.5 + b * k, 127.5 + k]; }, { color: false });
  return (pores = { map, normalMap });
}

const wrapped = T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `float nl = dot(geometryNormal, directLight.direction);
  vec3 past = max(vec3(0.), nl + reach) / ((1. + reach) * (1. + reach));
  float behind = max(0., -dot(directLight.direction, geometryViewDir));
  vec3 through = .53 * deep * (1. - abs(nl)) * behind * behind * thin;
  reflectedLight.directDiffuse += (mix(vec3(dotNL), past, .53) + through) * directLight.color * BRDF_Lambert(material.diffuseColor);`
);
if (wrapped === T.ShaderChunk.lights_physical_pars_fragment) throw Error('three.js changed its diffuse light, see complexion.mjs');

const parts = {
  body: 'thin = .05;',
  ear: 'thin = .16 + .4 * smoothstep(.48, .98, length(skinAt.xy / 37.));',
  hand: `thin = .1;
    float nail = smoothstep(.46, .71, nailAt.z), edge = length(nailAt.xy);
    float bed = (1. - smoothstep(.77, 1.1, edge)) * nail, fold = spot(vec2(edge, 0.), vec2(1., 0.), vec2(.165, 1.)) * nail;
    diffuseColor.rgb *= 1. - (1. - deep) * (.17 * fold + .06 * bed);
    roughnessFactor -= .22 * bed;`,
  face: `vec2 h = vec2(abs(skinAt.x), skinAt.y);
    float front = smoothstep(69., 127., skinAt.z);
    float tip = spot(h, vec2(0., 82. + glow.w), vec2(12., 10.)) * front, cheek = spot(h, vec2(eyesAt.x + 14., eyesAt.y - 40.), vec2(32., 24.)) * front;
    float lip = spot(h, vec2(0., eyesAt.z), vec2(28., 10.)) * front, brow = spot(h, vec2(0., 171.), vec2(70., 55.)) * front;
    thin = .016 + tip * .34 + cheek * .074;
    // The rims stand off the face, so their shadow slides away from the lamp
    // and blurs with the gap.
    vec2 ray = clamp(lampAt.xy / max(.56, lampAt.z), vec2(-1.), vec2(1.));
    float gap = clamp(155.8 - skinAt.z - (h.x - rims.x) * .135, 0., 56.), sigma = 2.7 + .13 * gap;
    vec2 q = skinAt.xy + gap * (.17 * ray + vec2(0., .056));
    float ring = length((vec2(abs(q.x), q.y) - vec2(rims.x, rims.y + specs.y)) / vec2(1., rims.w)) - rims.z;
    float shadow = exp(-ring * ring / (sigma * sigma)) * 4.9 / sigma * .3 + spot(h, vec2(0., rims.y + 6. + specs.y), vec2(15., 5.8)) * .11;
    diffuseColor.rgb *= exp(-(1.25 - .4 * deep) * shadow * front * specs.x);
    roughnessFactor = clamp(roughnessFactor - .3 * tip - .14 * cheek - .12 * lip - .1 * brow, .4, .89);`,
};

export function fineSkin(colour, name = 'Skin', { eyes, mouth, glasses, bright = 0, shine = 0, noseSize = 1, noseY = 0 } = {}) {
  const deep = deepTone(colour), fill = { value: 0.8 }, specs = { value: new T.Vector2(0, 0) }, made = new Map();
  const shared = {
    faceFill: fill, specs, glow: { value: new T.Vector4(bright, shine, noseSize, noseY) },
    deep: { value: new T.Vector3(...deep) }, reach: { value: new T.Vector3(...deep.map((v) => 0.17 + 0.22 * v)) },
    eyesAt: { value: new T.Vector3(eyes?.x ?? 60, eyes?.y ?? 108, mouth?.y ?? 42) },
    rims: { value: new T.Vector4(glasses?.x ?? 61, glasses?.y ?? 109, glasses?.r ?? 43, glasses?.tall ?? 0.96) },
  };
  function variant(part) {
    if (made.has(part)) return made.get(part);
    const m = finish(part === 'body' ? name : `${name}_${part[0].toUpperCase()}${part.slice(1)}`, new T.Color(colour), 0.76, 0.52, { ior: 1.4, ...poreMaps(), normalScale: new T.Vector2(0.38, 0.38) });
    Object.assign(m.userData, { skin: true, tile: 58 });
    // Kept off userData, which a model file would write out.
    m.live = { fill, specs, cast: glasses && glasses.shadow !== false ? 1 : 0 };
    m.variant = variant;
    made.set(part, m);
    m.customProgramCacheKey = () => 'muzimo/complexion/' + part;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      const vary = `varying vec3 skinAt, lampAt; ${part === 'hand' ? 'varying vec3 nailAt;' : ''}\n`;
      shader.vertexShader = vary + (part === 'hand' ? 'attribute vec3 nailUv;\n' : '') + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        skinAt = position; lampAt = normalize(vec3(-.53, .59, .61) * mat3(modelMatrix)); ${part === 'hand' ? 'nailAt = nailUv;' : ''}`);
      shader.fragmentShader = vary + `uniform float faceFill; uniform vec4 glow; uniform vec2 specs; uniform vec3 deep, reach, eyesAt; uniform vec4 rims; float thin;
        float spot(vec2 p, vec2 c, vec2 size) { vec2 d = (p - c) / size; return exp(-dot(d, d)); }\n` + shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', wrapped)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + parts[part])
        .replace('#include <opaque_fragment>', `
          vec3 toLens = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);
          float facing = clamp(dot(normal, toLens), 0., 1.);
          vec3 lum = vec3(.2126, .7152, .0722);
          float lit = dot(outgoingLight, lum) / max(.03, dot(diffuseColor.rgb, lum)), short1 = .9 + glow.x - lit, gap2 = .5 * (short1 + sqrt(short1 * short1 + .004));
          vec3 scatter = diffuseColor.rgb * mix(vec3(1.), sqrt(diffuseColor.rgb), .5);
          outgoingLight += scatter * gap2 * (.04 + ${part === 'face' ? '.86' : '.6'} * faceFill) * (.25 + .75 * facing);
          // What is left of the shade keeps the skin's deep tone, never grey.
          outgoingLight *= mix(vec3(1.), mix(vec3(1.), sqrt(deep), .3) * 1.03, smoothstep(.95, .45, lit));
          vec3 backBox = mat3(viewMatrix) * normalize(vec3(-.87, .55, -.62));
          outgoingLight += sqrt(diffuseColor.rgb) * mix(vec3(1.), deep, .55) * pow(1. - facing, 2.15) * max(dot(normal, backBox), 0.) * (.3 + 1.5 * thin);
          ${part === 'face' ? '// The wet spot on a button nose.\n          outgoingLight = mix(outgoingLight, vec3(1.), glow.y * spot(skinAt.xy, vec2(-1.5, 84.5 + glow.w), vec2(5.4, 4.4) * glow.z) * smoothstep(69., 127., skinAt.z));' : ''}
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), over = max(peak - .9, 0.);
          outgoingLight *= 1. - over * over / ((over + .12) * max(.01, peak));
          #include <opaque_fragment>`);
    };
    return m;
  }
  return variant('body');
}
