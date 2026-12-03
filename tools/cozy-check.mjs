// Cozy wildlife check. node tools/cozy-check.mjs [force=1] : forces the 'curious' animal (globalThis.__forceCurious), waits, then takes shots every 4 s.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const force = process.argv[2] === 'force';
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
if (force) await page.addInitScript(() => { globalThis.__forceCurious = true; });
await page.goto('http://localhost:8122/infinite.html?terrain=island-savanna2&mode=slow');
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(62000);
for (let k = 0; k < 12; k++) {
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `tools/shots/curious3-${k}.png`, clip: { x: 0, y: 250, width: 1200, height: 350 } }); console.log(k, JSON.stringify(await page.evaluate(() => globalThis.__passDebug)));
}
console.log(JSON.stringify({ errors }));
await browser.close();

