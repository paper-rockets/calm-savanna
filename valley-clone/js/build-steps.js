// Both entry points consume the same recipe, preserving geometry and random-number order.
export function finishSteps(steps) {
  let next;
  do { next = steps.next(); } while (!next.done);
  return next.value;
}

// Resume after drawing. A timer also lets builds finish when the browser tab is hidden.
function afterFrame() {
  return new Promise(resolve => {
    let frame, timer;
    const done = () => { cancelAnimationFrame(frame); clearTimeout(timer); resolve(); };
    frame = requestAnimationFrame(() => { clearTimeout(timer); timer = setTimeout(done, 0); });
    timer = setTimeout(done, 50);
  });
}

export async function finishStepsAsync(steps, { valid = () => true, budget = 4, onSlice } = {}) {
  try {
    while (valid()) {
      const start = performance.now();
      let next;
      do { next = steps.next(); } while (!next.done && valid() && performance.now() - start < budget);
      onSlice?.(performance.now() - start);
      if (next.done) return next.value;
      await afterFrame();
    }
    return null;
  } finally {
    // Runs the recipe's cleanup if it was cancelled or threw partway through.
    steps.return();
  }
}
