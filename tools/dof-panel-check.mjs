// Soft focus editor check: opens Settings > Tools > Soft focus, switches it on, focus view, manual focus, then taps an
// animal and the ground and reads the focus distance. Pictures tools/shots/<name>-*.png.
//   node tools/dof-panel-check.mjs <name> [width=1500] [height=700]      SHOT_PORT (8130), SHOT_WAIT (30000)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name = 'sfp', w = '1500', h = '700'] = process.argv.slice(2);
const phone = +w < 768;
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
const errors = [], log = {};
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&dof=0&shot=giraffes&mode=slow`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 30000));
// open it the way the owner does: Settings cog > Soft focus (main Scene page, under the time of day)
await page.click('#settings-button');
await page.waitForTimeout(400);
await page.screenshot({ path: `tools/shots/${name}-menu.png` });
await page.getByRole('button', { name: 'Soft focus (depth of field)' }).click();
await page.waitForTimeout(400);
log.panelOpen = await page.evaluate(() => !document.getElementById('sfPanel').hidden);
await page.click('#sfOn');
await page.waitForTimeout(2500);
await page.screenshot({ path: `tools/shots/${name}-panel.png` });
await page.click('#sfView');
await page.waitForTimeout(1500);
await page.screenshot({ path: `tools/shots/${name}-view.png` });
await page.click('#sfView');
// manual: 6 m
await page.click('#sfManual');
await page.evaluate(() => { const s = document.getElementById('sfDist'); s.value = Math.round(Math.log(6) / Math.log(500) * 1000); s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
await page.waitForTimeout(2500);
log.manual6 = await page.evaluate(() => +window.__inf.post.uniforms.uLensFocus.value.toFixed(1));
await page.screenshot({ path: `tools/shots/${name}-manual6.png` });
await page.click('#sfAuto');
await page.evaluate(() => document.querySelector('#sfPanel [data-a="close"]').click());
// tap the farthest animal on screen
const target = await page.evaluate(() => {
  const { camera } = window.__inf, g = globalThis.__savannaAnimals.group, out = [];
  for (const o of g.children) { if (!o.visible || o.isMesh) continue; const p = o.getWorldPosition(o.position.clone()); p.y += 1.5; const d = camera.position.distanceTo(p); const s = p.clone().project(camera); if (Math.abs(s.x) < .9 && Math.abs(s.y) < .9 && s.z < 1) out.push({ d, x: (s.x + 1) / 2 * innerWidth, y: (1 - s.y) / 2 * innerHeight }); }
  out.sort((a, b) => b.d - a.d); return out[0] || null;
});
log.tapTarget = target && { d: +target.d.toFixed(1) };
if (target) {
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(3000);
  log.afterAnimalTap = await page.evaluate(() => +window.__inf.post.uniforms.uLensFocus.value.toFixed(1));
  await page.screenshot({ path: `tools/shots/${name}-tap-animal.png` });
}
await page.mouse.click(+w * .5, +h * .92);   // near ground
await page.waitForTimeout(3000);
log.afterGroundTap = await page.evaluate(() => +window.__inf.post.uniforms.uLensFocus.value.toFixed(1));
await page.screenshot({ path: `tools/shots/${name}-tap-ground.png` });
log.saved = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('vg.v3.atmosphere') || '{}'); return { dof: a.dof, mode: a.dofFocusMode, dist: a.dofDistance }; });
console.log(JSON.stringify({ log, errors: errors.slice(0, 5) }));
await browser.close();
