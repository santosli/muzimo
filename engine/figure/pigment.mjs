// Materials shared by every figure. Colours arrive as CSS hex strings from
// a character pack, so none of the shaders may assume a particular hue.
import * as T from 'three';
import { finish, mat, tex, seed, mix, clamp } from '../motion/shape.mjs';
import { wovenCloth } from './loom.mjs';

export const linear = (hex) => new T.Color(hex).toArray();
export const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)));
export const shade = (c, k) => c.map((v) => v * k);

const before = (shader, code) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    code + '\n#include <opaque_fragment>'
  );
};
// White cloth in bright light still has to show its folds. Pull the top of the
// range down smoothly, keeping the hue.
const shoulder = `
  float crest = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), past = max(crest - .62, 0.);
  outgoingLight *= 1. - past * past / ((past + .5) * max(.01, crest));`;
const soften = (m, key) => {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader) => before(shader, shoulder);
  return m;
};
const sight = 'vec3 toLens = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);\n';

let grain;
function clayGrain() {
  if (grain) return grain;
  const rand = seed(3568);
  grain = tex(256, 256, () => {
    const a = 250 + (rand() + rand() - 1) * 6;
    return [a, a, a];
  });
  grain.repeat.set(8, 4);
  return grain;
}

// Skin: a wrapped diffuse edge in the skin's own hue, a soft shoulder in the
// highlights and a gentle fill under the chin. The fill is a view setting.
export function skinMaterial(colour, name = 'Skin') {
  const m = finish(name, new T.Color(colour), 0.72, 0.36, { ior: 1.4, map: clayGrain() });
  const fill = { value: 0.8 };
  m.userData.skin = true;
  m.userData.fill = fill;
  m.customProgramCacheKey = () => 'muzimo/skin';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.faceFill = fill;
    shader.fragmentShader = 'uniform float faceFill;\n' + shader.fragmentShader;
    before(
      shader,
      `${sight}
      float facing = clamp(dot(normal, toLens), 0., 1.);
      vec3 lum = vec3(.2126,.7152,.0722);
      float lit = dot(outgoingLight, lum) / max(.03, dot(diffuseColor.rgb, lum));
      float gap = .5 * ((.93 - lit) + sqrt((.93 - lit) * (.93 - lit) + .004));
      vec3 scatter = mix(diffuseColor.rgb, sqrt(diffuseColor.rgb) * diffuseColor.rgb, .5);
      outgoingLight += scatter * gap * (.30 + .42 * faceFill) * (.35 + .65 * facing);
      vec3 backBox = mat3(viewMatrix) * normalize(vec3(-.87,.55,-.62));
      outgoingLight += diffuseColor.rgb * vec3(1.,.72,.6) * pow(1. - facing, 2.4) * max(dot(normal, backBox), 0.) * .55;
      float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      float over = max(peak - .9, 0.);
      outgoingLight *= 1. - over * over / ((over + .12) * max(.01, peak));`
    );
  };
  return m;
}

// Hair: vinyl body with a band of light that runs across the strands. The
// tint of the band comes from the pigment, so blue hair never glints brown.
export function hairMaterial(name = 'Hair', { gloss = 1, streak = 1, shade = 1, soft = 0, side = T.FrontSide } = {}) {
  const m = finish(name, 0xffffff, 0.56, 0.3, { side });
  m.userData.hair = true;
  m.userData.shade = shade;
  m.customProgramCacheKey = () => 'muzimo/hair' + [gloss, streak, soft, side].join('/');
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 flow; varying vec3 vAlong; varying vec2 vLock; varying vec3 vHeadAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vAlong = mat3(modelViewMatrix) * flow.xyz;
        vLock = vec2(uv.x, flow.w);
        vHeadAt = mat3(modelViewMatrix) * normalize((position - vec3(0.,170.,-4.)) / vec3(170.,175.,165.));`
      );
    shader.fragmentShader =
      `varying vec3 vAlong; varying vec2 vLock; varying vec3 vHeadAt;
      float strandLobe(vec3 T, vec3 N, vec3 V, vec3 L, float shift, float tight) {
        vec3 H = normalize(L + V);
        float d = dot(normalize(T + N * shift), H);
        return pow(sqrt(max(0., 1. - d * d)), tight) * smoothstep(-.12, .55, dot(N, L));
      }\n` + shader.fragmentShader;
    before(
      shader,
      `${sight}
      vec3 along = normalize(vAlong + 1e-5);
      vec3 dome = normalize(vHeadAt);
      vec3 N = normalize(mix(normal, dome, .42));
      float u = vLock.x;
      float width = fwidth(u);
      float fine = sin(u * 151. + 1.9 * sin(u * 37.)) * (1. - smoothstep(.006, .02, width));
      float broad = sin(u * 50.3 + .8 * sin(vLock.y * 5.));
      vec3 keyL = mat3(viewMatrix) * normalize(vec3(-.42,.78,.62));
      vec3 sideL = mat3(viewMatrix) * normalize(vec3(.8,.5,.35));
      vec3 backL = mat3(viewMatrix) * normalize(vec3(-.75,.45,-.7));
      vec3 pigment = diffuseColor.rgb;
      vec3 tint = mix(pigment, vec3(1.), .34) * (.55 + .45 * inversesqrt(.12 + dot(pigment, vec3(.3,.5,.2))));
      float jitter = ${streak.toFixed(2)} * (.05 * broad + .045 * fine);
      float ring = strandLobe(along, N, toLens, keyL, .1 + jitter, 90.);
      float halo = strandLobe(along, N, toLens, keyL, -.12 + jitter, 22.);
      float second = strandLobe(along, N, toLens, sideL, .02 + jitter, 60.);
      float edge = pow(1. - clamp(dot(normal, toLens), 0., 1.), 3.);
      float open = smoothstep(.12, .8, vColor.a);
      outgoingLight = mix(outgoingLight, pigment * (${(0.42 + 0.46 * soft).toFixed(3)} + ${(0.5 - 0.34 * soft).toFixed(3)} * smoothstep(-.35, .9, dot(N, keyL))), ${(0.5 + 0.28 * soft).toFixed(3)});
      outgoingLight *= 1. + ${streak.toFixed(2)} * (.07 * fine + .05 * broad);
      outgoingLight += ${gloss.toFixed(2)} * open * tint * (.24 * ring + .1 * halo + .09 * second);
      outgoingLight += tint * edge * open * (.12 + .5 * max(0., dot(normal, backL)));`
    );
  };
  return m;
}

// Plain cloth, or one of the weaves in loom.mjs.
export function clothMaterial(name, colour, options = {}) {
  if (options.weave) return wovenCloth(name, colour, options);
  const { rough = 0.82, sheen = 0.3, side = T.FrontSide } = options;
  const m = finish(name, new T.Color(colour), rough, 0.25, {
    sheen,
    sheenRoughness: 0.55,
    sheenColor: new T.Color(colour).lerp(new T.Color(0xffffff), 0.5),
    side,
  });
  m.userData.cloth = true;
  return soften(m, 'muzimo/cloth');
}
export const plain = (name, colour, rough = 0.6, metal = 0, opts) => {
  const m = mat(name, new T.Color(colour), rough, metal, opts);
  return metal > 0.3 || opts?.transparent ? m : soften(m, 'muzimo/plain');
};
