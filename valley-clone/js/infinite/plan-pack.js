// Village plans cross from the plan worker to the page by structured copy. Path objects (geom.js) lose their
// methods on the way, so they are swapped for plain markers and rebuilt on the other side.
import { Path } from '../geom.js';
import { makeNoise, hash } from '../rng.js';

export function packPaths(v, seen = new WeakMap()) {
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (v instanceof Path) return { __path: 1, pts: v.pts, closed: v.closed };
  if (seen.has(v)) return seen.get(v);
  const out = Array.isArray(v) ? [] : {};
  seen.set(v, out);
  for (const k of Object.keys(v)) if (typeof v[k] !== 'function') out[k] = packPaths(v[k], seen);   // layout.js keeps land functions on L: put back by restoreFns
  return out;
}
export function unpackPaths(v, memo = new Map()) {
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (memo.has(v)) return memo.get(v);
  if (v.__path) { const p = new Path(unpackPaths(v.pts, memo), v.closed); memo.set(v, p); return p; }
  memo.set(v, v);
  for (const k of Object.keys(v)) v[k] = unpackPaths(v[k], memo);
  return v;
}
// the plan's plain fields only (the five land functions are rebuilt by cfgFunctions on the page)
export function plainCfg(cfg) {
  const o = {};
  for (const k of Object.keys(cfg)) if (typeof cfg[k] !== 'function') o[k] = cfg[k];
  return o;
}
// the functions layout.js leaves on L (all derived from cfg, or from the seed alone)
export function restoreFns(L, cfg) {
  L.surfaceFn = cfg.surfaceFn; L.waterFn = cfg.waterFn; L.lakeFn = cfg.lakeFn;
  L.h0 = cfg.heightFn; L.noise = makeNoise(hash(cfg.seed >>> 0, 'noise'));
  return L;
}
