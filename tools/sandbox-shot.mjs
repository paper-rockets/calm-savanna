// Picture of a test page in valley-clone (default the acacia sandbox), at PC or phone size.
//   node tools/sandbox-shot.mjs <page with query, e.g. "acacia-sandbox.html?lod=0"> <out.png> [width=1400] [height=800] [js to run first]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [pageUrl = 'acacia-sandbox.html', out = 'tools/shots/sandbox.png', w = '1400', h = '800', js = ''] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT||8122}/${pageUrl}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
if (js) await page.evaluate(js);
await page.waitForTimeout(2500);
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, stats: await page.textContent('#stats'), errors: errors.slice(0, 5) }));
await browser.close();
