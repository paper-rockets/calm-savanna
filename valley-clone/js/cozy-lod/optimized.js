// Optimized size: the harbour tool's own best close-up building, made on the spot for the building you stand next to.
// It costs 0.3-1.6 s of work, so only one is made at a time and the harbour code is loaded only when first needed.
import * as THREE from 'three';

let lib = null, busy = false;
async function harbour() {
  if (lib) return lib;
  const [materials, catalog, proof, landmarks, civic, matched] = await Promise.all([
    import('../cozy/materials.js'), import('../cozy/catalog.js'), import('../cozy/building-proof.js'),
    import('../cozy/landmarks.js'), import('../cozy/civic.js'), import('../cozy/matched-optimization.js'),
  ]);
  const mats = materials.createMaterials(THREE, 4217);
  for (const m of Object.values(mats)) m.userData.shared = true;   // shared by every village, never disposed with one
  lib = {
    mats, optimizeMatched: matched.optimizeMatched, extensions: catalog.EXTENSIONS,
    recipe: Object.fromEntries(catalog.CATALOG.map(r => [r[0], r[3]])),
    factories: { core: proof.buildProof, landmarks: landmarks.buildLandmark, civic: civic.buildCivic },
  };
  return lib;
}
async function factory(name) {
  if (!lib.factories[name]) { const e = lib.extensions[name]; lib.factories[name] = (await import('../cozy/' + e.path.slice(2)))[e.factory]; }
  return lib.factories[name];
}
const nextFrame = () => new Promise(r => setTimeout(r, 0));

// Resolves { group, triangles, dispose } or null when another one is being made (ask again later).
export async function buildOptimized(key) {
  if (busy) return null;
  busy = true;
  try {
    const [kind, seed] = [key.slice(0, key.lastIndexOf('-')), +key.slice(key.lastIndexOf('-') + 1)];
    await harbour();
    const make = await factory(lib.recipe[kind]);
    const high = make(kind, seed, lib.mats, { record: true });
    await nextFrame();
    const opt = lib.optimizeMatched(high, lib.mats);
    high.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    opt.group.traverse(o => { if (o.isMesh) o.userData.cozyOptimized = true; });
    return opt;
  } catch (e) {
    console.warn('Cozy optimized building not made', key, e);
    return { failed: true };
  } finally { busy = false; }
}
