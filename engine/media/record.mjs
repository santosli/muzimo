// Microphone access starts only after a click. No camera or playback loopback.
// The recorder and every track close on stop, discard, error or page exit.
export async function beginRecording({ signal, onDeviceEnd }) {
  const ctx = new AudioContext({ sampleRate: 48000 });
  let stream,
    recorder,
    meter,
    input,
    stopped = false;
  const release = () => {
    stopped = true;
    if (recorder?.state === 'recording') recorder.stop();
    if (stream) for (const tr of stream.getTracks()) tr.stop();
    input?.disconnect();
    meter?.disconnect();
    if (ctx.state !== 'closed') void ctx.close().catch(() => {});
  };
  signal.addEventListener('abort', release, { once: true });
  try {
    await ctx.resume();
    signal.throwIfAborted();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false });
    signal.throwIfAborted();
    input = ctx.createMediaStreamSource(stream);
    meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    input.connect(meter);
    // Prefer lossless PCM on Chromium. Otherwise use the browser's native container.
    const type = ['audio/webm;codecs=pcm', 'audio/webm;codecs=opus', 'audio/mp4'].find((m) =>
      MediaRecorder.isTypeSupported(m)
    );
    recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const chunks = [],
      samples = new Float32Array(meter.fftSize);
    let level = 0.08,
      open = 0;
    const drained = new Promise((resolve) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => resolve(true);
      recorder.onerror = () => {
        resolve(false);
        if (!stopped) onDeviceEnd();
      };
    });
    for (const tr of stream.getTracks())
      tr.onended = () => {
        if (!stopped) onDeviceEnd();
      };
    recorder.start(1000);
    const start = ctx.currentTime;
    return {
      get elapsed() {
        return ctx.currentTime - start;
      },
      level() {
        meter.getFloatTimeDomainData(samples);
        let e = 0;
        for (const n of samples) e += n * n;
        const rms = Math.sqrt(e / samples.length);
        level = Math.max(0.021, level * 0.992, rms);
        const target = Math.min(1, Math.sqrt(Math.max(0, (rms - 0.003) / level)) * 0.86);
        open += (target - open) * (target > open ? 0.73 : 0.54);
        return open < 0.065 ? 0 : open;
      },
      async stop() {
        stopped = true;
        signal.removeEventListener('abort', release);
        if (recorder.state === 'recording') recorder.stop();
        for (const tr of stream.getTracks()) tr.stop();
        try {
          const ok = await Promise.race([
            drained,
            new Promise((resolve) => setTimeout(() => resolve(false), 3000)),
          ]);
          if (!ok || !chunks.length) return null;
          const data = await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer();
          const buffer = await ctx.decodeAudioData(data);
          if (buffer.duration < 0.25) return null;
          if (buffer.numberOfChannels === 1) return buffer;
          const mono = new AudioBuffer({
            length: buffer.length,
            numberOfChannels: 1,
            sampleRate: buffer.sampleRate,
          });
          mono.copyToChannel(buffer.getChannelData(0), 0);
          return mono;
        } finally {
          release();
        }
      },
    };
  } catch (error) {
    signal.removeEventListener('abort', release);
    release();
    throw error;
  }
}
