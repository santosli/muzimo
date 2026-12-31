// WebCodecs AAC encoders flush a whole final packet. Some desktop builds
// put those extra samples in the movie duration even with a priming edit.
// Limit that existing edit to the known end of the source voice. Preserve
// every encoded packet, timestamp, chunk offset and priming sample.
//
// Only the simple two-track v0 output created by our own MP4 muxer is
// eligible. Do not parse imports, fragmented output, WebM or other layouts.
export function endOnVoice(buffer, seconds) {
  const v = new DataView(buffer);
  const u = (at) => v.getUint32(at);
  function children(parent, tag) {
    if (!parent) return [];
    const list = [];
    for (let i = parent.start; i + 8 <= parent.end;) {
      const n = u(i);
      if (n < 8 || i + n > parent.end) return [];
      const id = String.fromCharCode(...new Uint8Array(buffer, i + 4, 4));
      if (id === tag) list.push({ start: i + 8, end: i + n });
      i += n;
    }
    return list;
  }
  function one(box, tag) {
    const list = children(box, tag);
    return list.length === 1 ? list[0] : null;
  }
  const supported = (box, bytes) => box && box.end - box.start >= bytes && v.getUint8(box.start) === 0;
  const movie = one({ start: 0, end: v.byteLength }, 'moov');
  const global = one(movie, 'mvhd');
  const tracks = children(movie, 'trak');
  if (!supported(global, 20) || tracks.length !== 2) return false;
  const kind = (track) => {
    const h = one(one(track, 'mdia'), 'hdlr');
    return supported(h, 12) ? String.fromCharCode(...new Uint8Array(buffer, h.start + 8, 4)) : '';
  };
  const sound = tracks.find((t) => kind(t) === 'soun'),
    picture = tracks.find((t) => kind(t) === 'vide');
  const audio = one(sound, 'tkhd'),
    video = one(picture, 'tkhd');
  const edit = one(one(sound, 'edts'), 'elst');
  if (!supported(audio, 24) || !supported(video, 24) || !supported(edit, 20)) return false;
  if (u(edit.start + 4) !== 1 || v.getInt32(edit.start + 12) < 0 || u(edit.start + 16) !== 65536) return false;
  const rate = u(global.start + 12),
    end = u(video.start + 20),
    total = u(global.start + 16);
  if (!rate || !Number.isFinite(seconds) || !end || Math.abs(end - rate * seconds) > 2) return false;
  if (total <= end || total - end > rate * 0.065 || u(audio.start + 20) !== total || u(edit.start + 8) !== total)
    return false;
  for (const offset of [global.start + 16, audio.start + 20, edit.start + 8]) v.setUint32(offset, end);
  return true;
}
