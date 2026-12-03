// Fair speed test of the tall grass on Savanna painted: ONE page, after loading, measures FPS several times in turn
// (all on / each grass ring hidden / grass hidden), repeated in rounds so a busy PC hits every case alike.
// Rings are hidden by their material (field-grass.js gives each ring one material).
//   node tools/grass-ab.mjs [extra address text] [rounds=2]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '', rounds = +(process.argv[3] || 2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(8000);
const cases = ['all', 'no near', 'no far', 'no xfar', 'no x2far', 'no grass'];
const res = Object.fromEntries(cases.map(c => [c, []]));
for (let r = 0; r < rounds; r++) for (const c of cases) {
  const fps = await page.evaluate(async (c) => {
    const g = window.__savannaGrass.group, mats = [...new Set(g.children.map(m => m.material))];
    mats.forEach((m, i) => { m.visible = !(c === 'no grass' || (c === 'no near' && i === 0) || (c === 'no far' && i === 1) || (c === 'no xfar' && i === 2) || (c === 'no x2far' && i === 3)); });
    await new Promise(r => setTimeout(r, 800));
    const v = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
    mats.forEach(m => { m.visible = true; });
    return +v.toFixed(1);
  }, c);
  res[c].push(fps);
}
const stats = await page.evaluate(() => ({ grass: window.__savannaGrass.stats, tris: window.__inf.renderStats && window.__inf.renderStats.triangles }));
console.log(JSON.stringify({ extra: extra || '(none)', ...stats, fps: res }));
await browser.close();
