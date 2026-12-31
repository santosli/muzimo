// Optional spectacles. The group always exists, because the gesture for
// pushing glasses up moves it; a figure without them carries it empty.
import * as T from 'three';
import { TAU, sin, cos, joint, coat, sweep, sideName } from '../motion/shape.mjs';
import { plain } from './pigment.mjs';

export function makeGlasses(head, spec) {
  const g = joint(head, 'Spectacles');
  if (!spec) return g;
  const { color = '#6b5f5a', x = 61, y = 109, r = 43, tall = 0.96, wire = 1.9, metal = 0.6, tint = '#cfe6f5', square = 0, bridge = 0 } = spec;
  const frame = plain('Frame', color, metal > 0.3 ? 0.3 : 0.45, metal);
  const lens = plain('Lens', tint, 0.12, 0, { transparent: true, opacity: 0.06, depthWrite: false, side: T.DoubleSide });
  const z = 155;
  for (const s of [-1, 1]) {
    const n = sideName(s), rim = joint(g, 'Frame_' + n, s * x, y, z);
    rim.rotation.y = s * 0.13;
    rim.userData = { r, tall, wire };
    const at = (a, k = 1) => { const c = cos(a), q = sin(a), e = 1 - 0.4 * square; return [r * k * Math.sign(c) * Math.abs(c) ** e, r * k * tall * Math.sign(q) * Math.abs(q) ** e, 0]; };
    sweep(rim, 'Rim_' + n, frame, Array.from({ length: 24 }, (_, i) => [...at((TAU * i) / 24), wire, wire]), { closed: true, axis: [0, 0, 1], ns: 96, nc: 10 });
    const glass = coat(rim, 'Lens_' + n, lens, 48, 8, (u, v) => { const p = at(TAU * u, v * 0.98); return [p[0], p[1], 2.4 * (1 - v * v)]; }, { wrap: true });
    glass.renderOrder = 4;
    sweep(g, 'Temple_' + n, frame, [[s * (x + r - 1), y + 6, z - 6, wire, wire], [s * 121, y + 6, z - 20, wire * 1.2, wire], [s * 129, y + 3, 80, wire, wire], [s * 133, y - 2, 8, wire, wire], [s * 134, y - 18, -26, wire * 1.4, wire]], { axis: [1, 0, 0], nc: 10 });
  }
  const b = x - r + 1;
  sweep(g, 'Bridge', frame, [[-b, y + 5, z + 3.5, wire, wire], [-b * 0.5, y + 9, z + 7, wire, wire], [0, y + 10.5, z + 8.5, wire * 1.1, wire], [b * 0.5, y + 9, z + 7, wire, wire], [b, y + 5, z + 3.5, wire, wire]].map(([a, h, ...q]) => [a, h + bridge, ...q]), { nc: 10 });
  return g;
}
