// Pictures of one view with each grass band hidden in turn (finds which band makes an artefact), plus ground only.
//   node tools/grass-bands-shot.mjs <outPrefix> <extra address text> [w=1600] [h=760]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [prefix, extra = '', w = 1600, h = 760] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(8000);
const n = await page.evaluate(() => [...new Set(window.__savannaGrass.group.children.map(m => m.material))].length);
for (const c of ['all', ...Array.from({ length: n }, (_, i) => 'only' + i), 'none']) {
  await page.evaluate((c) => {
    window.__animPause = true;
    const mats = [...new Set(window.__savannaGrass.group.children.map(m => m.material))];
    mats.forEach((m, i) => { m.visible = c === 'all' || c === 'only' + i; });
  }, c);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${prefix}-${c}.png` });
}
console.log('bands', n);
await browser.close();
