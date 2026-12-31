// Export the decoded take independently of the animation and the encoder.
export function wav(buffer) {
  const n = buffer.numberOfChannels,
    rate = buffer.sampleRate;
  const byteCount = buffer.length * n * 2;
  if (byteCount > 0xffffffff - 36) throw new RangeError('录音超出 WAV 容量');
  const head = new DataView(new ArrayBuffer(44));
  const label = (pos, text) => {
    for (let i = 0; i < text.length; i++) head.setUint8(pos + i, text.charCodeAt(i));
  };
  label(0, 'RIFF');
  head.setUint32(4, byteCount + 36, true);
  label(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, n, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * n * 2, true);
  head.setUint16(32, n * 2, true);
  head.setUint16(34, 16, true);
  label(36, 'data');
  head.setUint32(40, byteCount, true);
  const parts = [head],
    tracks = Array.from({ length: n }, (_, i) => buffer.getChannelData(i));
  for (let offset = 0; offset < buffer.length; offset += 65536) {
    const count = Math.min(65536, buffer.length - offset);
    const data = new DataView(new ArrayBuffer(count * n * 2));
    for (let i = 0; i < count; i++)
      for (let k = 0; k < n; k++) {
        const x = Math.max(-1, Math.min(1, tracks[k][offset + i]));
        data.setInt16(2 * (n * i + k), Math.round(x * (x < 0 ? 32768 : 32767)), true);
      }
    parts.push(data);
  }
  return new Blob(parts, { type: 'audio/wav' });
}
