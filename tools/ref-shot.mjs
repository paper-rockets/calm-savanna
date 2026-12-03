// Reference shot for Savanna 2: always the same camera, a screenshot, and a measured score against the target picture.
//   node tools/ref-shot.mjs [port=8122] [out=tools/shots/shot.png] [ref=reference/savanna-painted/ref-6.png]
// Camera: standing at the start (0, 0), eye 1.7 m above the grass, looking toward the highest far land (the far
// mountain), level gaze tipped 2 degrees up, 50 degree lens, 1500 x 700 (ref-6's shape).
// Score: both pictures shrunk to 120 x 40, compared row band by row band (sky, horizon, far land, near grass) and as a
// whole; lower = closer. Also the horizon line height (where the sky ends) in both. Printed as JSON.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
import fs from 'node:fs';
import path from 'node:path';

const [port = '8122', out = 'tools/shots/shot.png', ref = 'reference/savanna-painted/ref-6.png', extra = ''] = process.argv.slice(2);   // extra: more address switches, e.g. '&grass=1'
fs.mkdirSync(path.dirname(out), { recursive: true });
const W = 1500, H = 700;   // ref-6 shape (2048 x 955)
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${port}/infinite.html?terrain=island-savanna2&seed=1${extra}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(25000);   // let the land, trees, grass and clouds build
await page.evaluate(() => {
  const { controls, camera, land } = window.__inf;
  // hide the page's buttons, panels, minimap and labels so only the world is in the picture
  for (const el of document.querySelectorAll('body > *:not(canvas)')) {
    if (!el.querySelector('canvas') || el.id === 'world-map') el.style.visibility = 'hidden';
  }
  for (const el of document.querySelectorAll('#world-map, #minimap, #location-label, #flight-hud, #map-canvas, #map-frame, #cloud-debug-canvas')) {
    el.style.display = 'none';
    el.style.visibility = 'hidden';
  }
  const hideStyle = document.createElement('style');
  hideStyle.textContent = `
    #world-map, #minimap, #location-label, #flight-hud, #map-canvas, #map-frame, #cloud-debug-canvas {
      display: none !important;
      visibility: hidden !important;
    }
  `;
  document.head.appendChild(hideStyle);
  let best = 0, bestH = -1e9;
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2;
    let h = 0; for (const d of [1500, 2000, 2500]) h += land.height(Math.cos(a) * d, Math.sin(a) * d);
    if (h > bestH) { bestH = h; best = a; }
  }
  const gx = 0, gz = 0, g = land.height(gx, gz);
  const dx = Math.cos(best), dz = Math.sin(best), far = 60;
  camera.fov = 50; camera.updateProjectionMatrix();
  controls.minDistance = 1;
  controls.target.set(gx + dx * far, g + 1.7 + Math.tan(2 * Math.PI / 180) * far, gz + dz * far);
  camera.position.set(gx, g + 1.7, gz);
  controls.update();
  window.__refShotDir = best;
});
await page.waitForTimeout(8000);   // grass rings and trees settle round the new camera spot
await page.screenshot({ path: out });
const shotB64 = fs.readFileSync(out).toString('base64');
const refB64 = fs.readFileSync(ref).toString('base64');
const refType = ref.endsWith('.webp') ? 'image/webp' : ref.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
const score = await page.evaluate(async ({ shotB64, refB64, refType }) => {
  const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const [a, b] = await Promise.all([load('data:image/png;base64,' + shotB64), load(`data:${refType};base64,` + refB64)]);
  const w = 120, h = 40, px = (img) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
  const A = px(a), B = px(b);
  const rowMean = (D, y) => { let r = 0, g = 0, bl = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; r += D[i]; g += D[i + 1]; bl += D[i + 2]; } return [r / w, g / w, bl / w]; };
  const bands = { sky: [0, 18], horizon: [18, 24], farLand: [24, 28], grass: [28, 40] };
  const res = { bands: {} };
  let tot = 0, n = 0;
  for (let i = 0; i < A.length; i += 4) { tot += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); n += 3; }
  res.wholePictureDiff = +(tot / n).toFixed(1);
  for (const [k, [y0, y1]] of Object.entries(bands)) {
    let d = 0; const ma = [0, 0, 0], mb = [0, 0, 0];
    for (let y = y0; y < y1; y++) { const ra = rowMean(A, y), rb = rowMean(B, y); for (let c = 0; c < 3; c++) { ma[c] += ra[c] / (y1 - y0); mb[c] += rb[c] / (y1 - y0); } }
    for (let c = 0; c < 3; c++) d += Math.abs(ma[c] - mb[c]) / 3;
    res.bands[k] = { diff: +d.toFixed(1), shot: ma.map(Math.round), ref: mb.map(Math.round) };
  }
  // horizon: first row from the top whose colour is no longer sky-blue (blue clearly above red)
  const horizon = (D) => { for (let y = 0; y < h; y++) { const [r, g, bl] = rowMean(D, y); if (bl < r + 25) return +(y / h).toFixed(2); } return 1; };
  res.horizonShot = horizon(A); res.horizonRef = horizon(B);
  return res;
}, { shotB64, refB64, refType });
console.log(JSON.stringify({ shot: out, errors: errors.slice(0, 5), ...score }, null, 1));
await browser.close();
