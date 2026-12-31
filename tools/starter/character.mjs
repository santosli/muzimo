// __NAME__
// 每一项都能删，删掉就用默认值。改完先看图：npm run sheet -- __ID__
// 颜色一律写 #rrggbb。头部的高度从下巴 0 量到头皮顶 315，眼睛在 100–110。
import { hairdos, fringes } from '../../engine/figure/hairdos.mjs';

export default {
  id: '__ID__', name: '__NAME__',

  // 1 脸型：0 是标准，往 1 走更明显
  head: { width: 1, cheeks: 0.5, chin: 0.4, nose: 0.8 },
  skin: { finish: 'fine', color: '#ffe0cf', blush: '#ff9a8a', blushAmount: 0.45 },

  // 2 五官：eyes.x 是眼距，width 是眼宽，up／down 是上下眼睑离眼心多远
  eyes: {
    x: 60, y: 104, width: 31, up: 30, down: 25, tilt: 1,
    iris: { rx: 22, ry: 26, top: '#3a2b2b', bottom: '#8a5f4d', pupil: '#1d1515', rim: '#2a1d1d', glow: 0.5 },
    lash: { color: '#2f2526', weight: 1, wing: 1, lower: 0.3 },
  },
  brows: { finish: 'combed', color: '#4a3734', y: 0, weight: 1, length: 1, tilt: 0 },
  mouth: { y: 41, width: 1, color: '#b45a50', lip: '#e79a92' },
  ears: { style: 'human' },
  // nose: { ball: 16, color: '#ea9076' },   // 圆鼻头
  // glasses: { color: '#333333', r: 42, wire: 2.4, metal: 0.2, y: 105 },

  // 3 头发：先挑一个最像的（short spiky bob long ponytail twintails bun mop curly），再单独改某几缕
  hair: {
    ...hairdos.bob,
    color: '#4a342b',
    finish: 'combed',                 // 一根根梳出来；'vinyl' 是光滑的软胶
    // silk: true,                    // 像画出来的：暗处颜色更浓，不发灰
    // tip: '#…', fade: [60, -260],   // 发尾变色：从哪个高度开始，到哪个高度变完
    locks: { ...hairdos.bob.locks, fringe: fringes.full },
  },

  // 4 衣服。weave 是织法，十种见 references/weaves.jpg，不写就是光滑的
  outfit: {
    top: { weave: 'jersey', color: '#5b6b8c', trim: '#4a5876', collar: 'round', length: 4, puffy: 0.3 },
    sleeve: { type: 'long' },
    bottom: { type: 'trousers', weave: 'twill', color: '#3c3f4d' },
    // legs: { type: 'socks', form: 'shaped', color: '#ffffff', top: 100 },   // 穿短裤、裙子时写，有膝盖和小腿肚
    shoes: { type: 'sneaker', color: '#f6f1e8', sole: '#e9dfd0', accent: '#c9bfb2' },
  },

  // 5 只有这个角色才有的东西：发饰、耳朵、尾巴、围裙、徽章。写法见 references/parts.md
  // parts(k) {
  //   const g = k.joint(k.on('head'), 'Clip', 88, 210, 86);
  //   k.oval(g, 'Clip_Dot', k.solid('#ffcf4a'), [0, 0, 0], [12, 12, 6]);
  // },

  // 6 换装：每一套只写和上面不同的地方
  // looks: {
  //   daily: { name: '日常', label: '日常' },
  //   party: { name: '礼服', label: '礼服', outfit: { top: { color: '#7a2f45' } } },
  // },
};
