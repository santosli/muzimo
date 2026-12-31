import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { pose, gestures, applyGesture, cyclePose, gestureLength, fullBody, expressions } from '../motion/motion.mjs';
import { routeDistance, steps } from '../motion/locomotion.mjs';
import { settleStrands } from '../figure/strands.mjs';
import { createFigure } from '../figure/figure.mjs';
import { abilities } from '../figure/pack.mjs';
import { installRig } from '../motion/kinematics.mjs';
import { offered } from '../motion/contacts.mjs';
import { ramp, clamp, TAU, sin, cos } from '../motion/shape.mjs';

const scale = 0.001;
const home = () => pose(0, null, { front: true, mood: '0', amount: 0 });

// Save pure glTF TRS and named morph targets. No engine-specific material,
// vertex shader or animation extension is required to open the model.
function channels(model) {
  const rows = [];
  const add = (node, key, kind, multiplier = 1) => {
    const current = () => (key === 'morphTargetInfluences' ? node[key].slice() : node[key].toArray());
    rows.push({ id: node.name + '.' + key, read: current, defaults: current(), kind, multiplier });
  };
  model.root.traverse((o) => {
    if (o.isBone || o.name === 'Spectacles' || o.name.startsWith('Sleeve_Roll_') || model.hair.locks.has(o) || (model.hair.v15 && ['Fringe', 'Crown_Curl'].includes(o.name))) {
      add(o, 'position', T.VectorKeyframeTrack, scale);
      add(o, 'quaternion', T.QuaternionKeyframeTrack);
    }
    if (o.morphTargetInfluences?.length) add(o, 'morphTargetInfluences', T.NumberKeyframeTrack);
  });
  return rows;
}
function animations(model, take) {
  const clips = [];
  model.update(home());
  const keys = channels(model);
  function clip(name, duration, fn, rate = 30) {
    const n = Math.ceil(duration * rate);
    const times = [];
    const values = keys.map(() => []);
    for (let i = 0; i <= n; i++) {
      const t = (i * duration) / n;
      times.push(t);
      const fade = fn(t) ?? 1;
      keys.forEach(({ read, defaults, kind, multiplier }, j) => {
        let data = read();
        if (fade !== 1) {
          if (kind === T.QuaternionKeyframeTrack) {
            data = new T.Quaternion(...defaults).slerp(new T.Quaternion(...data), fade).toArray();
          } else data = data.map((v, k) => defaults[k] + fade * (v - defaults[k]));
        }
        values[j].push(...data.map((x) => multiplier * x));
      });
    }
    const tracks = [];
    keys.forEach(({ id, kind, defaults, multiplier }, index) => {
      const data = values[index];
      // A glTF player inherits static joint transforms, but an NLA stack
      // can fall back to identity between inactive actions. Key every bone
      // and cuff in each clip, including the held arms during a blink.
      const required =
        model.root.getObjectByName(id.split('.')[0])?.isBone ||
        id.startsWith('Sleeve_Roll_');
      if (!required && !data.some((v, i) => Math.abs(v - multiplier * defaults[i % defaults.length]) > 1e-7))
        return;
      tracks.push(new kind(id, times, data).optimize());
    });
    if (tracks.length) clips.push(new T.AnimationClip(name, duration, tracks));
  }
  clip('Idle', 9.2, (t) => {
    const p = pose(t, null, { front: true, mood: '0', amount: 0.53 });
    const a = (t * TAU) / 9.2;
    p.ParamBreath = 0.43 * (1 - cos(2 * a));
    p.ParamBodyAngleX = 0.46 * sin(a);
    p.ParamBodyAngleZ = 0.54 * sin(a);
    p.ParamBodyAngleY = 0.34 * sin(2 * a);
    p.ParamHairFront = 0.052 * sin(2 * a);
    p.ParamGestureR = -0.62;
    p.ParamGestureL = -0.26;
    model.update(p);
    return ramp(t, 0, 0.41) * ramp(t, 9.2, 8.7);
  });
  // Seated typing and the mug need their props, which stay in the studio.
  const has = abilities(model.pack);
  for (const name in gestures)
    if (offered(name, has) && name !== 'sip' && name !== 'deskKeys')
      clip(
        'Gesture_' + name,
        gestureLength(name),
        (t) => {
          model.update(applyGesture(home(), name, t, true));
        },
        fullBody(name) || name === 'wave' ? 60 : 40
      );
  for (const name of ['walk', 'run']) {
    // Use a complete left/right pair. These two loops have no start or
    // stop easing, so they can tile without a pause at the seam.
    clip(
      'Loop_' + name,
      2 * steps[name].beat,
      (t) => {
        model.update(cyclePose(home(), name, t));
      },
      60
    );
    clip(
      'Travel_' + name,
      gestureLength(name),
      (t) => {
        const p = applyGesture(home(), name, t, true);
        p.route = { z: p.gait?.travel ?? (t > 0 ? routeDistance(name) : 0) };
        model.update(p);
      },
      60
    );
  }
  for (const [name, { value }] of Object.entries(expressions)) {
    if (!value) continue;
    clip(
      'Face_' + name,
      1.75,
      (t) => {
        model.update(pose(0, null, { front: true, mood: String(value), amount: 0 }));
        return ramp(t, 0, 0.36) * ramp(t, 1.75, 1.28);
      },
      24
    );
  }
  if (take)
    clip('Speech', take.duration, (t) => {
      model.update(take.sample(t));
    });
  model.update(home());
  return clips;
}

// Two skins may have been cut with the arms held differently. They share one
// armature in a model file, so the second is moved into the first one's pose.
function repose(g, bones, inverses, shared) {
  const { position: p, normal: n, skinIndex: ids, skinWeight: w } = g.attributes, step = bones.map((_, i) => inverses[i].clone().invert().multiply(shared[i])), m = new T.Matrix4(), v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    m.elements.fill(0);
    for (let k = 0; k < 4; k++) { const q = w.getComponent(i, k), from = step[ids.getComponent(i, k)].elements; if (q) for (let e = 0; e < 16; e++) m.elements[e] += q * from[e]; }
    m.invert();
    v.fromBufferAttribute(p, i).applyMatrix4(m); p.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(n, i).transformDirection(m); n.setXYZ(i, v.x, v.y, v.z);
  }
}

// A shared armature rooted at the pelvis. Skin vertices use world-space bind
// positions and live at the scene root, as required by glTF readers.
function meters(model, name) {
  const scene = new T.Scene();
  scene.name = name;
  const root = model.root;
  scene.add(root);
  root.updateMatrixWorld(true);
  const bones = [],
    skins = [];
  root.traverse((o) => {
    if (o.isBone) bones.push(o);
    if (o.isSkinnedMesh) skins.push(o);
  });
  const inv = bones.map((o) => o.matrixWorld.clone().invert());
  // Skins that also change shape keep their pose; the others give way.
  const claimed = new Set(), order = [...skins].sort((a, b) => !!b.geometry.morphAttributes.position?.length - !!a.geometry.morphAttributes.position?.length);
  for (const o of order) {
    const old = o.skeleton, g = o.geometry;
    g.applyMatrix4(o.bindMatrix);
    let moved = false;
    old.bones.forEach((b, i) => {
      const k = bones.indexOf(b);
      if (!claimed.has(k)) { claimed.add(k); inv[k] = old.boneInverses[i].clone(); }
      else if (inv[k].elements.some((e, j) => Math.abs(e - old.boneInverses[i].elements[j]) > 1e-4)) moved = true;
    });
    if (moved) repose(g, old.bones, old.boneInverses, old.bones.map((b) => inv[bones.indexOf(b)]));
    const ind = g.attributes.skinIndex.array;
    const weights = g.attributes.skinWeight.array;
    const idx = old.bones.map((b) => bones.indexOf(b));
    for (let j = 0; j < ind.length; j++) ind[j] = weights[j] > 0 ? idx[ind[j]] : 0;
    scene.add(o);
  }
  model.legs.group.removeFromParent();
  for (const m of inv) for (let i = 12; i < 15; i++) m.elements[i] *= scale;
  const rig = new T.Skeleton(bones, inv);
  for (const o of skins) o.bind(rig, new T.Matrix4());
  scene.traverse((o) => {
    o.position.multiplyScalar(scale);
    if (!o.isMesh) return;
    const g = o.geometry;
    for (const att of [g.attributes.position, ...(g.morphAttributes.position || [])]) {
      for (let i = 0; i < att.array.length; i++) att.array[i] *= scale;
    }
    const c = g.attributes.color;
    if (c) {
      // Hair keeps a fourth number for the studio's own shading.
      const rgb = new Uint8Array(3 * c.count);
      for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) rgb[3 * i + k] = Math.round(255 * clamp(c.array[c.itemSize * i + k]));
      if (!rgb.every((n) => n === 255)) g.setAttribute('color', new T.Uint8BufferAttribute(rgb, 3, true));
      else g.deleteAttribute('color');
    }
    if (!o.material.map) g.deleteAttribute('uv');
    const normal = g.attributes.normal;
    for (let i = 0; i < normal.count; i++) {
      const j = i * 3,
        a = normal.array;
      if (a[j] * a[j] + a[j + 1] * a[j + 1] + a[j + 2] * a[j + 2] < 1e-8) normal.setXYZ(i, 0, 0, 1);
    }
    // Unlike a live WebGL derivative, the cloth's tangent basis must
    // travel with the normal map in a portable glTF file.
    if (o.material.normalMap && !g.attributes.tangent && g.attributes.uv) {
      // A rounded box comes as loose triangles; the tangents need a list.
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      g.computeTangents();
      const tangents = g.attributes.tangent,
        n = new T.Vector3(),
        t = new T.Vector3();
      for (let i = 0; i < tangents.count; i++) {
        t.fromBufferAttribute(tangents, i);
        if (t.lengthSq() > 0.99) continue;
        n.fromBufferAttribute(normal, i);
        if (Math.abs(n.y) < 0.92) t.set(0, 1, 0);
        else t.set(1, 0, 0);
        t.cross(n).normalize();
        tangents.setXYZW(i, t.x, t.y, t.z, 1);
      }
    }
  });
  scene.updateMatrixWorld(true);
  return scene;
}
// Three's PNG encoders finish asynchronously. Keep their trailing buffer
// views in image order so the same take gets the same file fingerprint
// even if the normal map takes longer than the small iris prints.
export function packGLB(buffer) {
  const type = 'model/gltf-binary';
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const end = 20 + view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)));
  const images = doc.images ?? [];
  const first = doc.bufferViews.length - images.length;
  const ids = images.map((image) => image.bufferView);
  if (!images.length || ids.every((id, i) => id === first + i)) return new Blob([bytes], { type });
  // Leave an unexpected layout untouched, e.g. a future exporter placing
  // a geometry buffer between textures or sharing an image buffer view.
  if (
    !ids
      .slice()
      .sort((a, b) => a - b)
      .every((id, i) => id === first + i)
  )
    return new Blob([bytes], { type });
  let offset = doc.bufferViews[first].byteOffset;
  const start = end + 8;
  const payload = [bytes.subarray(end, start + offset)];
  const textures = ids.map((id) => doc.bufferViews[id]);
  for (const [i, texture] of textures.entries()) {
    const { byteOffset, byteLength } = texture;
    if (texture.buffer !== 0 || byteLength % 4) return new Blob([bytes], { type });
    payload.push(bytes.subarray(start + byteOffset, start + byteOffset + byteLength));
    doc.bufferViews[first + i] = { ...texture, byteOffset: offset };
    images[i].bufferView = first + i;
    offset += byteLength;
  }
  if (start + offset !== bytes.length) return new Blob([bytes], { type });
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const size = Math.ceil(json.length / 4) * 4;
  const head = bytes.slice(0, 20),
    fields = new DataView(head.buffer);
  fields.setUint32(8, 20 + size + 8 + offset, true);
  fields.setUint32(12, size, true);
  return new Blob([head, json, new Uint8Array(size - json.length).fill(32), ...payload], { type });
}
export async function exportModel(studio, { look, view = {}, take = null, name = 'Character' }) {
  const live = studio.figure(look), model = createFigure(live.pack), shaded = [];
  // The contact shading was worked out on the live figure. Parts are built in
  // the same order every time, so it can be copied across.
  live.model.root.traverse((o) => { if (o.isMesh && !o.name.match(/^(Prop|Desk|Key|Seat|Mug)/)) shaded.push(o); });
  const meshes = [];
  model.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const source = new Map(shaded.map((o) => [o.name, o]));
  for (const o of meshes) {
    const from = source.get(o.name)?.geometry.attributes.color, to = o.geometry.attributes.color;
    if (from && to && from.array.length === to.array.length) to.array.set(from.array);
    o.geometry.deleteAttribute('flow');
    o.geometry.deleteAttribute('windowOcclusion');
  }
  settleStrands(meshes);
  installRig(model, null);
  model.face.glasses.visible = view.glasses !== false;
  const update = model.update, free = { ...view, pins: [] };
  model.update = (p) => update(p, p.clock != null ? view : free);
  model.update(home());
  const omit = [];
  model.root.traverse((n) => { if (!n.visible) omit.push(n); });
  for (const n of omit) n.removeFromParent();
  const clips = animations(model, take), scene = meters(model, name);
  const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false, trs: true });
  return packGLB(bytes);
}
