import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Group } from 'three';
import { makeHair } from '../engine/figure/hair.mjs';
import { applyWindow, applyOcclusion } from '../engine/groom/occlusion.mjs';
import { root } from './paths.mjs';

// Compare the independently built trees, including the bind transforms.
export async function verifyGroom(dir, original, packed) {
  const { dressHair } = await import(dir + '/groom-sheen.mjs');
  const upstream = await import(dir + '/occlusion.mjs');
  const cache = f => readFileSync(dir + '/../tmp/cache/' + f + '.txt', 'utf8');
  dressHair(original);
  upstream.applyOcclusion(original.root, cache('form-light'));
  upstream.applyWindow(original.root, cache('window-form'));
  const spec = (await import(root + '/characters/muzi/character.mjs')).default.hair;
  const local = makeHair(new Group(), spec);
  const data = inflateSync(packed);
  applyOcclusion(local.group, data.subarray(0, data.length / 4));
  applyWindow(local.group, data.subarray(data.length / 4));
  const list = hair => {
    const nodes = [];
    hair.group.traverse(o => nodes.push(o));
    return nodes;
  };
  const a = list(original.hair), b = list(local);
  assert.equal(a.length, b.length);
  const match = (x,y,label) => assert.ok(Buffer.from(x.buffer,x.byteOffset,x.byteLength).equals(Buffer.from(y.buffer,y.byteOffset,y.byteLength)),label);
  const seen = new Set();
  for(const [i, o] of a.entries()) {
    const t = b[i];
    assert.equal(o.name,t.name);
    if (!o.isMesh) continue;
    if(o.geometry.index) match(o.geometry.index.array,t.geometry.index.array,o.name+' index');
    for(const [key,v] of Object.entries(o.geometry.attributes)) match(v.array,t.geometry.attributes[key].array,o.name+' '+key);
    if(seen.has(o.material))continue;
    seen.add(o.material);
    for (const k of ['roughness','anisotropy','specularIntensity','anisotropyRotation'])assert.equal(o.material[k],t.material[k]);
    assert.deepEqual(o.material.color.toArray(),t.material.color.toArray());
    for(const k of ['map','normalMap','roughnessMap'])match(o.material[k].image.data,t.material[k].image.data,o.name+' '+k);
  }
  for(const k of [0,1,-1,0.35,0]){
    const p = { ParamHairFront:k, ParamMood:Math.abs(k), follow:{crownX:k*2,crownY:k,fringeX:-k*4,fringeY:k*3} };
    original.hair.update(p);
    local.update(p);
    for(const [i,o] of a.entries()){
      o.updateMatrix(); b[i].updateMatrix();
      assert.deepEqual(o.matrix.elements,b[i].matrix.elements,o.name);
    }
  }
  console.log('Matched mesh buffers, baked fields, textures and five pose samples.');
}
