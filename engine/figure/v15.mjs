import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import { Color } from 'three';
import { createGroom } from '../groom/hair.mjs';
import { dressHair } from '../groom/groom-sheen.mjs';
import { installGroom } from '../groom/groom-light.mjs';
import { shadeWindow } from '../groom/window.mjs';
import { applyWindow, applyOcclusion } from '../groom/occlusion.mjs';

let fields;
export function muziHair(head, spec, shell, extras) {
  const hair = createGroom(head);
  dressHair({ hair });
  const materials = new Set();
  hair.group.traverse(o => { if (o.isMesh) materials.add(o.material); });
  const tint = new Color(spec.color ?? '#473135');
  const base = new Color('#473135');
  for (const m of materials) {
    installGroom(m);
    shadeWindow(m, { value: 1 });
    if (!tint.equals(base)) {
      m.color.copy(tint).multiplyScalar(((m.color.r + m.color.g + m.color.b) / (base.r + base.g + base.b)) ** 0.69);
      for (const key of ['r', 'g', 'b']) m.color[key] = Math.min(1, m.color[key]);
    }
  }
  // Browser builds carry the two per-vertex fields in the single HTML file.
  // Direct Node geometry inspection does not require a renderer or a bake.
  if (typeof MUZIMO_GROOM !== 'undefined' && MUZIMO_GROOM) {
    fields ??= unzlibSync(Uint8Array.from(atob(MUZIMO_GROOM), c => c.charCodeAt(0)));
    const n = fields.length / 4;
    applyOcclusion(hair.group, fields.subarray(0, n));
    applyWindow(hair.group, fields.subarray(n));
    for (const m of materials) m.userData.bakedGroom = true;
  } else applyWindow(hair.group);
  return { ...extras, ...hair, shell, v15: true, material: [...materials][0],
    update(p) { hair.update({ ParamHairFront: 0, ParamMood: 0, ...p }); } };
}
