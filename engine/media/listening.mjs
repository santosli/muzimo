// Find the phrases, the stresses and the pauses in a voice without knowing a
// word of the language. Nothing leaves the page. Text can be typed in later.
export async function listen(buffer, signal, progress, words = []) {
  progress(0.1);
  const wave = downsample(buffer);
  await new Promise((r) => setTimeout(r));
  signal.throwIfAborted();
  progress(0.4);
  const m = measure(wave);
  await new Promise((r) => setTimeout(r));
  signal.throwIfAborted();
  progress(0.9);
  const lines = phrases(m, words);
  return { source: !lines.length ? 'quiet' : words.length ? 'speech' : 'tone', lines };
}
// Subtitles say what is said and roughly when. Spread each line over its span.
export function readCaptions(text, duration) {
  const at = (t) => { const [s, m = 0, h = 0] = t.replace(',', '.').split(':').reverse().map(Number); return s + 60 * m + 3600 * h; }, out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n'), i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [from, until] = lines[i].split('-->').map((t) => at(t.trim().split(/\s/)[0]));
    const said = lines.slice(i + 1).join(' ').replace(/<[^>]*>/g, '').trim(), parts = [];
    // One entry per word, or per character where words are not spaced. The
    // punctuation is not spoken, but it says where a sentence ends.
    for (const [token] of said.matchAll(/[\p{Script=Latin}\p{Script=Cyrillic}\p{N}'’-]+|[，,、；;：:]|[。．.！!？?…]|[^\s\p{P}]/gu)) {
      const last = parts.at(-1);
      if (/^[。．.！!？?…]$/.test(token)) { if (last) last.stop = 2; }
      else if (/^[，,、；;：:]$/.test(token)) { if (last) last.stop ??= 1; }
      else parts.push({ text: /^[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(token) ? token + ' ' : token });
    }
    if (!(until > from) || !parts.length) continue;
    parts.at(-1).stop = 2;
    parts.forEach((p, k) => { const t = from + ((k + 0.5) * (until - from)) / parts.length; if (t < duration) out.push({ ...p, t: t - 0.15, score: 1, given: true }); });
  }
  return out;
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const round = (x) => Math.round(x * 1000) / 1000;
const quantile = (list, f, def = 0) => (list.length ? list[Math.round(f * (list.length - 1))] : def);
const ordered = (list) => list.sort((a, b) => a - b);
const rate = 50,
  hz = 16000;
const median = (arr, def) => quantile(ordered(arr), 0.5, def);
const rmsDb = (v) => 10 * Math.log10(Math.max(1e-11, v));
export function downsample(buffer) {
  // The studio decodes audio at 48 kHz. A windowed sinc avoids folding high
  // consonants into lower frequencies on the way to mono 16 kHz.
  const data = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const length = buffer.length;
  const input = data.length === 1 ? data[0] : Float32Array.from(data[0], (x, i) => (x + data[1][i]) * 0.5);
  const step = buffer.sampleRate / hz;
  if (step === 1) return input.slice();
  const out = new Float32Array(Math.round(length / step));
  const radius = 18,
    edge = 0.945 / step;
  if (!Number.isInteger(step)) throw Error('需要 48 kHz 工作音轨');
  const taps = Float32Array.from({ length: radius * 2 + 1 }, (_, i) => {
    const x = (i - radius) * Math.PI;
    return (x === 0 ? edge : Math.sin(x * edge) / x) * (0.5 + 0.5 * Math.cos(x / (radius + 1)));
  });
  for (let i = 0, p = 0; i < out.length; i++, p += step) {
    let s = 0;
    const j = Math.max(0, radius - p),
      k = Math.min(taps.length, length - p + radius);
    for (let z = j; z < k; z++) s += input[p + z - radius] * taps[z];
    out[i] = s;
  }
  return out;
}

// A short-time difference function at 4 kHz. Only periodic windows count
// towards pitch. Relative semitones avoid confusing voice register with mood.
function fundamental(x, difference) {
  let sum = 0,
    lo = 0;
  for (let lag = 1; lag <= 65; lag++) {
    let d = 0;
    for (let i = 0; i < 118; i++) {
      const v = x[i] - x[i + lag];
      d += v * v;
    }
    sum += d;
    difference[lag] = sum > 1e-10 ? (d * lag) / sum : 1;
    if (lag >= 11 && difference[lag - 1] < 0.22 && difference[lag] > difference[lag - 1]) {
      lo = lag - 1;
      break;
    }
  }
  if (!lo) return 0;
  const l = difference[lo - 1],
    m = difference[lo],
    r = difference[lo + 1];
  const delta = clamp((0.5 * (l - r)) / Math.max(l + r - 2 * m, 1e-7), -0.5, 0.5);
  return 4000 / (lo + delta);
}
export function measure(wav) {
  const n = Math.ceil(wav.length / 320),
    levels = [],
    f0 = new Float32Array(n);
  const x = new Float32Array(184),
    d = new Float32Array(66);
  for (let i = 0; i < n; i++) {
    let power = 0;
    for (let j = i * 320; j < Math.min(wav.length, (i + 1) * 320); j++) power += wav[j] ** 2;
    levels.push(rmsDb(power / 320));
  }
  const sorted = ordered(levels.slice());
  const peak = quantile(sorted, 0.96, -110),
    noise = quantile(sorted, 0.12, -110);
  const floor = Math.max(-70, peak - 25, Math.min(peak - 13, noise + 6.8));
  for (let i = 0; i < n; i++) {
    if (levels[i] < floor - 4) continue;
    const start = i * 320 - 155;
    for (let j = 0, p = start; j < x.length; j++, p += 4)
      x[j] = p < 0 || p + 3 >= wav.length ? 0 : (wav[p] + wav[p + 1] + wav[p + 2] + wav[p + 3]) * 0.25;
    f0[i] = fundamental(x, d);
  }
  const voices = ordered([...f0].filter((v) => v > 0)),
    mid = quantile(voices, 0.5, 140);
  const pitch = [...f0].map((v) => (v ? 12 * Math.log2(v / mid) : null));
  const volume = ordered(levels.filter((v) => v >= floor));
  const normal = quantile(volume, 0.63, peak);
  return { duration: wav.length / hz, levels, floor, normal, pitch, voiced: voices.length, peak };
}

const secs = (v, n) => clamp(Math.round(v * rate), 0, n);
function activity(m, from, until) {
  const list = [];
  const first = secs(from, m.levels.length),
    end = secs(until, m.levels.length);
  let best = -1,
    bestWeight = -Infinity,
    pause = 0,
    quiet = 0;
  const db = [];
  let firstVoiced = end,
    last = -1;
  for (let i = first; i < end; i++) {
    const v = m.levels[i],
      p = m.pitch[i];
    if (v < m.floor) {
      quiet++;
      pause = Math.max(quiet, pause);
      continue;
    }
    quiet = 0;
    db.push(v);
    firstVoiced = Math.min(firstVoiced, i);
    last = i;
    const weight = v + clamp(p || 0, -4, 5) * 0.64 + (p == null ? -4 : 0);
    if (weight > bestWeight) {
      bestWeight = weight;
      best = i;
    }
    if (p != null && Math.abs(p) < 10.4) list.push(p);
  }
  const size = list.length,
    side = Math.max(2, Math.ceil(size * 0.3));
  const ending = median(list.slice(-side), 0) - median(list.slice(0, Math.max(1, size - side)), 0);
  ordered(list);
  ordered(db);
  const tone = quantile(list, 0.5);
  return {
    first: firstVoiced / rate,
    last: (last + 1) / rate,
    at: best < 0 ? from : (best + 0.5) / rate,
    prominence: round(quantile(db, 0.82, m.normal) - m.normal),
    level: round(quantile(db, 0.5, m.normal) - m.normal),
    pitch: round(tone),
    rise: round(size > 6 ? clamp(ending, -7, 7) : 0),
    range: round(quantile(list, 0.85) - quantile(list, 0.15)),
    pause: pause / rate,
    voice: size / rate,
  };
}

function split(m, tokens) {
  const phrases = [];
  let start = 0;
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i],
      b = tokens[i + 1],
      duration = a.t - tokens[start].t;
    if (a.given) {
      // Somebody wrote this text, so believe its punctuation.
      if (b && a.stop !== 2 && !(a.stop === 1 && duration > 1.9)) continue;
      phrases.push(tokens.slice(start, i + 1));
      start = i + 1;
      continue;
    }
    const boundary = b && b.t - a.t;
    const gap = boundary > 0.24 ? activity(m, a.t + 0.05, b.t - 0.04).pause : 0;
    const upcoming = tokens
      .slice(i + 1, i + 6)
      .map((o) => o.text)
      .join('');
    const timeToSplit =
      !b ||
      boundary >= 0.5 ||
      gap >= 0.162 ||
      (duration > 0.59 && /^(大家好|早上好|你们好|各位好|大家晚上好|谢谢大家|欢迎大家)/.test(upcoming)) ||
      (duration > 0.98 &&
        /^(但是|可是|不过|所以|然后|另外|为什么|结果|而且|然而|接下来|第一|第二|最后|如果|其实|比如|大家好|要是|反而|再说|或者|现在|当时|以前|也就是|这么说)/.test(
          upcoming
        )) ||
      (duration > 2.35 && (boundary > 0.34 || gap > 0.099)) ||
      (duration > 3.8 && boundary > 0.245) ||
      duration >= 5.08;
    if (!timeToSplit) continue;
    const part = tokens.slice(start, i + 1);
    const past = phrases.at(-1);
    if (past && (part.length === 1 || past.length === 1) && part[0].t - past.at(-1).t < 0.65 && past.length < 22)
      past.push(...part);
    else phrases.push(part);
    start = i + 1;
  }
  return phrases;
}
function voicedParts(m) {
  const out = [];
  let start = -1,
    last = -1;
  for (let i = 0; i < m.levels.length; i++) {
    if (m.levels[i] >= m.floor && m.pitch[i] != null) {
      if (start < 0) start = i;
      last = i;
    }
    if (start >= 0 && (i - last > 14 || i - start >= 168 || i + 1 === m.levels.length)) {
      if (last - start > 7) out.push([start / rate, last / rate + 0.03]);
      start = -1;
    }
  }
  return out;
}
export function phrases(m, raw) {
  const filtered = [];
  for (const tok of raw) {
    const t = clamp(tok.t + 0.15, 0, Math.max(0, m.duration - 0.045));
    const area = activity(m, t - 0.14, t + 0.2);
    if ((area.last <= 0 && !tok.given) || tok.score < 0.1 || !tok.text.trim()) continue;
    if (filtered.at(-1)?.text === tok.text && t - filtered.at(-1).t < 0.078) continue;
    filtered.push({ ...tok, t: round(t) });
  }
  const segments = split(m, filtered)
    .map((part, i, all) => {
      const start = part[0].t,
        end = part.at(-1).t;
      const prev = all[i - 1]?.at(-1)?.t ?? -8,
        next = all[i + 1]?.[0]?.t ?? Infinity;
      const left = Math.max(0, start - 0.12, (prev + start) * 0.5);
      const right = Math.min(m.duration, end + 0.31, (end + next) * 0.5);
      const a = activity(m, left, right);
      const from = Math.min(start, Math.max(left, a.first)),
        until = Math.max(Math.min(end + 0.1, right), a.last);
      const score = part.reduce((s, q) => s + q.score, 0) / part.length;
      const words = part.map((q) => q.t);
      return {
        from: round(from),
        until: round(until),
        text: part.map((q) => q.text).join('').trim(),
        score: round(score),
        words,
        ...a,
      };
    })
    .filter((a) => a.until - a.from > 0.08 && ((a.last > 0 && a.voice > 0.025) || a.text));
  const ambient = voicedParts(m);
  let cursor = 0;
  for (const [from, until] of ambient) {
    while (cursor < segments.length && segments[cursor].until < from - 0.15) cursor++;
    if (segments[cursor]?.from <= until + 0.15) continue;
    const a = activity(m, from, until);
    if (a.voice > 0.23 && until - from > 0.42)
      segments.splice(cursor, 0, { from, until, text: '', score: 0, words: [], ...a });
  }
  const speed = median(
    segments.filter((s) => s.text.length > 3).map((s) => s.text.length / (s.until - s.from)),
    5.4
  );
  return segments.map(({ first, last, pause, voice, ...s }, i) => {
    const pauseIn = Math.max(0, round(s.from - (segments[i - 1]?.until || 0)));
    const pauseOut = Math.max(0, round((segments[i + 1]?.from ?? m.duration) - s.until));
    const pace = s.text.length > 2 ? clamp(s.text.length / (s.until - s.from) / speed, 0.48, 1.68) : 1;
    const emphasis = clamp(
      0.39 +
        0.036 * s.prominence +
        0.029 * s.pitch +
        0.032 * (s.range - 2) +
        0.23 * (pace - 1) +
        0.1 * clamp(pauseIn / 0.6)
    );
    return { ...s, pauseIn, pauseOut, pace: round(pace), emphasis: round(emphasis) };
  });
}
