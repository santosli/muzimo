// Web Audio can be several buffers ahead of the speakers. Follow the
// device clock when it is current. Startup, suspension and device changes
// can deliver a zero or stale timestamp, so keep a bounded fallback.
export function outputTime(ctx, nowMs) {
  const current = ctx.currentTime;
  const stamp = ctx.getOutputTimestamp?.();
  if (stamp && stamp.contextTime > 0) {
    const age = (nowMs - stamp.performanceTime) / 1000;
    const audible = stamp.contextTime + age;
    if (age >= -0.05 && age <= 0.25 && current - audible >= -0.01 && current - audible <= 0.5)
      return Math.min(current, audible);
  }
  const lag = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  return Math.max(0, current - Math.min(0.5, Math.max(0, lag)));
}
