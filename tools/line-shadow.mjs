// Dashed-line hunt, step 3: owner's exact view (soft focus off, 85% res). Close-ups of the grass strip with
// (a) everything as it is, (b) grass not RECEIVING sun shadows, (c) grass not CASTING them, (d) sun shadows off.
// Pictures tools/shots/shadow-<tag>.png (2x enlarged strip).   SHOT_PORT (8130), SHOT_WAIT (25000)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 911 }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&shader=studio&seed=1&view=3&dof=0&res=medium&quality=balanced`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
await page.evaluate(() => {
  const { camera, controls, land } = window.__inf, r = Math.PI / 180, tilt = -0.9, turn = 244;
  const p = camera.position; p.x = 7.2; p.z = -9.4; p.y = land.height(p.x, p.z) + 3.26;
  const c = Math.cos(tilt * r);
  controls.target.set(p.x + Math.sin(turn * r) * c * 20, p.y + Math.sin(tilt * r) * 20, p.z + Math.cos(turn * r) * c * 20);
  controls.update();
});
await page.waitForTimeout(6000);
const info = await page.evaluate(() => { const g = window.__inf.scene.children.find(o => o.name === 'field-grass'); let cast = 0, recv = 0, n = 0; g.traverse(o => { if (o.isMesh) { n++; if (o.castShadow) cast++; if (o.receiveShadow) recv++; } }); return { meshes: n, cast, recv, shadows: window.__inf.renderer.shadowMap.enabled, sunCasts: window.__inf.scene.children.filter(o => o.isDirectionalLight).map(l => l.castShadow) }; });
const shot = (tag) => page.screenshot({ path: `tools/shots/shadow-${tag}.png`, clip: { x: 1100, y: 430, width: 800, height: 200 }, scale: 'css' });
const grass = (fn) => page.evaluate((src) => { const f = eval(src); window.__inf.scene.children.find(o => o.name === 'field-grass').traverse(o => { if (o.isMesh) f(o); }); window.__inf.renderer.shadowMap.needsUpdate = true; }, fn.toString());
await shot('a-base');
await grass(o => { o.userData._r = o.receiveShadow; o.receiveShadow = false; o.material.needsUpdate = true; }); await page.waitForTimeout(3000); await shot('b-grass-no-receive');
await grass(o => { o.receiveShadow = o.userData._r; o.material.needsUpdate = true; o.userData._c = o.castShadow; o.castShadow = false; }); await page.waitForTimeout(3000); await shot('c-grass-no-cast');
await grass(o => { o.castShadow = o.userData._c; });
await page.evaluate(() => { const e = window.__inf.editor; e.settings.shadows = false; e.apply(); window.__inf.renderer.shadowMap.needsUpdate = true; }); await page.waitForTimeout(3000); await shot('d-shadows-off');
console.log(JSON.stringify(info));
await browser.close();
