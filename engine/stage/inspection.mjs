// Projection of the *current* rig, after the last wardrobe pass. Solid
// diamonds join real armature nodes. Fine gold segments track separate
// curl pivots, never extra bones. This layer only lives in the preview.
import { vec, clamp } from '../motion/shape.mjs';

// A dashed extension displays direction at the end of an actual chain.
// Its endpoint is a surface landmark on the posed palm or sole. It is
// deliberately not drawn as a ball joint in the skeleton.
const anchors = new WeakMap();
function landmark(mesh, axis, sign, centre) {
  let i = anchors.get(mesh);
  if (i == null) {
    const attr = mesh.geometry.attributes.position;
    let best = Infinity;
    for (let k = 0; k < attr.count; k++) {
      const p = vec().fromBufferAttribute(attr, k);
      const cost =
        (p[axis] - centre) ** 2 +
        0.42 * p.x * p.x +
        0.05 * (axis === 'y' ? p.z * p.z : p.y * p.y) +
        sign * p.x * 0.03;
      if (cost < best) {
        i = k;
        best = cost;
      }
    }
    anchors.set(mesh, i);
  }
  return mesh.getVertexPosition(i, vec()).applyMatrix4(mesh.matrixWorld);
}
const indigo = '#664491',
  jade = '#04766f',
  coral = '#c54b35',
  amber = '#ae6716';
export function drawRig(ctx, { model, camera }, bottom = 1) {
  const { width: w, height: h } = ctx.canvas;
  const project = (p) => {
    const v = p.project(camera);
    return { x: (v.x + 1) * w * 0.5, y: (1 - v.y) * h * 0.5, z: v.z };
  };
  const points = new Map();
  model.root.traverse((o) => {
    if (o.isBone) points.set(o, project(o.getWorldPosition(vec())));
  });
  const k = clamp(Math.hypot(w, h) * 0.00098, 0.73, 3.2);
  const color = (b) => (b.name.endsWith('_R') ? jade : b.name.endsWith('_L') ? coral : indigo);
  function diamond(a, b, shade, width = 1) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    if (len < k * 0.8) return;
    const size = Math.min(len * 0.115, 4.9 * k * width) / len;
    const x = a.x + 0.32 * dx,
      y = a.y + 0.32 * dy;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x - dy * size, y + dx * size);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(x + dy * size, y - dx * size);
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.lineWidth = k * 0.73;
    ctx.strokeStyle = shade;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x - dy * size, y + dx * size);
    ctx.lineTo(b.x, b.y);
    ctx.fillStyle = '#ffffff3f';
    ctx.fill();
  }
  function dot(a, shade, r) {
    ctx.beginPath();
    ctx.arc(a.x, a.y, r * k, 0, 2 * Math.PI);
    ctx.fillStyle = '#fffdfa';
    ctx.fill();
    ctx.lineWidth = k * (r < 3 ? 1.25 : 1.87);
    ctx.strokeStyle = shade;
    ctx.stroke();
  }
  ctx.save();
  ctx.fillStyle = 'rgba(249,246,242,.54)';
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.rect(0, 0, w, h * bottom);
  ctx.clip();
  ctx.lineJoin = 'round';
  for (const [node, point] of points) {
    const parent = points.get(node.parent);
    if (parent) diamond(parent, point, color(node));
  }
  function trace(joint, to) {
    const a = points.get(joint),
      b = project(to);
    ctx.strokeStyle = color(joint);
    ctx.lineWidth = 1.85 * k;
    ctx.setLineDash([3.5 * k, 3 * k]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color(joint);
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.4 * k, 0, 2 * Math.PI);
    ctx.fill();
  }
  for (const [i, arm] of [model.arms.right, model.arms.left].entries()) {
    trace(arm.wrist, landmark(arm.hand, 'y', i ? 1 : -1, arm.wrist.position.y - 54));
    const { foot } = model.legs.bones[i];
    trace(foot, landmark(foot.getObjectByName('Sole_' + (i ? 'L' : 'R')), 'z', 0, 80));
  }
  if (model.hair.group.visible) {
    const roots = [],
      ends = [];
    for (const [o, j] of model.hair.locks) {
      const a = project(j.start.clone().applyMatrix4(o.matrixWorld));
      const b = project(j.end.clone().applyMatrix4(o.matrixWorld));
      roots.push(a);
      ends.push(b);
      diamond(a, b, amber, 0.63);
    }
    for (const p of roots) dot(p, amber, 2.6);
    for (const p of ends) dot(p, amber, 1.72);
  }
  for (const [node, point] of [...points].sort((a, b) => b[1].z - a[1].z)) dot(point, color(node), 4.1);
  ctx.restore();
  return points.size;
}
