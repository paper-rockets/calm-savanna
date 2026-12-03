// Picture menu (Regular res / Low res) speed check: ONE page, switches the real menu choice back and forth in rounds.
//   node tools/res-ab.mjs [extra address text] [rounds=3]      (W / H set the window size, default 1500x700)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '', rounds = +(process.argv[3] || 3);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1500), height: +(process.env.H || 700) } });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(8000);
const res = { regular: [], low: [] }, info = {};
for (let r = 0; r < rounds; r++) for (const c of ['regular', 'low']) {
  const out = await page.evaluate(async (c) => {
    const s = document.getElementById('resSel'); s.value = c; s.onchange();
    await new Promise(r => setTimeout(r, 2000));
    const v = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
    const cv = window.__inf.renderer.domElement;
    return { fps: +v.toFixed(1), buffer: cv.width + 'x' + cv.height, ratio: +window.__inf.renderer.getPixelRatio().toFixed(3) };
  }, c);
  res[c].push(out.fps); info[c] = out.buffer + ' ratio ' + out.ratio;
}
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vg.v3.atmosphere') || '{}').res);
const avg = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]));
console.log(JSON.stringify({ size: `${process.env.W || 1500}x${process.env.H || 700}`, avg, fps: res, info, savedChoice: saved, errors }));
await browser.close();
