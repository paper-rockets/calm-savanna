// Audit for distance-graded resolution: every drawn object's material kind, whether a distance cut (clipping plane)
// would work on it, whether it is frustum-culled, its size, and its triangles. Prints the heavy / uncuttable ones.
//   node tools/band-audit.mjs      SHOT_PORT (8130), SHOT_WAIT (25000)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
const rows = await page.evaluate(() => {
  const { scene, camera } = window.__inf, out = [];
  scene.updateMatrixWorld();
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const g = o.geometry; if (g && !g.boundingSphere) g.computeBoundingSphere?.();
    let r = g?.boundingSphere ? g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() : 0;
    if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); r = o.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); }
    const idx = g?.index ? g.index.count : (g?.attributes?.position?.count ?? 0);
    const tris = Math.round(idx / 3) * (o.isInstancedMesh ? o.count : 1) * (g?.isInstancedBufferGeometry ? (g.instanceCount === Infinity ? 1 : g.instanceCount) : 1);
    const m = mats[0];
    const cuttable = mats.every(mm => !(mm.isShaderMaterial || mm.isRawShaderMaterial) || mm.clipping);
    let name = o.name || o.parent?.name || ''; for (let p = o.parent; !name && p; p = p.parent) name = p.name;
    out.push({ name: (name || '?').slice(0, 28), type: o.type, mat: (m.type + (m.onBeforeCompile && m.onBeforeCompile.toString().length > 20 ? '+obc' : '')).slice(0, 26), cuttable, culled: o.frustumCulled, r: Math.round(r), tris, transparent: !!m.transparent });
  });
  return out;
});
const big = rows.filter(r => !r.culled || r.r > 400).sort((a, b) => b.tris - a.tris);
const uncut = rows.filter(r => !r.cuttable).sort((a, b) => b.tris - a.tris);
const sum = (l) => l.reduce((s, r) => s + r.tris, 0);
console.log(JSON.stringify({ objects: rows.length, tris: sum(rows), bigOrUnculled: { count: big.length, tris: sum(big), top: big.slice(0, 14) }, uncuttable: { count: uncut.length, tris: sum(uncut), top: uncut.slice(0, 14) } }, null, 1));
await browser.close();
