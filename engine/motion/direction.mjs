import { gestures, gestureLength, expressions } from './motion.mjs';
import { lane, overlaps, byTime, hold } from './layers.mjs';
import { mix, clamp, ramp, bell } from './shape.mjs';
import { signs } from './signs.mjs';
import { interactions, activeInteraction } from './contacts.mjs';
import { cutList } from './shots.mjs';

// Discourse cues select the kind of beat. Pitch, word position, emphasis
// and silence select its intensity and timing. In ambiguous cases stay still.
export const styles = { soft: '克制', natural: '自然', bright: '生动' };
export const intents = {
  greet: ['问候', 'joy', 'wave', 9],
  thanks: ['致谢', 'joy', 'thanks', 10],
  tender: ['真情', 'worry', 'heart', 9],
  regret: ['遗憾', 'worry', 'bow', 8],
  hope: ['期待', 'surprise', 'reach', 7],
  celebrate: ['喜悦', 'joy', 'nod', 6],
  surprise: ['意外', 'surprise', 'hand', 7],
  doubt: ['质疑', 'doubt', 'question', 9],
  ask: ['提问', 'curious', 'question', 8],
  contrast: ['对比', 'focus', 'compare', 8],
  disagree: ['否定', 'focus', 'shake', 8],
  warning: ['提醒', 'focus', 'emphasis', 8],
  frustrate: ['无奈', 'resigned', 'shrug', 6],
  caution: ['担忧', 'worry', 'bow', 5],
  angry: ['不满', 'angry', 'shake', 8],
  reveal: ['转折', 'surprise', 'hand', 6],
  reflect: ['思考', 'think', null, 4],
  point: ['重点', 'focus', 'emphasis', 8],
  example: ['举例', 'relax', 'hand', 5],
  answer: ['肯定', 'relax', 'nod', 6],
  explain: ['讲解', 'relax', 'hand', 3],
  pause: ['停顿', 'relax', null, 0],
};
const patterns = [
  ['thanks', /感谢|谢谢|多谢|辛苦了|感激|下期见|下次见|再见|拜拜/],
  ['greet', /大家好|早上好|晚上好|你好呀|你们好|朋友们好|欢迎(来到|收看|回来)|^嗨大家|^哈[喽啰罗]/],
  ['warning', /千万别|千万不要|请注意|一定要小心|一定不要|务必|切记|别忘了|别急着|特别注意|千万不能/],
  ['angry', /实在太过分|太过分了|气死我|真[是的]生气|太气人|非常愤怒|无法容忍/],
  ['tender', /我爱你|爱着你|想念|心里话|真心|我很在乎|很珍惜|舍不得|很感动|谢谢你一直/],
  ['regret', /后悔|遗憾|可惜|惋惜|痛苦|难过|没(?:有)?珍惜|失去|伤心|抱歉|对不起|很失望|没能做到|错过了/],
  [
    'doubt',
    /真有这么|这么简单吗|怎么会|真的能行|真的吗|真的(?:有|能|会|是|可以|好用|吗)|确定吗|凭什么|难道|靠谱不靠谱|靠谱吗|不太相信|表示怀疑|靠不靠谱|怎么可能|这合理吗|真的假的|有用吗/,
  ],
  [
    'ask',
    /为什么|是什么|谁能|有没有想过|你知道吗|谁会|你怎么看|到底[怎么多少]|怎么样|怎么办|[能可行对会好值用]不[能可以行对会好值用]|是不是|要不要|怎么[样做办用选理解说才]|如何|多少钱|能否|什么区别|要多[久少]|哪[个种些]|想[要做买看试玩捏].{0,4}什么|有没有|为啥|凭啥|吗$|呢$|(.{1,2})不\1/,
  ],
  [
    'contrast',
    /一方面|另一方面|对比|比较一下|相比|[两二]种|[前后]者|一种是|另一个|另一种|相反|一个是|要么|两边|两者|还是选|差别|区别在|左边|右边|一边是|或者|前面用|原先是/,
  ],
  [
    'frustrate',
    /没办法|无奈|白忙|折腾了|还是不行|又失败|没辙|做不到|怎么也|没时间|折腾半天|没搞定|没做好|真头疼|只能这样/,
  ],
  ['caution', /担心|风险|踩坑|麻烦|代价|出问题|不安全|容易出错|问题在于|小心|危险/],
  ['surprise', /没想到|谁能想到|意想不到|出乎|竟然|居然|太离谱了|不敢相信|吃了一惊|惊喜|哇[塞啊]/],
  [
    'point',
    /关键|重点|记住|最重要|尤其是|最值得|最核心|请听好|划重点|结论|说到底|说白了|只有一个|最后一点|只需要|只用|就行了|最简单|最难|归根结底|真正[的要]|要记得/,
  ],
  [
    'disagree',
    /并没有|并不|并非|不对|不是这样|没有必要|不能|不需要|不用写|不用再|不用做|不必再|不代表|不等于|做不到|完全[没不]|不可能|^不是|^别|错了|不赞成|不同意|行不通/,
  ],
  [
    'celebrate',
    /成功了|太棒|太好了|真好|好消息|非常喜欢|很喜欢|特别喜欢|很高兴|开心|高兴|做到了|搞定了|终于|真不错|很棒|很满意|太好用/,
  ],
  ['hope', /希望|期待|也许有一天|再来一次|如果能|有机会|有可能|要是能|让我们一起|我相信|愿意|祝大家|我想要/],
  [
    'reflect',
    /曾经|以前|回想|当年|记得|想想|想了一下|仔细想|思考|我在想|我觉得|想了很久|考虑|回头看|最开始|还记得/,
  ],
  [
    'reveal',
    /但是|可是|然而|结果|不过|反而|直到|才发现|其实|恰恰|反过来|好在|但你|但我|却是|^现在|反倒|没想到|转念一想/,
  ],
  [
    'example',
    /举个|比如|例如|举例|例子|请看|像这样|第一|第二|第三|首先|然后|最后|接下来|你看|看看|演示|给大家|先把|做成|再来|我就说|把它|具体怎么|给你看|接着看|做出来/,
  ],
  [
    'answer',
    /没错|确实|所以|当然|就是这样|肯定|我同意|对的|对了|很简单|可以了|答案是|没问题|确实如此|是的|完全可以/,
  ],
];
const ms = (t) => Math.round(t * 1000) / 1000;
const strengthOf = { soft: 0.73, natural: 1, bright: 1.16 };
function read(s, prev, next) {
  const text = s.score < 0.34 ? '' : s.text;
  let intent,
    word,
    match,
    carried = false;
  // A short negation or quoted explanation should not trigger a smile
  // just because it contains a positive word.
  if (/不开心|不高兴|不喜欢|开心不起来|没有成功|没成功/.test(text)) intent = 'frustrate';
  else if (/不(?:用|必)担心|没(?:有)?问题|不(?:再)?后悔|没什么风险|不生气/.test(text)) intent = 'answer';
  else if (/不是.*而是|与其.*不如|一个.*另一个|一边.*一边/.test(text)) intent = 'contrast';
  else if (/(肯定|当然|确实)(没|不)/.test(text)) {
    intent = 'disagree';
    word = text.search(/肯定|当然|确实/) + 2;
  } else if (/^(以前|之前|过去)/.test(text) && next?.text && /现在|如今|今天/.test(next.text))
    intent = 'contrast';
  else if (/^(现在|今天|如今)/.test(text) && /不用|不必|只需/.test(text)) intent = 'reveal';
  else if (/到底.*[吗呢]|有什么不同|要选哪|为什么|怎么[办样]$/.test(text)) intent = 'ask';
  else
    for (const [id, re] of patterns) {
      match = text.match(re);
      if (match) {
        intent = id;
        word = match.index + Math.floor((match[0].length - 1) * 0.55);
        break;
      }
    }
  if (
    !intent &&
    text &&
    /[一二两三四五六七八九十百千万]+(件|步|种|个|次|倍|点|秒|分|天|年|块)/.test(text) &&
    s.emphasis > 0.49
  )
    intent = 'example';
  if (
    ['hope', 'answer', 'explain'].includes(intent) &&
    s.pauseOut > 0.19 &&
    s.rise > 3.4 &&
    s.range > 2.6 &&
    !/^(所以|我希望|没问题)/.test(text)
  )
    intent = 'ask';
  if (!intent && s.rise > 2.6 && s.pauseOut > 0.15 && s.range > 2.4 && s.until - s.from > 0.4) intent = 'ask';
  if (!intent && s.pauseIn > 0.57 && s.pitch > 2.6 && s.emphasis > 0.86) intent = 'surprise';
  if (!intent && s.emphasis > 0.8 && s.prominence > 1.8) intent = 'point';
  if (!intent && s.pauseOut > 0.47 && s.level < -3 && s.rise < -1.4) intent = 'reflect';
  if (
    !intent &&
    prev &&
    s.pauseIn < 0.58 &&
    s.until - s.from < 1.37 &&
    ['regret', 'tender', 'hope', 'celebrate', 'frustrate', 'surprise', 'reflect'].includes(prev.intent)
  ) {
    intent = prev.intent;
    carried = true;
  }
  // Allow a short answer after a setup or dramatic pause to land plainly.
  if ((!intent || intent === 'example') && prev?.intent === 'hope' && !next && s.pauseIn > 0.4) {
    intent = 'tender';
    carried = true;
  }
  intent ??= 'explain';
  const [, feeling, gesture, rank] = intents[intent];
  const accent = ms(clamp(s.words[word] ?? s.at, s.from, s.until));
  const weak = !text || s.score < 0.6;
  const power = clamp((0.52 + 0.43 * s.emphasis + 0.035 * clamp(s.rise, -2, 2)) * (weak ? 0.72 : 1), 0.31, 1);
  return {
    ...s,
    intent,
    accent,
    power: ms(power),
    mood: feeling,
    gesture,
    priority: (weak ? 0.68 : 1) * (carried ? 0.66 : 1) * rank + s.emphasis + 0.36 * clamp(s.pauseIn / 0.6),
  };
}
export function markLines(lines) {
  const list = [];
  for (let i = 0; i < lines.length; i++) list.push(read(lines[i], list.at(-1), lines[i + 1]));
  return list;
}
function fitEvent(name, point, duration, line, gain) {
  const length = gestureLength(name);
  if (length > duration + 0.0001) return null;
  const peak =
    interactions[name]?.[3] ??
    signs[name]?.[3] ??
    {
      wave: 1.33,
      heart: 1.42,
      reach: 1.45,
      bow: 1.12,
      emphasis: 0.82,
      nod: 0.68,
      thanks: 0.82,
      shake: 0.74,
      compare: 0.89,
      question: 0.74,
      hand: 0.82,
      shrug: 0.77,
    }[name] ??
    0.82;
  // Offset the preparation, so that the gesture arrives on the phrase.
  const t = ms(clamp(point - peak, 0, Math.max(0, duration - length)));
  if (t + peak < line.from - 0.34 || t + peak > line.until + 0.73) return null;
  return { name, time: t, auto: true, strength: ms(gain) };
}
// Reserve a specific physical action only for an affirmative phrase with
// a reliable verb. Never replace an explicit user marker with a guess.
const verbs = [
  ['timepiece', /看(?:一眼|一下|了眼|了看|了下|看)?(?:我的|这块|了)?手表|抬腕看(?:表|时间)/],
  ['adjust', /(?:推|扶)(?:一推|一下|了下|了推|了扶|一扶|了)?(?:我的|这副)?(?:眼镜|镜框)/],
  ['lapels', /(?:整理|理)(?:一下|了下|了理|一理|了)?(?:我的|西装)?(?:衣领|领口|翻领)/],
  ['chinRest', /托(?:起|着|住)?下巴/],
  ['folded', /双手抱臂|抱起双臂|双臂交叉/],
  ['typing', /敲代码|敲键盘|打字|输入文字/],
  ['press', /一按|按下去|按一下|往下按|按压/],
  ['squeeze', /一捏|用力捏|挤开|掰开|捏开/],
  ['pick', /捏一下|捏起来|一丁点|一点点|轻轻捏|能捏/],
  ['measure', /这么大|这么宽|多大|大小|这么长|这么远/],
  ['pointUp', /第一点|只有一个|第一步|记住一点|重点是|关键是/],
  ['present', /在手里|托起来|拿起来|展示一下|举个例子/],
  ['openOut', /不用写|随便选|随你选|都可以|就这么简单/],
];
export function gestureAt(line) {
  if (!line.text || !(line.score >= 0.6)) return null;
  for (const [name, re] of verbs) {
    const hit = line.text.match(re);
    if (
      !hit ||
      /(不要|不用|别|没[有用]?|并不|无法|不想|不需要|不能|无需|不必).{0,3}$/.test(line.text.slice(0, hit.index))
    )
      continue;
    const index = hit.index + (/^(一按|一捏|能捏)$/.test(hit[0]) ? 1 : Math.floor((hit[0].length - 1) / 2));
    return { name, at: line.words[index] ?? line.accent };
  }
  return null;
}
export function arrange(lines, duration, style = 'natural', manual = []) {
  const occupied = manual.filter((c) => !c.auto);
  const fresh = [];
  const factor = strengthOf[style];
  const ranked = lines
    .map((s, i) => ({ ...s, index: i }))
    .sort((a, b) => b.priority - a.priority || a.index - b.index);
  const near = (a, b, gap) =>
    a.time < b.time + gestureLength(b.name) + gap && b.time < a.time + gestureLength(a.name) + gap;
  const add = (event, space) => {
    if (!event || occupied.some((c) => overlaps(c, event, gestureLength))) return false;
    for (const c of fresh) {
      if (lane(c.name) === 3) continue;
      if (lane(c.name) === lane(event.name) && near(c, event, space)) return false;
      if (c.name === event.name && Math.abs(c.time - event.time) < (style === 'bright' ? 5.6 : 7.6))
        return false;
      // A hand-to-heart bow may overlap, rapid competing gestures may not.
      if (
        Math.abs(c.time - event.time) < (style === 'bright' ? 1.06 : 1.53) &&
        !(event.name === 'bow' && c.name === 'heart')
      )
        return false;
    }
    fresh.push(event);
    return true;
  };
  for (const line of lines) {
    const action = gestureAt(line);
    if (!action) continue;
    const weight = style === 'soft' && !activeInteraction(action.name) ? 0.84 : 1;
    const cue = fitEvent(action.name, action.at, duration, line, weight);
    if (cue && Math.abs(cue.time + (signs[action.name] || interactions[action.name])[3] - action.at) < 0.41)
      add(cue, 0.052);
  }
  for (const line of ranked) {
    const { index, accent, priority, power, intent } = line;
    if (priority < 2.7 || !line.gesture || (style === 'soft' && priority < 5.1)) continue;
    if (intent === 'explain' && (line.until - line.from < 1.39 || line.emphasis < 0.37)) continue;
    const previous = lines[index - 1];
    if (
      !['example', 'explain'].includes(intent) &&
      previous?.intent === intent &&
      previous.until > line.from - 0.8 &&
      priority < 7.9
    )
      continue;
    let name = line.gesture;
    if (intent === 'regret' && previous?.intent !== 'regret' && line.pauseIn > 0.3) name = 'heart';
    if (!line.text && name === 'question') name = 'hand';
    if (['example', 'explain'].includes(intent)) {
      const occupiedHand = fresh.some((c) => c.name === 'hand' && Math.abs(c.time - accent) < 7.05);
      if (occupiedHand) name = line.until - line.from >= 2.28 && line.emphasis > 0.46 ? 'reach' : 'nod';
    }
    const gain =
      {
        wave: 1,
        thanks: 0.91,
        heart: 0.98,
        bow: 0.91,
        question: 0.79,
        compare: 0.92,
        hand: 0.84,
        shake: 0.65,
        nod: 0.58,
        shrug: 0.78,
        emphasis: 0.89,
        reach: 0.93,
      }[name] ?? 0.8;
    const weight = name === 'wave' ? 1 : clamp(gain * (0.53 + 0.59 * power) * factor, 0.32, 1);
    const nearWord = name === 'wave' ? Math.max(line.from + 0.55, accent + 0.38) : mix(accent, line.at, 0.15);
    const spacing = (style === 'bright' ? 0.36 : style === 'soft' ? 1.5 : 0.82) + (priority < 5 ? 0.95 : 0);
    const candidate = fitEvent(name, nearWord, duration, line, weight);
    if (
      !add(candidate, spacing) &&
      priority > 7.2 &&
      lane(name) === 1 &&
      !['disagree', 'ask', 'doubt', 'regret', 'frustrate', 'caution', 'greet'].includes(intent)
    )
      add(fitEvent('nod', accent, duration, line, 0.44 * factor), 0.74);
  }
  // Give long explanations a small accent; let real silences breathe.
  for (const line of lines) {
    if (style === 'soft' || line.until - line.from < 1.15 || line.emphasis < 0.41 || !line.text) continue;
    if (!['example', 'explain', 'reflect', 'answer', 'reveal'].includes(line.intent)) continue;
    if (
      fresh.some(
        (c) => Math.abs(line.at - (c.time + gestureLength(c.name) * 0.42)) < (style === 'bright' ? 2.45 : 3.55)
      )
    )
      continue;
    const quiet = line.pitch < -0.15 || line.intent === 'reflect';
    add(fitEvent(quiet ? 'nod' : 'hand', line.at, duration, line, (quiet ? 0.39 : 0.66) * factor), 0.76);
  }
  const breaks = lines
    .filter((l, i) => i < lines.length - 1 && l.pauseOut > 0.085)
    .map((s) => s.until + Math.min(0.21, s.pauseOut * 0.48));
  for (let t = 2.42, i = 0, k = 0; t < duration - 0.17;) {
    while (breaks[k] < t - 0.69) k++;
    let at = breaks[k] <= t + 1.01 ? breaks[k] : t;
    if (lines.some((l) => Math.abs(at - l.accent) < 0.24 && l.priority > 7)) at += 0.36;
    if (lines.some((l) => l.intent === 'greet' && at > l.from - 0.13 && at < l.until)) at += 0.54;
    const eye = { name: 'blink', time: ms(at - 0.21), auto: true, strength: 1 };
    if (
      eye.time + gestureLength('blink') <= duration &&
      !occupied.some((c) => overlaps(eye, c, gestureLength)) &&
      !fresh.some((c) => c.name === 'thanks' && Math.abs(eye.time - c.time - 0.5) < 0.59)
    )
      fresh.push(eye);
    t = at + [3.91, 3.3, 4.12, 3.12, 4.86][i++ % 5];
  }
  return [...occupied, ...fresh].sort(byTime);
}

export function performReading(reading, duration, style = 'natural', camera = 'story', manual = []) {
  const lines = markLines(reading.lines);
  const cues = arrange(lines, duration, style, manual);
  const shots = cutList(lines, duration, camera, cues);
  return { direction: { source: reading.source, style, camera, lines, shots, expressions: true }, cues };
}

// Never resample or time-stretch the audio. A continuous envelope controls
// the brows, shoulders and small gaze changes, independent of lip shapes.
export function indexAt(list, time, key = 'from') {
  let a = 0,
    b = list.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (list[m][key] <= time) a = m + 1;
    else b = m;
  }
  return a - 1;
}
export function inflect(p, t, direction, settings, muted) {
  const lines = direction.lines;
  if (!lines.length) return;
  const scale = clamp(settings.amount / 0.8, 0, 1.35) * strengthOf[direction.style];
  const idx = indexAt(lines, t);
  let moodStrength = 0,
    matched = null,
    curve = 0;
  // Let the hands settle between ideas. The two elbows lead different
  // accents so neither arm bobs to every peak or hangs frozen in a shrug.
  if (!muted[1]) p.ParamHost *= 0.842 + 0.031 * Math.sin(t * 1.51);

  const face = settings.mood === 'auto' && direction.expressions;
  for (let i = Math.max(idx - 1, 0); i <= Math.min(idx + 1, lines.length - 1); i++) {
    const line = lines[i],
      from = line.from,
      until = line.until;
    const w = hold(
      t,
      from - 0.27,
      Math.min(from + 0.23, until - 0.02),
      until + 0.01,
      until + Math.min(0.46, 0.22 + 0.55 * line.pauseOut)
    );
    if (w <= 0) continue;
    const expression = expressions[line.mood],
      amount = clamp(w * line.power * scale);
    const beat = bell(t - line.accent, 0.23) * amount;
    const lean = bell(t - line.accent + 0.13, 0.45) * amount;
    const sign = i % 2 === 0 ? -1 : 1;
    if (!muted[1]) {
      const help = bell(t - line.accent + 0.08, 0.48) * scale * w;
      const right = sign < 0 ? 0.17 : 0.52,
        left = sign < 0 ? 0.63 : 0.18;
      const accompanying = (0.22 + 0.62 * line.emphasis) * (line.intent === 'regret' ? 0.52 : 1);
      p.ParamHost = clamp(p.ParamHost * (1 + 0.11 * help));
      p.ParamGestureL += left * accompanying * help;
      p.ParamGestureR += right * accompanying * help;
      p.ParamWristL += 0.15 * left * help;
      p.ParamWristR += 0.17 * right * help;
      p.ParamArmOpenL += left * 0.34 * help;
      p.ParamArmOpenR += right * 0.25 * help;
    }
    const sad = line.intent === 'regret' || line.intent === 'caution',
      soft = line.intent === 'tender';
    const lift = line.intent === 'hope' || line.intent === 'surprise';
    const emphasis = clamp((line.emphasis - 0.35) * 1.35, 0.06, 0.85);
    if (!muted[2]) {
      p.ParamAngleY +=
        w * (clamp(line.pitch, -5, 5) * 0.53 + clamp(line.rise, -5, 5) * 0.38 * ramp(t, from, until)) * scale -
        3.25 * beat +
        (face ? amount * expression.pitch * 0.47 : 0);
      p.ParamAngleZ += amount * (face ? expression.tilt * 0.3 : 0) + sign * lean * 1.4;
      p.ParamNeckTurn += sign * (lean * 0.047 + amount * (sad ? 0.11 : soft ? 0.018 : 0.036));
      p.ParamBodyAngleY += (sad ? 2.24 : soft ? 1.35 : lift ? -0.61 : 0.26) * amount + emphasis * lean * 1.87;
      p.ParamBodyAngleX += sign * lean * 1.8;
      p.ParamHairFront += clamp(0.08 * (beat - lean), -0.15, 0.15);
    }
    const inhale = bell(t - from + 0.16, 0.22) * clamp(line.pauseIn / 0.51) * amount;
    p.ParamBreath = clamp(p.ParamBreath + 0.26 * inhale);
    p.ParamShoulderLiftL += 0.095 * inhale;
    p.ParamShoulderLiftR += 0.085 * inhale;
    if (!face) continue;
    if (!muted[3]) {
      const aside = sign * (sad ? 0.16 : line.mood === 'think' ? 0.24 : lift ? 0.08 : 0);
      p.ParamEyeBallX = mix(p.ParamEyeBallX, aside, amount);
      p.ParamEyeBallY = mix(
        p.ParamEyeBallY,
        sad ? -0.25 : line.mood === 'think' ? 0.22 : lift ? 0.125 : 0,
        amount
      );
      const blink = 1 - amount * (sad ? 0.17 : line.mood === 'resigned' ? 0.26 : soft ? 0.064 : 0);
      p.ParamEyeLOpen *= blink;
      p.ParamEyeROpen *= blink;
    }
    const f =
      line.intent === 'tender'
        ? 0.19
        : line.intent === 'hope'
          ? 0.27
          : line.intent === 'regret'
            ? -0.84
            : (expression.curve ?? (expression.value === -1 ? -0.27 : 0));
    curve += f * amount;
    // Stay on the current eyebrow shape, fading through zero between
    // unlike styles instead of stepping through unrelated expressions.
    const prev = lines[i - 1],
      next = lines[i + 1];
    const arrive =
      prev && prev.mood !== line.mood ? ramp(t, (prev.until + from) / 2, (prev.until + from) / 2 + 0.166) : 1;
    const leave =
      next && next.mood !== line.mood ? ramp(t, (next.from + until) / 2, (next.from + until) / 2 - 0.166) : 1;
    const weight = amount * arrive * leave;
    if (weight > moodStrength) {
      moodStrength = weight;
      matched = line;
    }
  }
  if (face) {
    p.ParamRestMood = 0;
    p.ParamMood = 0;
    p.ParamReaction = matched ? expressions[matched.mood].value : 0;
    p.ParamEmotionWeight = clamp(moodStrength);
    p.lineCurve = clamp(curve, -1, 1);
  }
}
