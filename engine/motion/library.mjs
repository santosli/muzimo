// Shared by the authoring panel, the motion sampler and the two native rigs.
// Preview mouth shapes are used only when there is no speech.
export const expressions = {
  relax:   { label: '轻松', value: 0, pitch: 0, tilt: 0 },
  focus:   { label: '认真', value: -1, pitch: -8, tilt: 0 },
  surprise:{ label: '惊喜', value: 1, pitch: 9, tilt: -4, preview: [0.83, 0] },
  curious: { label: '好奇', value: 2, pitch: 5, tilt: 21, preview: [0.21, -0.85] },
  joy:     { label: '开心', value: 3, curve: 0.94, pitch: 6, tilt: -7, preview: [0.7, 0.89] },
  think:   { label: '思考', value: 4, pitch: 14, tilt: -12, gaze: [-0.4, 0.49] },
  worry:   { label: '担心', value: 5, curve: -0.74, pitch: -8, tilt: 7, preview: [0.14, 0.67] },
  resigned:{ label: '无奈', value: 6, curve: -0.32, pitch: 3, tilt: 13, eyes: [0.58, 0.58] },
  doubt:   { label: '怀疑', value: 7, curve: -0.16, pitch: -4, tilt: -13 },
  angry:   { label: '生气', value: 8, curve: -0.86, pitch: -12, tilt: 1 },
};
export const moods = Object.values(expressions).sort((a, b) => a.value - b.value);

export const gestures = {
  nod:       ['点头', '点头确认'],
  hand:      ['抬手', '抬起右手讲解'],
  question:  ['疑问', '歪头摊手提问'],
  shrug:     ['耸肩', '轻轻提起两肩'],
  blink:     ['眨眼', '自然眨眼'],
  shake:     ['摇头', '左右摇头表示否定'],
  emphasis:  ['强调', '右手打两拍强调重点'],
  compare:   ['对比', '先后托起双手，对照两个选项'],
  thanks:    ['致意', '右手抬到胸前，轻轻欠身致谢'],
  wink:      ['单眨', '轻偏头，眨一只眼'],
};
