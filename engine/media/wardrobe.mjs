// Costume changes on the audio clock. A marker starts a reveal; everything is
// computed from time, so scrubbing backwards and exporting agree.
export const revealSeconds = 0.9;
export const outfits = {};
export const outfitIds = [];
export let original = '';
export function stockWardrobe(looks) {
  for (const k of outfitIds.splice(0)) delete outfits[k];
  for (const [id, { name, label, tint }] of Object.entries(looks)) {
    outfits[id] = { name, label, tint };
    outfitIds.push(id);
  }
  original = outfitIds[0];
}
export const isOutfit = (id) => typeof id === 'string' && Object.hasOwn(outfits, id);
export function fixedCostume(id = original) {
  return { fixed: isOutfit(id) ? id : original, follow: false, changes: [] };
}
export function wardrobeFrom(data, duration = Infinity) {
  const base = fixedCostume(data?.fixed);
  if (!Array.isArray(data?.changes)) return base;
  const sorted = data.changes
    .filter((c) => c && isOutfit(c.id) && Number.isFinite(c.time) && c.time >= 0 && c.time < duration)
    .slice(0, 2048)
    .sort((a, b) => a.time - b.time);
  const changes = [];
  for (const { time, id } of sorted) {
    if (changes.at(-1)?.time === time) changes.pop();
    if (changes.at(-1)?.id !== id) changes.push({ time, id });
  }
  if (changes.length && changes[0].time !== 0) changes.unshift({ time: 0, id: base.fixed });
  return { ...base, changes, follow: data.follow === true && changes.length > 0 };
}
export function outfitAt(track, t) {
  if (track?.follow) {
    for (let i = track.changes.length - 1; i >= 0; --i) if (t >= track.changes[i].time) return track.changes[i].id;
  }
  return track?.fixed ?? original;
}
// Compute entirely from time, including when scrubbing backwards or
// exporting out of order. Short segments finish before the next marker.
export function wardrobeFrame(track, t, duration = Infinity) {
  const outfit = outfitAt(track, t);
  if (track?.follow) {
    const i = track.changes.findLastIndex((c) => c.time <= t);
    if (i > 0) {
      const start = track.changes[i].time;
      const end = Math.min(start + revealSeconds, track.changes[i + 1]?.time ?? duration, duration);
      const from = track.changes[i - 1].id;
      if (from !== outfit && t < end) return { outfit, reveal: { from, progress: (t - start) / (end - start) } };
    }
  }
  return { outfit };
}

export function insertCostume(track, t, id, duration) {
  const time = Math.min(Math.round(Math.max(0, t) * 1000) / 1000, Math.max(0, duration - 1 / 60));
  const list = track.changes.length ? track.changes : [{ time: 0, id: track.fixed }];
  const changes = list.filter((c) => Math.abs(c.time - time) >= 0.016 || (c.time === 0 && time !== 0));
  changes.push({ time, id });
  return wardrobeFrom({ ...track, follow: true, changes }, duration);
}
export function costumeClips(track, duration) {
  const changes = track.changes.length ? track.changes : [{ time: 0, id: track.fixed }];
  return changes.map((c, i) => ({ ...c, label: outfits[c.id].label, until: changes[i + 1]?.time ?? duration }));
}

// Moving a boundary shortens one segment and lengthens its neighbour.
// The opening look stays at zero and every later cut keeps its order.
export function retimeCostume(track, index, at, duration) {
  const { changes } = track;
  if (index <= 0 || !changes[index] || !Number.isFinite(at)) return track;
  const lo = changes[index - 1].time + 1 / 60;
  const hi = (changes[index + 1]?.time ?? duration) - 1 / 60;
  if (hi < lo) return track;
  const time = Math.max(lo, Math.min(hi, Math.round(at * 1000) / 1000));
  if (time === changes[index].time) return track;
  return { ...track, follow: true, changes: changes.map((c, j) => (j === index ? { ...c, time } : c)) };
}
