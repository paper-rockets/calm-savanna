// Background worker: plans villages (layout, roads, fields) so the page never freezes while one is worked out.
import { makeLand } from './land.js';
import { styleLand } from './style-trees.js';
import { finishSteps } from '../build-steps.js';
import { createWorldTerrainSteps, villageSurfacePixels } from '../world-terrain.js';
import { planVillage, cfgFunctions } from './village-planner.js';
import { packPaths, plainCfg, unpackPaths, restoreFns } from './plan-pack.js';

let land = null, stampKey = '';
onmessage = e => {
  const m = e.data;
  if (m.type === 'init') {
    land = makeLand(m.seed, m.mode, m.continentData); stampKey = '';
    land.use && land.use.setStyle(styleLand(m.style)); land.use && land.use.setTune(m.tune);
  } else if (m.type === 'plan' || m.type === 'prepare') {
    try {
      // same stamps (flat village ground) and sliders as the page had when it asked
      const key = JSON.stringify(m.stamps);
      if (key !== stampKey) { stampKey = key; land.stamps.length = 0; land.stamps.push(...m.stamps); land.stampsChanged && land.stampsChanged(); }
      land.use && land.use.setTune(m.tune);
      land.use && land.use.setStyle(styleLand(m.style));
      if (m.type === 'prepare') {
        const cfg = { ...m.cfg, ...cfgFunctions(land, m.spec) };
        const L = restoreFns(unpackPaths(m.L), cfg);
        const t = finishSteps(createWorldTerrainSteps(L, cfg));
        const prepared = { terrain: { E: t.E, N: t.N, step: t.step, h: t.h }, roads: L.roads.map(r => r.hs), plazas: L.plazas.map(p => p.y), buildings: L.buildings.map(b => [b.y,b.minH]), ponds: L.ponds.map(p => p.level), rivers: packPaths(L.rivers), surface: villageSurfacePixels(L,t) };
        postMessage({ id: m.id, prepared }, [t.h.buffer, ...(prepared.surface ? [prepared.surface.buffer] : [])]);
        return;
      }
      const { L, cfg } = planVillage(land, m.spec, m.style);
      postMessage({ id: m.id, L: packPaths(L), cfg: plainCfg(cfg) });
    } catch (err) { postMessage({ id: m.id, error: String(err && err.stack || err) }); }
  }
};
