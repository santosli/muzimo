import { pose, analyse, sampleAction, gestureLength } from '../motion/motion.mjs';
import { signs } from '../motion/signs.mjs';
import { activeInteraction } from '../motion/contacts.mjs';
import { presence } from '../motion/presence.mjs';
import { motionHistory } from '../motion/inertia.mjs';
import { routeDistance } from '../motion/locomotion.mjs';
import { lane, byTime, overlaps, protectLayers } from '../motion/layers.mjs';
import { inflect } from '../motion/direction.mjs';
import { wardrobeFrame } from './wardrobe.mjs';
import { cameraAt } from '../motion/shots.mjs';
import { outputTime } from './playhead.mjs';
import { ramp, clamp } from '../motion/shape.mjs';

export const defaults = () => ({
  amount: 0.8,
  face: 1,
  sensitivity: 1,
  lipOffsetMs: 0,
  front: true,
  mood: 'auto',
});
export const prettyTime = (t) => {
  const tenth = Math.max(0, Math.floor(t * 10 + 1e-4)),
    sec = Math.floor(tenth / 10);
  const two = (n) => String(n).padStart(2, '0');
  return two(Math.floor(sec / 60)) + ':' + two(sec % 60) + '.' + (tenth % 10);
};
export async function decode(data) {
  const ctx = new OfflineAudioContext(2, 1, 48000);
  const b = await ctx.decodeAudioData(data.slice(0));
  if (b.duration < 0.12) throw new Error('音频太短，请选择更长的素材。');
  if (b.numberOfChannels <= 2) return b;
  const mono = new AudioBuffer({ sampleRate: 48000, numberOfChannels: 1, length: b.length });
  const sum = mono.getChannelData(0);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const input = b.getChannelData(ch);
    for (let i = 0; i < sum.length; i++) sum[i] += input[i] / b.numberOfChannels;
  }
  return mono;
}
export function prepareAudio(buffer) {
  const ch = buffer.numberOfChannels,
    signal = buffer.getChannelData(0);
  let samples = signal;
  if (ch > 1) {
    samples = signal.slice();
    for (let c = 1; c < ch; c++) {
      const r = buffer.getChannelData(c);
      for (let i = 0; i < samples.length; i++) samples[i] += r[i];
    }
    for (let j = 0; j < samples.length; j++) samples[j] /= ch;
  }
  const track = analyse(samples, buffer.sampleRate);
  const count = 2304;
  const peaks = Array.from({ length: count }, (_, k) => {
    let v = 0;
    const start = Math.floor((k * samples.length) / count),
      end = Math.floor(((k + 1) * samples.length) / count);
    for (let i = start; i < end; i++) v += samples[i] ** 2;
    return Math.sqrt(v / Math.max(1, end - start));
  });
  const ordered = peaks.slice().sort((a, b) => a - b);
  const peak = Math.max(0.01, ordered[Math.floor(count * 0.985)]);
  return {
    buffer,
    track,
    peaks: peaks.map((v) => clamp(v / peak)),
    duration: buffer.duration,
  };
}
export function bodyWeight(stance, shot, track, t) {
  if (stance === 'stand') return 0;
  if (stance === 'talk' || shot === 'half') return 1;
  if (!track) return 0;
  const fade = Math.min(0.82, track.duration * 0.26);
  return ramp(t, 0, fade) * ramp(t, track.duration, track.duration - fade);
}
export function samplePerformance(session, t, options = {}) {
  const clock = options.gesture ? (options.at ?? 0) : t;
  const body = (u) =>
    options.gesture
      ? sampleFrame(session, t, { ...options, at: u }, true)
      : sampleFrame(session, u, options, true);
  const p = motionHistory(sampleFrame(session, t, options), body, Math.max(0, clock));
  p.clock = clock;
  return p;
}
function sampleFrame(session, t, { quiet = false, idle = false, gesture, at = 0 }, bodyOnly = false) {
  const { settings, audio, cues, view, stance } = session;
  const direction = !quiet && audio ? session.direction : null;
  const track = quiet || !audio ? null : direction ? { ...audio.track, beats: [], blinks: [] } : audio.track;
  let p = pose(t, track, idle ? { ...settings, amount: settings.amount * 0.27 } : settings);
  p.ParamHost = bodyWeight(stance, view.shot, track, t);
  if (track && direction) inflect(p, t, direction, settings, session.muted ?? []);
  const events = gesture ? [{ name: gesture, time: 0 }] : quiet ? [] : cues;
  const clock = gesture ? at : t;
  // Resolve simultaneous cues by lane, never by insertion order.
  const active = [];
  let extent = 0,
    position = 0,
    jump = false;
  for (const cue of events) {
    if (!gesture && session.muted?.[lane(cue.name)]) continue;
    const age = clock - cue.time,
      length = gestureLength(cue.name);
    if (age >= 0 && age < length) active[lane(cue.name)] = { name: cue.name, age, strength: cue.strength ?? 1 };
    if (cue.name === 'jump') jump = true;
    if (view.travel && view.shot === 'full') {
      const distance = routeDistance(cue.name);
      extent += distance;
      if (distance && age >= length) position += distance;
    }
  }
  for (const [key, event] of active.entries()) {
    if (!event) continue;
    const weight = event.strength;
    const out = sampleAction(p, event.name, event.age, quiet, weight);
    p = protectLayers(p, out, key, active);
    if (key === 0 && extent) position += p.gait?.travel || 0;
  }
  if (session.acting) presence(p, clock, session, direction, quiet, bodyOnly);
  if (bodyOnly) return p;
  // Keep the entire route in the same frame, even between cues. The
  // trajectory is stateless so scrubbing and offline rendering agree.
  if (extent || jump) p.route = { extent, z: position - extent / 2, jump };
  if (direction?.shots.length && view.directed && direction.camera !== 'still') {
    p.lens = cameraAt(direction, t);
    p.wideHands = cues.some((c) => Object.hasOwn(signs, c.name) || activeInteraction(c.name));
  }
  if (!quiet) Object.assign(p, wardrobeFrame(session.wardrobe, t, session.audio?.duration));
  return p;
}
export function addCue(list, name, at, duration) {
  const length = gestureLength(name);
  const time = Math.min(Math.max(0, duration - length), Math.round(Math.max(0, at) * 1e3) / 1e3);
  const cue = { name, time };
  const next = list.filter((v) => !overlaps(v, cue, gestureLength));
  next.push(cue);
  return { time, replaced: next.length <= list.length, list: next.sort(byTime) };
}
export function buildTake(session) {
  const frozen = {
    audio: session.audio,
    acting: session.acting ? structuredClone(session.acting) : null,
    muted: session.muted?.slice(),
    wardrobe: session.wardrobe ? structuredClone(session.wardrobe) : null,
    direction: session.direction ? structuredClone(session.direction) : null,
    settings: { ...session.settings },
    cues: session.cues.map((v) => ({ ...v })),
    view: { ...session.view },
    stance: session.stance,
  };
  return { duration: frozen.audio.duration, sample: (t) => samplePerformance(frozen, t) };
}

export class Player {
  context = null;
  source = null;
  elapsed = 0;
  t0 = 0;
  generation = 0;
  playing = false;
  ready = false;
  constructor(ended) {
    this.ended = ended;
  }
  time(now = performance.now()) {
    if (!this.playing) return this.elapsed;
    const t = outputTime(this.context, now);
    return Math.min(this.duration, this.elapsed + Math.max(0, t - this.t0));
  }
  async play(buffer, start) {
    this.pause();
    const ticket = this.generation;
    this.context ??= new AudioContext({ latencyHint: 'interactive' });
    await this.context.resume();
    if (ticket !== this.generation) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    this.duration = buffer.duration;
    this.elapsed = clamp(start, 0, buffer.duration);
    this.t0 = this.context.currentTime + 0.024;
    source.onended = () => {
      if (ticket !== this.generation) return;
      const finish = () => {
        if (ticket !== this.generation) return;
        if (
          this.duration - this.time() > 0.006 &&
          this.context.currentTime < this.t0 + this.duration - this.elapsed + 0.5
        )
          return requestAnimationFrame(finish);
        this.pause();
        this.elapsed = this.duration;
        this.ended();
      };
      finish();
    };
    this.source = source;
    this.playing = true;
    source.start(this.t0, this.elapsed);
  }
  pause() {
    this.generation++;
    this.elapsed = this.time();
    this.playing = false;
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    return this.elapsed;
  }
}
