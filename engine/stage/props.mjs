// Things a gesture brings along: a mug that appears in the hand, and a desk
// that rises for seated typing. Hidden unless the gesture is running.
import { mat, joint, lathe, oval, torus, box, normalizeAttributes, ramp, PI } from '../motion/shape.mjs';

export function makeProps(model) {
  let cup = null, desk = null;
  return (state) => {
    const c = state.contact, seated = c?.id === 'deskKeys';
    if (state.cup) cup ??= makeCup(model.upper);
    if (seated) desk ??= makeDesk(model.root);
    if (cup) {
      cup.visible = !!state.cup;
      if (state.cup) {
        cup.position.copy(state.cup.centre);
        cup.rotation.x = -state.cup.tip * 0.45;
        cup.scale.setScalar(Math.max(0.001, state.cup.scale));
      }
    }
    if (desk) {
      desk.visible = seated;
      desk.position.z = state.routeZ;
      if (seated) desk.position.y = -361 * (1 - ramp(c.t, 0, 0.63) * ramp(c.t, c.d, c.d - 0.63));
    }
  };
}
function makeCup(chest) {
  const cup = joint(chest, 'Prop_Mug'), ceramic = mat('Mug', 0xf0e2ca, 0.31);
  lathe(cup, 'Mug', ceramic, [[-31, 0.1, 0.1, 0.1], [-30, 23, 23, 23], [-24, 27, 27, 27], [27, 30, 30, 30], [30, 29.6, 29.6, 29.6], [31, 27, 27, 27], [26, 26, 26, 26]], { nu: 54, nv: 32 });
  oval(cup, 'Mug_Drink', mat('Mug_Drink', 0xc69465, 0.67), [0, 27, 0], [27, 1, 27]);
  torus(cup, 'Mug_Handle', ceramic, [-29, 2, 0], 15, 4.4, [0.92, 1.18, 1]);
  torus(cup, 'Mug_Line', mat('Mug_Line', 0x506d69, 0.5), [0, -15, 0], 27.9, 1.21).rotation.x = PI / 2;
  normalizeAttributes(cup);
  return cup;
}
function makeDesk(root) {
  const desk = joint(root, 'Prop_Desk'), oak = mat('Desk_Wood', 0x80553e, 0.62), metal = mat('Desk_Metal', 0x474653, 0.32, 0.28), caps = mat('Desk_Keys', 0xded9d3, 0.72);
  box(desk, 'Desk_Top', oak, [0, 331, 208], [540, 17, 227], 6);
  for (const s of [-1, 1]) box(desk, 'Desk_Leg_' + s, metal, [s * 224, 167, 213], [22, 334, 139], 6);
  box(desk, 'Keyboard', metal, [0, 345, 207], [262, 10, 79], 4);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 14; j++) box(desk, `Key_${i}_${j}`, caps, [18.15 * j - 118, 352, 181 + i * 17.7], [16, 5, 15.5], 1.5);
  box(desk, 'Seat', metal, [0, 157, -53], [218, 22, 173], 9);
  box(desk, 'Seat_Post', metal, [0, 75, -55], [34, 150, 33], 7);
  box(desk, 'Seat_Back', oak, [0, 257, -143], [218, 214, 25], 11);
  normalizeAttributes(desk);
  return desk;
}
