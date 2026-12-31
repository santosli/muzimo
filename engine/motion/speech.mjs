// Mouth shapes from the sound itself: no transcript, no language model.
const limit = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => {
  const u = limit((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const db = (a, b) => 10 * Math.log10((a + 1e-12) / (b + 1e-12));

// Short Hann-windowed spectrum, centred on the time being labelled. Average
// input samples down to roughly 12 kHz first. Reuse buffers for long recordings.
function analyser(samples, sr) {
  const step = Math.max(1, Math.round(sr / 12000));
  const hz = sr / step;
  const size = 256;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  const reverse = new Uint8Array(size);
  const hann = new Float64Array(size);
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  const band = new Uint8Array(size / 2);
  const bands = new Float64Array(6);
  const edges = [390, 700, 1150, 1780, 3100, Infinity];
  for (let i = 0; i < size; i++) {
    reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) << 7);
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
    if (i >= size / 2) continue;
    cos[i] = Math.cos((2 * Math.PI * i) / size);
    sin[i] = -Math.sin((2 * Math.PI * i) / size);
    band[i] = edges.findIndex((edge) => (i * hz) / size < edge);
  }
  return (center) => {
    let at = center - (size / 2) * step;
    let mean = 0;
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++, at++)
        if (at >= 0 && at < samples.length) sum += samples[at];
      mean += sum;
      imag[i] = sum;
    }
    mean /= size;
    for (let i = 0; i < size; i++) real[reverse[i]] = ((imag[i] - mean) * hann[i]) / step;
    imag.fill(0);
    for (let half = 1; half < size; half *= 2) {
      const stride = size / (2 * half);
      for (let base = 0; base < size; base += 2 * half) {
        for (let a = base, k = 0; a < base + half; a++, k += stride) {
          const b = a + half;
          const r = cos[k] * real[b] - sin[k] * imag[b];
          const s = cos[k] * imag[b] + sin[k] * real[b];
          real[b] = real[a] - r;
          imag[b] = imag[a] - s;
          real[a] += r;
          imag[a] += s;
        }
      }
    }
    bands.fill(0);
    for (let i = 1; i < size / 2; i++) bands[band[i]] += real[i] ** 2 + imag[i] ** 2;
    return bands;
  };
}

function smooth(values, radius, lead) {
  return values.map((_, i) => {
    let sum = 0;
    for (let j = -radius; j <= radius; j++)
      sum += (radius + 1 - Math.abs(j)) * (values[i + j + lead] || 0);
    return sum / (radius + 1) ** 2;
  });
}

// A syllable can close the lips faster than the mandible settles. Filter the
// two muscle responses independently on the audio timeline so a seek or a
// different export frame rate always yields the same face.
export function faceMotion({ lip, width }, rate) {
  const jaw = lip.map((open, i) => open * (1 - 0.25 * Math.max(0, width[i])));
  const cheek = width.map((form, i) => form * ramp(lip[i], 0.03, 0.22));
  return {
    jaw: smooth(jaw, Math.round(0.055 * rate), -1),
    cheek: smooth(cheek, Math.round(0.075 * rate), -1),
  };
}

// Estimate visible articulation, without transcribing the speaker. A voiced
// hum can be loud with closed lips. A sibilant can be loud with a small gap.
export function speechFromAudio(samples, sr, rate, envelope) {
  const n = envelope.length;
  const spectrum = analyser(samples, sr);
  const jaw = new Float32Array(n);
  const form = new Float32Array(n);
  const closure = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (envelope[i] < 0.012) {
      closure[i] = 1;
      continue;
    }
    const [low, body, back, middle, front, hiss] = spectrum(Math.round(i * sr / rate));
    const core = body + back;
    const air = middle + front + hiss;
    const level = envelope[i];
    const active = ramp(level, 0.018, 0.13);
    // A narrow tone has too few overtones to identify a vowel or nasal.
    // Follow its amplitude in that case.
    if (db(air, low) < -56) {
      jaw[i] = level * active;
      continue;
    }
    const resonant = ramp(db(core + 0.7 * middle, low + front + hiss), -22, -7);
    const sibilant = ramp(db(hiss, low + core + middle), -11, 2);
    const nasal =
      ramp(db(core, low), -18, -23) * ramp(db(air, low), -20, -27) * ramp(db(hiss, low), -30, -38);
    const round = ramp(db(air, core), -7, -21) * ramp(db(core, low), -23, -13);
    const spread = ramp(db(front + hiss, core + middle), -6, 4);
    const opening = (0.21 + 0.54 * resonant) * (0.41 + 0.59 * Math.sqrt(level)) * (1 - 0.18 * round);
    jaw[i] = active * (opening * (1 - sibilant) + 0.16 * sibilant);
    form[i] = active * (0.86 * spread - 0.85 * round);
    closure[i] = Math.max(nasal, 1 - ramp(level, 0.014, 0.068));
  }
  // Anticipate vowels slightly. Preserve short closed intervals instead of
  // averaging the vowel on either side across them.
  const lip = smooth(jaw, 4, 1);
  const width = smooth(form, 5, 1);
  const contact = closure.map((v, i) => Math.max(v, closure[i - 1] || 0, closure[i + 1] || 0));
  const shut = smooth(contact, 2, 0);
  for (let i = 0; i < n; i++) {
    lip[i] *= 1 - ramp(shut[i], 0.28, 0.72);
    if (lip[i] < 0.065) lip[i] = 0;
  }
  // Bound the rate of travel on both sides of a stop without blurring it.
  for (let i = 1; i < n; i++) lip[i] = Math.min(lip[i], lip[i - 1] + 0.125);
  for (let i = n - 2; i >= 0; i--) lip[i] = Math.min(lip[i], lip[i + 1] + 0.125);
  return { lip, width };
}
