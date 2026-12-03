// Dashed-line hunt at the owner's exact view (from the soft focus debug box): sets tilt / turn / camera height, then
// takes the same picture with soft focus + bands, soft focus without bands, and soft focus off.
//   node tools/line-angle-shot.mjs <name> [tilt=-0.9] [turn=119.8] [height=2.43] [focus=96.3]
// Pictures tools/shots/<name>-<row>.png and -zoom.png (middle strip, 2x). SHOT_PORT (8130), SHOT_WAIT (25000).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name = 'line', tilt = '-0.9', turn = '119.8', height = '2.43', focus = '96.3'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.VW || 1290), height: +(process.env.VH || 650) }, deviceScaleFactor: +(process.env.DSF || 1.25) });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&shader=studio&seed=1&view=3&dof=0${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
await page.evaluate(([tilt, turn, height, process_xz]) => {
  const { camera, controls, land } = window.__inf, r = Math.PI / 180;
  const p = camera.position; if (process_xz) { p.x = process_xz[0]; p.z = process_xz[1]; } p.y = land.height(p.x, p.z) + height;
  const c = Math.cos(tilt * r);
  controls.target.set(p.x + Math.sin(turn * r) * c * 20, p.y + Math.sin(tilt * r) * 20, p.z + Math.cos(turn * r) * c * 20);
  controls.update();
}, [+tilt, +turn, +height, process.env.XZ ? process.env.XZ.split(',').map(Number) : null]);
await page.waitForTimeout(6000);
const rows = [];
for (const [tag, on, graded] of [['bands', true, true], ['nobands', true, false], ['off', false, false]]) {
  await page.evaluate(([on, graded, focus]) => { const a = window.__inf.atmosphere; a.dof = on; a.dofGraded = graded; a.dofFocusMode = 'manual'; a.dofDistance = focus; }, [on, graded, +focus]);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `tools/shots/${name}-${tag}.png` });
  await page.screenshot({ path: `tools/shots/${name}-${tag}-zoom.png`, clip: { x: 100, y: 250, width: 900, height: 220 } });
  rows.push({ tag, box: await page.evaluate(() => [...document.querySelectorAll('pre')].map(p => p.hidden ? '' : p.textContent).join('').replace(/\n/g, ' | ')) });
}
console.log(JSON.stringify({ rows, errors: errors.slice(0, 5) }));
await browser.close();
