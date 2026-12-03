// Which things draw the triangles at the Savanna painted start view? Waits for the loading screen to close, then
// walks the scene and adds up triangles of every visible mesh (instanced meshes: per copy x copies), grouped by
// name / parent name / geometry size. Rough (frustum culling not counted), but shows the big ones.
//   node tools/tri-count.mjs [extra address text]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '';
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__inf && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(4000);
const out = await page.evaluate(() => {
  const inf = window.__inf, scene = inf.scene || inf.camera.parent, cam = inf.camera;
  const groups = new Map(); let total = 0;
  const path = o => { const n = []; let p = o; while (p && n.length < 3) { if (p.name) n.push(p.name); p = p.parent; } return n.join('<') || '(no name)'; };
  scene.traverseVisible(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, per = Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count) / 3;
    const copies = o.isInstancedMesh ? o.count : (g.isInstancedBufferGeometry ? (g.instanceCount === Infinity ? 1 : g.instanceCount) : 1);
    const tris = per * copies; total += tris;
    const key = `${path(o)} [${o.type}, ${Math.round(per)}/copy]`;
    const e = groups.get(key) || { tris: 0, meshes: 0, copies: 0 }; e.tris += tris; e.meshes++; e.copies += copies; groups.set(key, e);
  });
  return { total: Math.round(total), cam: cam.position.toArray().map(Math.round), list: [...groups.entries()].sort((a, b) => b[1].tris - a[1].tris).slice(0, 30).map(([k, e]) => `${Math.round(e.tris)} tris  ${e.meshes} meshes  ${e.copies} copies  ${k}`) };
});
console.log('total', out.total, 'camera', out.cam);
console.log(out.list.join('\n'));
await browser.close();
