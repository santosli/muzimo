import { FramebufferTexture, ShaderMaterial, NoBlending, Vector3 } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Copy the two *same-time* poses from the antialiased drawing buffer.
// They contain premultiplied sRGB pixels, including the transparent edges.
// The background, desk and frame graphics are painted only once by Stage.
export function garmentReveal(renderer, figure) {
  const uniforms = {
    outgoing: { value: null },
    incoming: { value: null },
    phase: { value: 0 },
    topY: { value: 1 },
    lowerY: { value: 0 },
    axis: { value: 0.5 },
    aspect: { value: 1 },
  };
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      uniforms,
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      uniform sampler2D outgoing, incoming;
      uniform float phase, topY, lowerY, axis, aspect;
      void main(){
        float span = topY - lowerY;
        float vertical = (topY - coord.y) / span;
        float across = (coord.x - axis)*aspect / span;
        // The centre of the cloth leads the sides by a few millimetres.
        float bow = .034 * smoothstep(0., .42, abs(across));
        float t = mix(phase, smoothstep(0., 1., phase), .36);
        float edge = mix(-.145, 1.18, t);
        float w = 1. - smoothstep(edge - .145, edge + .145, vertical + bow);
        gl_FragColor = mix(texture2D(outgoing, coord), texture2D(incoming, coord), w);
      }`,
    })
  );
  const point = new Vector3();
  // A live fitting may start or end in the middle of a timeline
  // change. Keep its source separately while rendering the inner wipe.
  const slots = [{ value: null }, { value: null }];
  function capture(slot) {
    const { width, height } = renderer.domElement;
    if (slot.value?.image.width !== width || slot.value.image.height !== height) {
      slot.value?.dispose();
      slot.value = new FramebufferTexture(width, height);
    }
    renderer.copyFramebufferToTexture(slot.value);
  }
  function finish(camera, progress, layer = 0) {
    const model = figure();
    uniforms.outgoing.value = slots[layer].value;
    capture(uniforms.incoming);
    // Move with the animated body, including raised sleeves and a walking
    // foot, but give a close-up the full reveal time over the visible cloth.
    const project = (bone, height, z = 0) =>
      point.set(0, 0, z).applyMatrix4(bone.matrixWorld).addScaledVector(up, height).project(camera).y * 0.5 +
      0.5;
    // The wipe starts above the hair, because a look may change that too.
    let top = project(model.pivot, 330);
    uniforms.axis.value = point.x * 0.5 + 0.5;
    for (const arm of [model.arms.left, model.arms.right]) {
      top = Math.max(top, project(arm.arm, 61), project(arm.elbow, 44), project(arm.wrist, 38));
    }
    let bottom = 1;
    for (const { foot } of model.legs.bones)
      bottom = Math.min(bottom, project(foot, -78, -54), project(foot, -78, 99));
    const { width, height } = renderer.domElement;
    const high = Math.min(1, Math.max(0.06, top));
    uniforms.topY.value = high;
    uniforms.lowerY.value = Math.max(0, Math.min(high - 0.06, bottom));
    uniforms.aspect.value = width / height;
    uniforms.phase.value = progress;
    quad.render(renderer);
  }
  const up = new Vector3(0, 1, 0);
  return { start: (layer = 0) => capture(slots[layer]), finish };
}
