// Background worker: builds ground pieces and exact shoreline surveys.
import { makeLand } from './land.js';
import { chunkData, transferList } from './chunks-data.js';
import { styleLand } from './style-trees.js';
import { qualityFor } from './quality.js';
import { surveyShore, shoreResolution } from './shore-survey.js';

let land = null;
const shoreCache = new Map();
onmessage = e => {
  const m = e.data;
  if (m.type === 'init') { land = makeLand(m.seed, m.mode, m.continentData); shoreCache.clear(); land.stamps.push(...m.stamps); land.stampsChanged && land.stampsChanged(); land.use && land.use.setStyle(styleLand(m.style)); land.use && land.use.setTune(m.tune); }
  else if (m.type === 'tune') { shoreCache.clear(); land.use && land.use.setTune(m.tune); }
  else if (m.type === 'style') { land.use && land.use.setStyle(styleLand(m.style)); }
  else if (m.type === 'stamps') { shoreCache.clear(); land.stamps.length = 0; land.stamps.push(...m.stamps); land.stampsChanged && land.stampsChanged(); }
  else if (m.type === 'build') {
    let shore = null, res = m.res;
    if (!m.prefetch) {
      shore = shoreCache.get(m.key);
      if (!shore) {
        shore = surveyShore(land, m.cx, m.cz);
        shoreCache.set(m.key, shore);
        if (shoreCache.size > 512) shoreCache.delete(shoreCache.keys().next().value);
      }
      res = shoreResolution(res, shore, m.distance ?? Infinity, qualityFor(m.quality));
    }
    const d = chunkData(land, m.cx, m.cz, res, m.treeRes, !m.prefetch && m.treeRes >= 32);
    postMessage({ id: m.id, key: m.key, res, requestedRes: m.res, treeRes: m.treeRes, ver: m.ver, shore, cacheStats:land.use?.cacheStats?.(), d }, transferList(d));
  }
};
