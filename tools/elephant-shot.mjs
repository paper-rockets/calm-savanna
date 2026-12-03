// Close picture of the start view's elephant on Savanna painted (walks the camera up to it).
//   node tools/elephant-shot.mjs <out.png> [width=900] [height=700]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out = 'tools/shots/elephant.png', w = '900', h = '700'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT||8122}/infinite.html?terrain=island-savanna2`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(32000);
const info = await page.evaluate(() => {
  const { controls, camera, land } = window.__inf, hero = land.use.fixedTrees()[0], hk = Math.hypot(hero.x, hero.z);
  const ex = hero.x * 0.86 - hero.z / hk * 13, ez = hero.z * 0.86 + hero.x / hk * 13, g = land.height(ex, ez);
  const k = 1 - 16 / Math.hypot(ex, ez);
  camera.position.set(ex * k, g + 2.6, ez * k); controls.target.set(ex, g + 2.2, ez); controls.update();
  for (const el of document.querySelectorAll('body > *:not(canvas)')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden';
  return { ex, ez };
});
await page.waitForTimeout(6000);
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, info, errors: errors.slice(0, 5) }));
await browser.close();
