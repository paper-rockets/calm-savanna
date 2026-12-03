// Background worker for the near ground picture (near-atlas-data.js); same land set-up as horizon-worker.js.
// Gets a list of 64 m blocks (nearest first), sends finished blocks back about 4 times a second, and takes a new
// list at any time (the old one is dropped: the camera moved on).
import { makeLand } from './land.js';
import { nearBlock } from './near-atlas-data.js';
let land, queue = [], step = 1, job = 0, running = false;
function work() {
  running = false;
  const t0 = performance.now(), done = [], bufs = [];
  while (queue.length && performance.now() - t0 < 250) {
    const [bx, bz] = queue.shift(), px = nearBlock(land, bx, bz, step);
    done.push({ bx, bz, px }); if (px) bufs.push(px.buffer);
  }
  if (done.length) postMessage({ job, step, done }, bufs);
  if (queue.length) { running = true; setTimeout(work, 0); }   // lets a new list in between batches
}
onmessage = ({ data: m }) => {
  if (m.land) {
    if (!land || land.seed !== m.seed || land.mode !== (m.mode || 'endless')) land = makeLand(m.seed, m.mode || 'endless');
    if (m.tune) land.use.setTune(m.tune);
    land.use.setStyle(m.style || null);
    land.stamps.length = 0; land.stamps.push(...(m.stamps || [])); land.stampsChanged();
  }
  queue = m.blocks.slice(); step = m.step; job = m.job;
  if (!running && queue.length) { running = true; setTimeout(work, 0); }
};
