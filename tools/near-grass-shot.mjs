// Near grass close-up (owner 2026-11-21 "make grass nicer": blades folding over in hard hooks near the camera).
// Usage: node tools/near-grass-shot.mjs <tag> [w] [h]  -> tools/shots/ng-<tag>.png (whole view) and ng-<tag>-zoom.png (lower half, 2x)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [tag = 'a', w = '1500', h = '700'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&seed=1&dof=0`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 30000));
const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
await page.screenshot({ path: `tools/shots/ng-${tag}.png` });
await page.screenshot({ path: `tools/shots/ng-${tag}-zoom.png`, clip: { x: Math.round(+w * 0.25), y: Math.round(+h * 0.55), width: Math.round(+w * 0.5), height: Math.round(+h * 0.45) }, scale: 'css' });
console.log(JSON.stringify({ tag, fps, errors: errors.slice(0, 5) }));
await browser.close();
