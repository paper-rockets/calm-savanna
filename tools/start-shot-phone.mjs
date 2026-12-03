// Picture of the game's own START view on Savanna painted (no camera moves; savanna-painted.js closeUpCamera sets it),
// plus FPS. Buttons stay visible, as the owner sees it.
//   node tools/start-shot.mjs <out.png> [width=1500] [height=700] [extra address switches] [turn radians: look further round]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out = 'tools/shots/start.png', w = '1500', h = '700', extra = '', turn = '0'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT||8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(30000);
if (+turn) await page.evaluate((t) => { const { controls, camera } = window.__inf; const d = controls.target.clone().sub(camera.position); d.applyAxisAngle({ x: 0, y: 1, z: 0, isVector3: true }, -t); controls.target.copy(camera.position).add(d); controls.update(); }, +turn);
await page.waitForTimeout(6000);
const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, fps, errors: errors.slice(0, 5) }));
await browser.close();
