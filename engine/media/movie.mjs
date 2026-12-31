// Frames are explicitly sampled at their presentation timestamps. Playback
// speed and screen refresh rate cannot change the timing of the export.
import {
  Output,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  Quality,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeVideo,
  canEncodeAudio,
} from 'mediabunny';
import { endOnVoice } from './play-length.mjs';
import { gestureLength } from '../motion/motion.mjs';

export function dimensions(ratio, fine, custom = 16 / 9) {
  const aspect = { wide: 16 / 9, tall: 9 / 16, square: 1 }[ratio] || custom;
  const long = fine ? 2560 : 1920;
  const whole = (n) => Math.max(2, Math.round(n / 2) * 2);
  return {
    width: aspect >= 1 ? long : whole(long * aspect),
    height: aspect >= 1 ? whole(long / aspect) : long,
    frameRate: fine ? 60 : 30,
  };
}
export function capabilities(options) {
  const { alpha, width, height, frameRate, channels } = options;
  if (!window.isSecureContext || !window.VideoEncoder || (channels && !window.AudioEncoder))
    return Promise.resolve(null);
  const checkAudio = (codec) =>
    !channels || canEncodeAudio(codec, { numberOfChannels: channels, sampleRate: 48000 }).catch(() => false);
  const checkVideo = (codec) =>
    canEncodeVideo(codec, { width, height, frameRate, alpha: alpha ? 'keep' : 'discard' }).catch(() => false);
  return Promise.all([!alpha && checkVideo('avc'), checkAudio('aac'), checkVideo('vp9'), checkAudio('opus')]).then(
    ([h264, aac, vp9, opus]) => (h264 && aac ? 'mp4' : vp9 && opus ? 'webm' : null)
  );
}
export const durationOf = (type, seconds, action) =>
  type === 'spin' ? 10 : type === 'gesture' ? gestureLength(action) : seconds;
export async function movie({
  format,
  alpha,
  buffer,
  render,
  duration,
  width,
  height,
  frameRate,
  signal,
  progress,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const mp4 = format === 'mp4',
    high = frameRate > 30;
  const output = new Output({
    target: new BufferTarget(),
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
  });
  const visual = new CanvasSource(canvas, {
    codec: mp4 ? 'avc' : 'vp9',
    alpha: alpha ? 'keep' : 'discard',
    quality: new Quality({ bitrate: high ? (mp4 ? 17700000 : 13200000) : mp4 ? 9800000 : 7400000 }),
    keyFrameInterval: 2,
    latencyMode: 'quality',
  });
  const sound = buffer
    ? new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', quality: new Quality({ bitrate: 160000 }) })
    : null;
  // Snapping 1.75 s to a 30 Hz container grid gives the final half-frame
  // a duration of zero. Keep exact sample times for partial last frames.
  const frames = duration * frameRate;
  const wholeFrames = Math.abs(frames - Math.round(frames)) < 1e-6;
  output.addVideoTrack(visual, wholeFrames ? { frameRate } : {});
  if (sound) output.addAudioTrack(sound);
  try {
    await output.start();
    const n = Math.ceil(duration * frameRate - 1e-6);
    for (let i = 0; i < n; i++) {
      signal.throwIfAborted();
      const t = i / frameRate;
      render(canvas, t);
      await visual.add(t, Math.min(1 / frameRate, duration - t));
      if (sound && i % frameRate === 0) {
        const offset = Math.round(t * buffer.sampleRate);
        const length = Math.min(buffer.sampleRate, buffer.length - offset);
        const part = new AudioBuffer({
          length,
          sampleRate: buffer.sampleRate,
          numberOfChannels: buffer.numberOfChannels,
        });
        for (let c = 0; c < buffer.numberOfChannels; c++)
          part.copyToChannel(buffer.getChannelData(c).subarray(offset, offset + length), c);
        await sound.add(part);
      }
      if (i % 4 === 0 || i === n - 1) {
        progress((i + 1) / n);
        await new Promise((res) => setTimeout(res, 0));
      }
    }
    signal.throwIfAborted();
    visual.close();
    sound?.close();
    await output.finalize();
    if (mp4 && sound) endOnVoice(output.target.buffer, duration);
    return new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
}
