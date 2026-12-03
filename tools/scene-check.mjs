// One wildlife scene in a headless browser: waits for the scene, takes a picture, lists console errors, measures FPS,
// and reports where the animals are (distance from the camera) and whether they push the grass.
//   node tools/scene-check.mjs <out.png> <extra address text> [w=1500] [h=700] [turnDeg=0]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out, extra = '', w = 1500, h = 700, turn = 0] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
if (+turn) await page.evaluate((t) => { const c = window.__inf.controls, cam = window.camera; const a = t * Math.PI / 180, p = cam.position, q = c.target; const dx = q.x - p.x, dz = q.z - p.z; q.x = p.x + dx * Math.cos(a) - dz * Math.sin(a); q.z = p.z + dx * Math.sin(a) + dz * Math.cos(a); c.update(); }, +turn);
await page.waitForTimeout(9000);
const info = await page.evaluate(async () => {
  const fps = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
  const c = window.camera.position, L = window.land;
  const movers = (globalThis.__grassMovers || []).map(m => ({ d: +Math.hypot(m.x - c.x, m.z - c.z).toFixed(1), r: +m.r.toFixed(2), state: m.id?.state, kind: m.id?.kind }));
  const g = window.__savannaGrass, R = window.__inf.renderer;
  // grass layers: reach, shown, and whether its compiled shader takes the push points (animals bend it)
  const layers = [], seen = new Set();
  g.group.children.forEach(m => { const mat = m.material; if (seen.has(mat)) return; seen.add(mat);
    const u = R.properties.get(mat).uniforms; const pts = u?.uPush?.value?.filter(v => v.w > 0).length ?? null;
    layers.push({ reach: mat.userData.own?.uROut.value, visible: mat.visible, push: !!u?.uPush, activePushPoints: pts }); });
  return { fps: +fps.toFixed(1), movers, layers, blades: g.stats?.blades, tiles: g.stats?.tiles, tris: window.__inf.renderStats?.triangles, calls: window.__inf.renderStats?.calls };
});
await page.screenshot({ path: out });
console.log(JSON.stringify({ extra, ...info, errors: errors.slice(0, 8) }));
await browser.close();
