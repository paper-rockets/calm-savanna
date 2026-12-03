// Dashed-line hunt, step 4: owner's exact view (soft focus off, 85% res). Which grass layer draws the specks?
// Close-ups with (a) all, (b) painted tuft cards hidden, (c) blades hidden, (d) tuft cards drawn without their
// see-through cut-off threshold raised (alpha < 0.5 thrown away). Pictures tools/shots/rings-<tag>.png.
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
const info = await page.evaluate(async () => {
  const g = window.__inf.scene.children.find(o => o.name === 'field-grass'), mats = new Set();
  g.traverse(o => { if (o.isMesh) mats.add(o.material); });
  const src = await (await fetch('js/infinite/field-grass.js', { cache: 'no-store' })).text();
  return { materials: [...mats].map(m => ({ tuft: !!m.userData.tuft, visible: m.visible })), fixServed: src.includes('wid = min(wid, hgt)') };
});
const shot = (tag) => page.screenshot({ path: `tools/shots/rings-${tag}.png`, clip: { x: 1100, y: 430, width: 800, height: 200 } });
const mats = (which, on) => page.evaluate(([which, on]) => { const g = window.__inf.scene.children.find(o => o.name === 'field-grass'), s = new Set(); g.traverse(o => { if (o.isMesh) s.add(o.material); }); for (const m of s) if (!!m.userData.tuft === which) m.visible = on; }, [which, on]);
await shot('a-all');
await mats(true, false); await page.waitForTimeout(1500); await shot('b-no-tufts'); await mats(true, true);
await mats(false, false); await page.waitForTimeout(1500); await shot('c-no-blades'); await mats(false, true);
console.log(JSON.stringify(info));
await browser.close();
