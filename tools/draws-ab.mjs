// Upper bound of what fewer draw calls could gain: ONE page, after loading, hides each draw-heavy group in turn
// (far trees, near trees, clouds, grass) and measures FPS + draw calls (renderer.info, last frame), in rounds.
//   node tools/draws-ab.mjs [extra address text] [rounds=2]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '', rounds = +(process.argv[3] || 2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__inf && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(8000);
const cases = ['all', 'no far trees', 'no near trees', 'no clouds', 'no grass', 'no trees+clouds+grass'];
const res = Object.fromEntries(cases.map(c => [c, []]));
for (let r = 0; r < rounds; r++) for (const c of cases) {
  const o = await page.evaluate(async (c) => {
    const inf = window.__inf, scene = inf.scene;
    const far = scene.getObjectByName('tree_tiles'), grass = scene.getObjectByName('field-grass'), clouds = scene.getObjectByName('Painted cloud meshes');
    const near = []; scene.traverse(o => { if (/^chunk_/.test(o.name || '')) near.push(o); });
    const set = (v, c) => {
      if (far) far.visible = v || !(c === 'no far trees' || c === 'no trees+clouds+grass');
      near.forEach(n => { n.visible = v || !(c === 'no near trees' || c === 'no trees+clouds+grass'); });
      if (clouds) clouds.visible = v || !(c === 'no clouds' || c === 'no trees+clouds+grass');
      if (grass) grass.visible = v || !(c === 'no grass' || c === 'no trees+clouds+grass');
    };
    set(false, c);
    await new Promise(r => setTimeout(r, 800));
    const fps = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
    const calls = inf.renderer.info.render.calls, tris = inf.renderer.info.render.triangles;
    set(true, c);
    return { fps: +fps.toFixed(1), calls, tris };
  }, c);
  res[c].push(o);
}
for (const c of cases) console.log(c.padEnd(24), res[c].map(o => `${o.fps} fps / ${o.calls} calls / ${(o.tris / 1e6).toFixed(2)}M tris`).join('   |   '));
await browser.close();
