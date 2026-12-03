// Dusk picture of a wildlife scene (sets the sky preset inside the page). node tools/dusk-shot.mjs <out.png> <extra address text> [w=1544] [h=702]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out, extra = '', w = 1544, h = 702] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DSF || 1) });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.evaluate(() => { const s = window.__inf.editor.settings; s.skyHour = 19; s.skyPreset = 'dusk'; s.manualSun = false; });
await page.waitForTimeout(15000);
const c = process.env.CLIP ? process.env.CLIP.split(',').map(Number) : null;
await page.screenshot({ path: out, ...(c ? { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } } : {}) });
console.log(JSON.stringify({ errors }));
await browser.close();
