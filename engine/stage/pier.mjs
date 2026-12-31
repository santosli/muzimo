// A pier at dusk, modelled in the same millimetres as the figure.
// The set is defocused once per pose. No depth or alpha from the background
// is copied to a transparent PNG. A second wardrobe pass reuses the plate.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { quayVS, quayFS } from './pier-shade.mjs';
import { vec, clamp, DEG } from '../motion/shape.mjs';
const view = `
 varying vec2 screen;
 void main(){screen=uv;gl_Position=vec4(uv*2.-1.,.999999,1.);}
`;
const out = `
 varying vec2 screen;
 uniform sampler2D scenic;
 uniform vec2 lens;
 void main(){
    vec2 direction=vec2(.266,.964);
    vec3 total=texture2D(scenic,screen).rgb;
    float w=1.;
    for(int i=0;i<18;i++){
       float f=(float(i)+.5)/18.;
       direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
       vec3 ray=texture2D(scenic,clamp(screen+sqrt(f)*direction*lens,.001,.999)).rgb;
       total+=ray*(1.-f*.31);
       w+=1.-f*.31;
    }
    vec2 q=screen-.5;
    vec3 color=total/w*(1.-.716*dot(q,q));
    vec3 shoulder=max(color-.706,vec3(0.));
    color-=shoulder*shoulder/(shoulder+.396);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
 }
`;
const oak = 0x673d36,
  rail = 0x392b3a,
  brass = 0xcd8f45;

export function promenade(renderer, world) {
  const set = new T.Scene();
  const target = new T.WebGLRenderTarget(960, 540, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  });
  const aperture = new T.Vector2(),
    clock = { value: 0 };
  const feet = [vec(), vec()],
    colors = new Map();
  function piece(geo, x, y, z, color, kind) {
    const key = kind + '-' + color;
    if (!colors.has(key))
      colors.set(
        key,
        new T.ShaderMaterial({
          vertexShader: quayVS,
          fragmentShader: quayFS,
          uniforms: {
            pass: { value: kind },
            dye: { value: new T.Color(color) },
            lead: { value: feet[0] },
            rear: { value: feet[1] },
            elapsed: clock,
          },
        })
      );
    const o = new T.Mesh(geo, colors.get(key));
    o.position.set(x, y, z);
    set.add(o);
    return o;
  }
  function block(x, y, z, w, h, d, color, kind, r = 0) {
    return piece(
      r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      x,
      y + h / 2,
      z,
      color,
      kind
    );
  }
  const cyl = (x, y, z, r, h, color, kind) =>
    piece(new T.CylinderGeometry(r, r, h, 32), x, y + h / 2, z, color, kind);
  block(0, -6900, -2290, 24500, 14800, 19, 0, 0);
  block(0, -20, 0, 15600, 20, 4210, oak, 1);
  block(0, 334, -1340, 11800, 31, 76, oak, 2, 6);
  block(0, 307, -1331, 11800, 29, 76, rail, 2, 6);
  block(0, 333, -1291, 11800, 4, 8, brass, 3);
  for (let i = -12; i < 13; i++) {
    const x = i * 371 + 60;
    block(x, 0, -1340, 39, 315, 55, rail, 2, 4);
    block(x, 263, -1340, 44, 16, 59, brass, 3, 3);
  }
  const profile = Array.from(
    { length: 33 },
    (_, i) => new T.Vector2(45 + 26 * Math.sin((Math.PI * i) / 32) ** 0.746, (i * 162) / 32)
  );
  const lantern = new T.LatheGeometry(profile, 44);
  for (const s of [-1, 1]) {
    const pole = 823 * s,
      x = s * 662,
      y = s < 0 ? 495 : 686,
      z = -888;
    block(pole, 0, -1020, 88, 1890, 94, rail, 2, 8);
    block(pole + s * 18, 0, -971, 4, 1727, 6, brass, 3);
    block(pole, 1411, -1070, 244, 29, 271, oak, 2, 4);
    block(pole, 0, -1020, 111, 119, 130, brass, 3, 9);
    block(pole, 185, -1020, 111, 11, 126, brass, 3);
    block(x + s * 73, y + 271, z - 54, 191, 9, 15, brass, 3, 3);
    block(x, y + 161, z, 6, 119, 6, rail, 2);
    block(x, y + 271, z - 30, 22, 12, 93, rail, 3, 3);
    cyl(x, y, z, 55.5, 14, rail, 2);
    piece(lantern, x, y + 9, z, 0xffbc58, 4);
    cyl(x, y + 167, z, 55.5, 16, brass, 3);
    cyl(x, y - 44, z, 3, 45, brass, 3);
    piece(new T.CylinderGeometry(4, 10, 39, 16), x, y - 61, z, 0xba5f40, 2);
  }
  const string = (x) => vec(x, 1294 + 133 * Math.cos((x + 34) * 0.00397), -1390);
  const wire = new T.CatmullRomCurve3(Array.from({ length: 43 }, (_, i) => string((i - 21) * 81)));
  piece(new T.TubeGeometry(wire, 106, 2, 6, false), 0, 0, 0, rail, 2);
  for (let i = 0; i < 20; i++) {
    const { x, y, z } = string(-1423 + i * 151);
    cyl(x, y - 14, z, 4, 18, rail, 2);
    piece(new T.SphereGeometry(12, 16, 12), x, y - 25, z, 0xffc364, 6);
  }
  const plate = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: view,
      fragmentShader: out,
      uniforms: { scenic: { value: target.texture }, lens: { value: aperture } },
      depthTest: false,
      depthWrite: false,
    })
  );
  plate.frustumCulled = false;
  plate.renderOrder = -2000;
  world.add(plate);
  const lens = new T.PerspectiveCamera();
  function draw(plan, p, model, w, h) {
    clock.value = p.clock ?? 0;
    const a = w / h,
      high = clamp(Math.round(Math.sqrt(708000 / a)), 360, 1334);
    const width = clamp(Math.round(a * high), 8, 2400);
    if (width !== target.width || high !== target.height) target.setSize(width, high);
    const span = plan.span / plan.zoom;
    const close = clamp((1260 - span) / 820);
    const apertureSize = 0.0056 + 0.0093 * close;
    aperture.set(apertureSize / a, apertureSize);
    // The environment follows the framing, but a full turntable turn
    // never puts a post in front of the lens. The projected deck and
    // actor always meet at y=0. Mirror the travel in the contact shadows.

    const yaw = -plan.yaw * DEG,
      viewYaw = 0.207 * Math.sin(yaw);
    const pitch = clamp(plan.pitch, -12, 25) * DEG;
    const dist = plan.perspective
      ? clamp((plan.distance || (plan.shot === 'full' ? 2980 : 2290)) / Math.sqrt(plan.zoom), 1430, 4500)
      : 5340;
    const ref = plan.centerZ || 0;

    const targetCenter = vec(
      (plan.centerX || 0) + (plan.dx || 0),
      plan.centerY + (plan.offset || 0),
      clamp(ref, -460, 460)
    );
    const camDir = vec(Math.sin(viewYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(viewYaw) * Math.cos(pitch));
    lens.aspect = a;
    lens.near = 6;
    lens.far = 20000;
    lens.fov = (2 * Math.atan((0.5 * span) / (dist - (plan.perspective ? 105 : 0)))) / DEG;
    lens.position.copy(targetCenter).addScaledVector(camDir, dist);
    lens.updateProjectionMatrix();
    lens.lookAt(targetCenter);
    for (const [i, { foot }] of model.legs.bones.entries()) {
      const pos = feet[i];
      // Weight the near-ground heel, arch and toe continuously across a step.
      const shoe = foot.children[0];
      let total = 0;
      pos.set(0, 0, 0);
      for (const [z, y] of [
        [-47, 0.33],
        [-20, 0.1],
        [0, 0.1],
        [37, 0.1],
        [68, 0.12],
        [93, 2.5],
      ]) {
        const q = shoe.localToWorld(vec(0, y, z));
        const weight = Math.exp(-q.y / 8);
        pos.addScaledVector(q, weight);
        total += weight;
      }
      pos.divideScalar(Math.max(total, 1e-24));
      pos.z -= ref;
      pos.applyAxisAngle(vec(0, 1, 0), viewYaw - yaw);
      pos.z += targetCenter.z;
      pos.multiplyScalar(0.001);
    }
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(set, lens);
    renderer.setRenderTarget(before);
    plate.visible = true;
  }
  return { draw, plate };
}
