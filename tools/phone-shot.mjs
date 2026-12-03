// A real-phone-like picture: touch screen (so the game picks its phone quality), 3x pixel density, then optional
// page code. Also reports how far the ground is at given screen rows (to tie an artefact to a distance).
//   node tools/phone-shot.mjs <out.png> <extra address text> "<page code or empty>" [rows=comma list of css px]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out, extra = '', code = '', rowsArg = ''] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2.8, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 240000, polling: 500 });
await page.waitForTimeout(8000);
const r = code ? await page.evaluate(code) : null;
await page.waitForTimeout(1500);
const rows = rowsArg ? rowsArg.split(',').map(Number) : [];
const dist = await page.evaluate((rows) => {
  const cam = window.camera, L = window.land, V = cam.position.constructor, W = innerWidth, H = innerHeight;
  const q = window.__savannaGrass.settings.quality;
  return { quality: q, hits: rows.map(py => { const d = new V((W * .62) / (W / 2) - 1, 1 - py / (H / 2), .5).unproject(cam).sub(cam.position).normalize();
    for (let t = 1; t < 3000; t += .25) { const x = cam.position.x + d.x * t, z = cam.position.z + d.z * t; if (cam.position.y + d.y * t < L.height(x, z)) return { py, metres: +t.toFixed(1) }; } return { py, miss: 1 }; }) };
}, rows);
await page.screenshot({ path: out });
console.log(JSON.stringify({ result: r, ...dist, errors }));
await browser.close();
