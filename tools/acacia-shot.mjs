// Picture of acacia-look.html (one or more tree models on their own).
//   node tools/acacia-shot.mjs <glb list, e.g. painted/acacia_1,painted/acacia_v2> <out.png> [width=1200] [height=700]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [glb = 'painted/acacia_1', out = 'tools/shots/acacia.png', w = '1200', h = '700'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT||8122}/acacia-look.html?glb=${glb}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await page.waitForTimeout(800);
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, info: await page.textContent('#t'), errors }));
await browser.close();
