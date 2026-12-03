// Cozy staged animals check, phone-like (touch, 2.8x): (1) closest pair distance vs body size over time (no walking
// through each other), (2) curious animal forced: where it stops on screen (feet/head inside the picture), picture taken
// then, (3) moving the camera away mid-walk removes the group (no frozen leftovers).
//   node tools/pass-check.mjs <outPrefix> [w=384] [h=832]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [prefix, w = 384, h = 832] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2.8, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.addInitScript(() => { globalThis.__forceCurious = true; });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&mode=slow`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaAnimals && p && p.hidden; }, null, { timeout: 240000, polling: 500 });
// watch for up to 150 s: closest pair ratio, and the curious animal's screen position when it stands near
const watch = await page.evaluate(async () => {
  const A = window.__savannaAnimals, cam = window.camera, V = cam.position.constructor;
  let minRatio = 99, near = null, samples = 0, kinds = new Set(), edge = null;
  const t0 = performance.now();
  while (performance.now() - t0 < 150000) {
    await new Promise(r => setTimeout(r, 250));
    const list = (A.encounter?.animals || []).filter(a => a.body.visible);
    list.forEach(a => kinds.add(a.kind));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], d = Math.hypot(a.body.position.x - b.body.position.x, a.body.position.z - b.body.position.z);
      minRatio = Math.min(minRatio, d / ((a.m.length + b.m.length) * .5)); samples++;
    }
    const cur = list.find(a => a.pass?.curious && a.pass.near > .97);
    if (cur && !near) {
      const p = cur.body.position, feet = new V(p.x, p.y, p.z).project(cam), head = new V(p.x, p.y + (cur.m.height || 3), p.z).project(cam);
      near = { kind: cur.kind, metres: +Math.hypot(p.x - cam.position.x, p.z - cam.position.z).toFixed(1), feetY: +feet.y.toFixed(2), headY: +head.y.toFixed(2), x: +feet.x.toFixed(2) };
      return { minRatio: +minRatio.toFixed(2), pairsChecked: samples, kinds: [...kinds], near };
    }
  }
  return { minRatio: +minRatio.toFixed(2), pairsChecked: samples, kinds: [...kinds], near };
});
await page.screenshot({ path: `${prefix}-curious.png` });
// cut a walking group short by moving the camera 80 m, then count visible animals left in the scene
const left = await page.evaluate(async () => {
  const A = window.__savannaAnimals, before = A.group.children.filter(o => o.visible).length;
  const c = window.__inf.controls, cam = window.camera; cam.position.x += 80; c.target.x += 80; c.update();
  await new Promise(r => setTimeout(r, 2500));
  const after = A.group.children.filter(o => o.visible).length, enc = A.encounter?.animals?.length ?? 0;
  return { visibleBefore: before, visibleAfterMove: after, newGroupAnimals: enc };
});
console.log(JSON.stringify({ watch, left, errors: errors.slice(0, 6) }));
await browser.close();
