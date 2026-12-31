// Soft contact shading, worked out on the graphics card when a figure is
// built. The character is photographed from sixty-odd directions; a vertex
// that few of them can see sits in a fold, under the hair or behind a collar.
// The answer is multiplied into the vertex colours, so it costs nothing per
// frame and travels with an exported model.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { vec, clamp } from '../motion/shape.mjs';
import { borrowed } from '../figure/strands.mjs';
import { deepTone } from '../figure/complexion.mjs';

// Drawn features lie on the skin. They neither cast nor collect a shadow.
const drawn = /^(Eye|Lash|Lower_Lash|Eyelid|Eyebrow|Mouth|Upper_Lip|Lower_Lip|Oral|Tongue|Teeth|Lens|Blush|Mark)/;
const skipped = (o) => drawn.test(o.name) || o.material.transparent || o.material.userData.flat || borrowed.has(o);

function collect(root) {
  const parts = [];
  let count = 0, corners = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.normal || skipped(o)) return;
    const n = o.geometry.attributes.position.count, m = o.geometry.index?.count ?? n;
    parts.push({ o, n, m, at: count });
    count += n;
    corners += m;
  });
  const side = Math.ceil(Math.sqrt(count));
  const place = new Float32Array(side * side * 4), face = new Float32Array(side * side * 4), index = new Uint32Array(corners);
  const v = vec(), nm = new T.Matrix3(), box = new T.Box3();
  let cursor = 0;
  for (const { o, n, m, at } of parts) {
    const { position, normal } = o.geometry.attributes, idx = o.geometry.index;
    nm.getNormalMatrix(o.matrixWorld);
    // A collar or a ribbon has two faces and may show either one.
    const thin = o.material.side === T.DoubleSide ? 1 : 0;
    for (let i = 0; i < n; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v);
      else v.fromBufferAttribute(position, i);
      v.applyMatrix4(o.matrixWorld);
      box.expandByPoint(v);
      const k = (at + i) * 4;
      place[k] = v.x, place[k + 1] = v.y, place[k + 2] = v.z, place[k + 3] = 1;
      v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      face[k] = v.x, face[k + 1] = v.y, face[k + 2] = v.z, face[k + 3] = thin;
    }
    for (let i = 0; i < m; i++) index[cursor++] = at + (idx ? idx.getX(i) : i);
  }
  return { parts, count, side, place, face, index, ball: box.getBoundingSphere(new T.Sphere()) };
}

// Average each vertex with its neighbours to hide the finite number of views.
function relax(value, index, rounds) {
  const sum = new Float32Array(value.length), near = new Uint16Array(value.length);
  while (rounds--) {
    sum.fill(0);
    near.fill(0);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i + 1], c = index[i + 2];
      sum[a] += value[b] + value[c], sum[b] += value[c] + value[a], sum[c] += value[a] + value[b];
      near[a] += 2, near[b] += 2, near[c] += 2;
    }
    for (let i = 0; i < value.length; i++) if (near[i]) value[i] = 0.5 * value[i] + (0.5 * sum[i]) / near[i];
  }
}

const full = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export function visibility(renderer, root, { rays = 72, size = 640 } = {}) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const set = collect(root);
  if (!set.count) return null;
  const { side, ball } = set;
  const texture = (data) => {
    const t = new T.DataTexture(data, side, side, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  };
  const place = texture(set.place), face = texture(set.face);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(set.place, 4), 3, 0));
  geometry.setIndex(new T.BufferAttribute(set.index, 1));
  const frame = { centre: { value: ball.center }, radius: { value: ball.radius * 1.02 }, across: { value: vec() }, up: { value: vec() }, light: { value: vec() } };
  const uniforms = 'uniform vec3 centre, across, up, light; uniform float radius;\n';
  const caster = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: frame, side: T.DoubleSide, colorWrite: false,
    vertexShader: uniforms + 'void main() { vec3 p = (position - centre) / radius; gl_Position = vec4(dot(p, across), dot(p, up), -dot(p, light), 1.); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
  }));
  caster.frustumCulled = false;
  const scene = new T.Scene(), eye = new T.Camera();
  scene.add(caster);
  const photo = new T.WebGLRenderTarget(size, size, { depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType) });
  const plain = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false };
  const sum = new T.WebGLRenderTarget(side, side, plain), out = new T.WebGLRenderTarget(side, side, { ...plain, type: T.UnsignedByteType });
  const gather = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: { ...frame, place: { value: place }, face: { value: face }, depth: { value: photo.depthTexture }, texel: { value: 1 / size } },
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false,
    vertexShader: full,
    fragmentShader: uniforms + `varying vec2 at; uniform sampler2D place, face, depth; uniform float texel;
    void main() {
      vec4 f = texture2D(face, at);
      vec3 n = f.xyz;
      float c = dot(n, light), back = c < 0. ? f.w : 0.;
      if (back > 0.) { n = -n; c = -c; }
      if (c <= .02) discard;
      vec3 p = (texture2D(place, at).xyz + n * 2.6 - centre) / radius;
      vec2 q = vec2(dot(p, across), dot(p, up)) * .5 + .5;
      float z = .5 - .5 * dot(p, light) - .0012, open = 0.;
      for (int i = 0; i < 4; i++) {
        vec2 o = vec2(i < 2 ? -.75 : .75, i == 0 || i == 3 ? -.75 : .75) * texel;
        open += step(z, texture2D(depth, q + o).r) * .25;
      }
      gl_FragColor = back > 0. ? vec4(0., 0., c * open, c) : vec4(c * open, c, 0., 0.);
    }`,
  }));
  const settle = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: { sum: { value: sum.texture } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: full,
    fragmentShader: 'varying vec2 at; uniform sampler2D sum; void main() { vec4 s = texture2D(sum, at); float a = s.g > 0. ? s.r / s.g : 1., b = s.a > 0. ? s.b / s.a : 0.; gl_FragColor = vec4(vec3(max(a, b)), 1.); }',
  }));
  const kept = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new T.Color()), alpha: renderer.getClearAlpha() };
  renderer.setClearColor(0, 0);
  renderer.autoClear = false;
  renderer.setRenderTarget(sum);
  renderer.clear();
  for (let i = 0; i < rays; i++) {
    // An even spread over the sphere, counted a little heavier from above.
    const y = 1 - (2 * (i + 0.5)) / rays, a = i * 2.399963, r = Math.sqrt(1 - y * y), light = frame.light.value.set(r * Math.cos(a), clamp(y + 0.16, -1, 1), r * Math.sin(a)).normalize();
    frame.across.value.set(light.z, 0, -light.x);
    if (frame.across.value.lengthSq() < 1e-6) frame.across.value.set(1, 0, 0);
    frame.across.value.normalize();
    frame.up.value.crossVectors(light, frame.across.value);
    renderer.setRenderTarget(photo);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(sum);
    gather.render(renderer);
  }
  renderer.setRenderTarget(out);
  settle.render(renderer);
  const pixels = new Uint8Array(side * side * 4);
  renderer.readRenderTargetPixels(out, 0, 0, side, side, pixels);
  renderer.setRenderTarget(kept.target);
  renderer.setClearColor(kept.colour, kept.alpha);
  renderer.autoClear = kept.auto;
  const value = new Float32Array(set.count);
  for (let i = 0; i < set.count; i++) value[i] = pixels[4 * i] / 255;
  relax(value, set.index, 2);
  for (const o of [place, face, geometry, caster.material, photo.depthTexture, photo, sum, out, gather.material, settle.material]) o.dispose();
  return { parts: set.parts, value };
}

export function shadeFigure(renderer, root) {
  const result = visibility(renderer, root);
  if (!result) return false;
  // The arms hang against the body while this is measured. Baked in, that
  // shadow would show as a dark patch as soon as one is raised, so an arm
  // mostly keeps the shading it has on its own.
  const alone = new Map(), arms = [];
  root.traverse((o) => { if (/^Shoulder_[LR]$/.test(o.name)) arms.push(o); });
  for (const arm of arms) {
    const own = visibility(renderer, arm, { rays: 40, size: 384 });
    for (const part of own?.parts ?? []) alone.set(part.o, own.value.subarray(part.at, part.at + part.n));
  }
  const strands = [];
  root.traverse((o) => { if (borrowed.has(o)) strands.push(o); });
  const given = new Map(strands.map((o) => [o.parent, null]));
  for (const { o, n, at } of result.parts) {
    if (o.material.userData.bakedGroom) continue;
    const kept = given.has(o) ? new Float32Array(n) : null;
    if (kept) given.set(o, kept);
    const colour = o.geometry.attributes.color, { skin, hair, shade = 1 } = o.material.userData, own = alone.get(o);
    // Light that gets through skin comes out in its deep tone, which on most
    // people is warm.
    const deep = o.material.variant ? deepTone('#' + o.material.color.getHexString()).map((v) => 0.17 * v - 0.03) : skin ? [0.2, 0, -0.05] : o.material.userData.shadow ?? [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const seen = own ? Math.max(result.value[at + i], 0.15 * result.value[at + i] + 0.85 * own[i]) : result.value[at + i];
      const k = 1 - clamp(seen * 1.12);
      const a = hair ? (1 - 0.88 * shade * k ** 0.95) ** 1.25 : skin ? 1 - (o.material.name === 'Skin_Face' ? 0.4 : 0.62) * k ** 1.05 : 1 - 0.74 * k ** 0.92;
      if (kept) kept[i] = a;
      colour.setXYZ(i, colour.getX(i) * (a + deep[0] * k), colour.getY(i) * (a + deep[1] * k), colour.getZ(i) * (a + deep[2] * k));
      if (colour.itemSize === 4) colour.setW(i, colour.getW(i) * a);
    }
    colour.needsUpdate = true;
  }
  for (const o of strands) {
    const kept = given.get(o.parent), colour = o.geometry.attributes.color, borrow = borrowed.get(o);
    if (kept) for (let i = 0; i < borrow.length; i++) { const a = 0.28 + 0.72 * kept[borrow[i]]; colour.setXYZW(i, colour.getX(i) * a, colour.getY(i) * a, colour.getZ(i) * a, colour.getW(i) * a); }
    colour.needsUpdate = true;
  }
  return true;
}
