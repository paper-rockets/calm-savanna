// Load a view, hide all tall grass, then picture it before and after running a bit of page code (for finding what draws something).
//   node tools/eval-shot.mjs <outPrefix> <extra address text> "<page code>" [w=1600] [h=760]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [prefix, extra = '', code = '', w = 1600, h = 760] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(6000);
await page.evaluate(() => { window.__savannaGrass.group.children.forEach(m => { m.material.visible = false; }); });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${prefix}-before.png` });
const r = await page.evaluate(code);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${prefix}-after.png` });
console.log(JSON.stringify(r ?? null));
await browser.close();
