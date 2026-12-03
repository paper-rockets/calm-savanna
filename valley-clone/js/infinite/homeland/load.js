// Generate the continent off the UI thread, then transfer its grids once.
export function loadContinent(seed, { cells = 1020 } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' });
    const finish = () => worker.terminate();
    worker.onmessage = ({ data }) => {
      finish();
      if (data.error) reject(new Error(data.error));
      else resolve(data.continent);
    };
    worker.onerror = event => { finish(); reject(new Error(event.message || 'Continent worker failed')); };
    worker.onmessageerror = () => { finish(); reject(new Error('Unable to receive continent data')); };
    worker.postMessage({ seed, cells });
  });
}
