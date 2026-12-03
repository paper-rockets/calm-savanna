// Soft focus (depth of field) A/B in ONE page: picture + FPS with it off, then on (amount 50, then 100).
//   node tools/dof-shot.mjs <name> [width=1500] [height=700] [extra address switches]
// Pictures: tools/shots/<name>-off.png, -on50.png, -on100.png. SHOT_PORT (default 8130), SHOT_WAIT (default 30000).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name = 'dof', w = '1500', h = '700', extra = '&shot=giraffes&mode=slow'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const phone = +w < 768;
const page = await browser.newPage({ viewport: { width: +w, height: +h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&dof=0${extra}`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 30000));
const fps = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
const rows = [];
for (const [tag, on, amount, style, near = 0] of [['off', false, 50, 'lens'], ['lens50', true, 50, 'lens'], ['near10', true, 50, 'lens', 10], ['back50', true, 50, 'backdrop'], ['back100', true, 100, 'backdrop'], ['off2', false, 50, 'lens']]) {
  await page.evaluate(([on, amount, style, near]) => { const a = window.__inf.atmosphere; a.dof = on; a.dofAmount = amount; a.dofStyle = style; a.dofNear = near; a.dofFocusMode = 'auto'; }, [on, amount, style, near]);
  await page.waitForTimeout(2500);
  const f = await fps();
  const focus = await page.evaluate(() => +window.__inf.post.uniforms.uLensFocus.value.toFixed(1));
  if (tag !== 'off2') await page.screenshot({ path: `tools/shots/${name}-${tag}.png` });
  rows.push({ tag, fps: f, focus });
}
console.log(JSON.stringify({ rows, errors: errors.slice(0, 5) }));
await browser.close();
