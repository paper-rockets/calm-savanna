// Check: with soft focus on, the game loads with no errors and no debug box or debug checkbox.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const out = {};
for (const [name, w, h] of [['pc', 1500, 700], ['phone', 375, 812]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto('http://localhost:8130/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&dof=1');
  await page.waitForFunction(() => window.__inf && window.__inf.post, null, { timeout: 120000 });
  await page.waitForTimeout(12000);
  out[name] = await page.evaluate(() => ({ pre: [...document.querySelectorAll('body > pre')].filter(p => !p.hidden && p.textContent.includes('tilt')).length, checkbox: !!document.getElementById('sfDebug'), panel: !!document.getElementById('sfPanel'), bands: !!window.__inf.post.bands }));
  out[name].errors = errors;
  await page.screenshot({ path: `tools/shots/no-debug-${name}.png` });
  await page.close();
}
console.log(JSON.stringify(out));
await browser.close();
