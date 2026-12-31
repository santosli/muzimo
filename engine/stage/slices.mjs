// A figure takes a couple of seconds to build. The builders are generators
// that pause between parts, so the same code can run in one go (exports,
// tests, comparisons) or in slices that leave the page free in between.
export function runNow(steps) {
  let step;
  do step = steps.next();
  while (!step.done);
  return step.value;
}
export async function runSliced(steps, budget = 40) {
  for (;;) {
    const start = performance.now();
    let step;
    do step = steps.next();
    while (!step.done && performance.now() - start < budget);
    if (step.done) return step.value;
    await new Promise((resolve) => setTimeout(resolve));
  }
}
