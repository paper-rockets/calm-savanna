// Distance-graded resolution A/B in ONE page: soft focus off / on with full detail / on with "Lower detail far away".
// Prints FPS, band edges (d1 half size, d2 quarter size) and draw calls; pictures tools/shots/<name>-<row>.png.
//   node tools/graded-shot.mjs <name> [width=1500] [height=700] [extra='&shot=giraffes&mode=slow'] [style=backdrop]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name = 'graded', w = '1500', h = '700', extra = '&shot=giraffes&mode=slow', style = 'backdrop'] = process.argv.slice(2);
const phone = +w < 768;
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' || /warn/i.test(m.type()) && /shader|program|GL_/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&dof=0${extra}`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
const fps = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
const rows = [];
for (const [tag, on, graded] of [['off', false, false], ['full', true, false], ['graded', true, true], ['full2', true, false], ['graded2', true, true]]) {
  await page.evaluate(([on, graded, style]) => { const a = window.__inf.atmosphere; a.dof = on; a.dofGraded = graded; a.dofStyle = style; a.dofAmount = 50; a.dofMax = 22; a.dofNear = 0; a.dofFocusMode = 'auto'; }, [on, graded, style]);
  await page.waitForTimeout(3000);
  const f = await fps();
  const info = await page.evaluate(() => { const p = window.__inf.post; return { focus: +p.uniforms.uLensFocus.value.toFixed(1), bands: p.bands && { d1: Math.round(p.bands.d1), d2: Math.round(p.bands.d2) } }; });
  if (!/2$/.test(tag)) {
    await page.screenshot({ path: `tools/shots/${name}-${tag}.png` });
    // CLIP=x,y,w,h: also a close-up of that part of the screen (e.g. the grass round the animals' feet)
    if (process.env.CLIP) { const [x, y, cw, ch] = process.env.CLIP.split(',').map(Number); await page.screenshot({ path: `tools/shots/${name}-${tag}-zoom.png`, clip: { x, y, width: cw, height: ch } }); }
  }
  rows.push({ tag, fps: f, ...info });
}
console.log(JSON.stringify({ rows, errors: errors.slice(0, 6) }));
await browser.close();
