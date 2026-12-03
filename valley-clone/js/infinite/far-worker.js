// Background worker for the continent-wide pieces: the coarse far ground and the painted map picture.
import { makeLand } from './land.js';
import { farData } from './far-data.js';

onmessage = e => {
  const m = e.data;
  if (m.type !== 'make') return;
  const land = makeLand(m.seed, 'homeland', m.continentData);
  land.stamps.push(...m.stamps); land.stampsChanged();
  const t = performance.now();
  const far = farData(land);
  postMessage({ type: 'far', ver: m.ver, far, ms: performance.now() - t }, [far.pos.buffer, far.nor.buffer, far.col.buffer, far.idx.buffer]);
};
