// Camera check on Savanna painted: after loading, does the camera stay where it is (no sinking to the ground)?
// Then hold E (up), Q (down, twice) and W (forward) for 1 s each and print how far it moved. Height = above the ground.
//   node tools/camera-check.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__inf && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(5000);
const at = () => page.evaluate(() => { const { camera, land, controls } = window.__inf, p = camera.position; return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), height: +(p.y - land.height(p.x, p.z)).toFixed(2), targetHeight: +(controls.target.y - land.height(controls.target.x, controls.target.z)).toFixed(2) }; });
const a = await at(); await page.waitForTimeout(10000); const b = await at();
console.log('start', JSON.stringify(a)); console.log('after 10 s untouched', JSON.stringify(b));
await page.mouse.click(750, 600);
for (const k of ['e', 'q', 'q', 'w']) {
  const s = await at(); await page.keyboard.down(k); await page.waitForTimeout(1000); await page.keyboard.up(k); await page.waitForTimeout(400); const e = await at();
  console.log(`hold ${k} 1 s:`, JSON.stringify(e), 'moved', +Math.hypot(e.x - s.x, e.z - s.z).toFixed(2), 'm across,', +(e.height - s.height).toFixed(2), 'm up');
}
console.log('errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
