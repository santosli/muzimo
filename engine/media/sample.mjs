// The take that is playing when the page first opens. It is synthesised here
// from two pulses and three resonances, so no recording ships with the studio.
// Nonsense syllables with real vowels: enough to see the mouth work.
const rate = 48000;
const vowels = { a: [820, 1250, 2600], i: [300, 2250, 3000], u: [330, 780, 2300], e: [520, 1850, 2500], o: [480, 900, 2450] };
// consonant, vowel, start, length, pitch in semitones
const line = [
  ['n', 'i', 0.55, 0.24, 2], ['h', 'a', 0.81, 0.34, 4], ['m', 'a', 1.45, 0.2, 1], ['l', 'o', 1.66, 0.2, 3], ['t', 'a', 1.88, 0.36, 0],
  ['s', 'o', 2.7, 0.22, 2], ['l', 'a', 2.93, 0.2, 5], ['n', 'e', 3.15, 0.2, 3], ['m', 'i', 3.36, 0.22, 1], ['k', 'u', 3.6, 0.38, -2],
  ['t', 'i', 4.5, 0.18, 3], ['l', 'u', 4.7, 0.2, 5], ['w', 'a', 4.92, 0.24, 7], ['s', 'e', 5.18, 0.2, 4], ['n', 'o', 5.4, 0.44, 1],
  ['m', 'a', 6.4, 0.22, 0], ['h', 'i', 6.64, 0.2, 2], ['l', 'a', 6.86, 0.24, 3], ['t', 'o', 7.12, 0.24, 1], ['n', 'a', 7.38, 0.62, -3],
];
export const sampleSeconds = 8.6;
export function sampleWave() {
  const n = Math.round(rate * sampleSeconds), out = new Float32Array(n);
  let noise = 91;
  const hiss = () => ((noise = (noise * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const [c, v, at, length, semi] of line) {
    const from = Math.round(at * rate), m = Math.round(length * rate), lead = { s: 0.07, t: 0.035, k: 0.04, h: 0.05 }[c] ?? 0, soft = 'mnlw'.includes(c);
    const state = vowels[v].map((f) => { const w = Math.exp((-Math.PI * (60 + f * 0.05)) / rate); return { a: 2 * w * Math.cos((2 * Math.PI * f) / rate), b: -w * w, g: (1 - w) * 1.1, p: 0, q: 0 }; });
    const sound = new Float32Array(m);
    let phase = 0;
    for (let i = 0; i < m && from + i < n; i++) {
      const t = i / rate, u = i / m, f0 = 232 * 2 ** ((semi + 1.4 * Math.sin(Math.PI * u) - 1.6 * u) / 12) * (1 + 0.006 * Math.sin(t * 34));
      phase = (phase + f0 / rate) % 1;
      const swell = Math.min(1, Math.max(0, t - lead) / 0.03) * Math.min(1, (length - t) / 0.07), closed = soft ? Math.min(1, 0.16 + t / 0.06) : 1;
      const source = (phase < 0.4 ? Math.sin((Math.PI * phase) / 0.4) : 0) - 0.25 + 0.02 * hiss();
      let y = 0;
      state.forEach((s, k) => { const x = source * s.g + s.a * s.p + s.b * s.q; s.q = s.p; s.p = x; y += x * [1, 0.62, 0.26][k] * (k ? closed : 1); });
      sound[i] = y * swell * closed;
      if (lead && t < lead + 0.02) sound[i] += hiss() * (c === 's' ? 0.5 : 0.3) * 0.02 * Math.sin(Math.PI * Math.min(1, t / (lead + 0.02)));
    }
    // Every vowel resonates differently. Bring the syllables to one level.
    let power = 0;
    for (const x of sound) power += x * x;
    const gain = (0.1 + 0.006 * semi) / Math.sqrt(power / m);
    for (let i = 0; i < m && from + i < n; i++) out[from + i] += sound[i] * gain;
  }
  let top = 0;
  for (const x of out) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < n; i++) out[i] *= 0.5 / top;
  return out;
}
