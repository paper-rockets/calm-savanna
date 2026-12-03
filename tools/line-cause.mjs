// Dashed-line hunt, step 2: the owner's exact view (soft focus OFF, 85% res, screen scale 1). In ONE page, hides each
// top-level part of the scene in turn and COUNTS thin horizontal dashes in the picture (a run of 6+ pixels that differ
// strongly from the rows just above and below, which agree with each other). The part whose hiding drops the count
// to ~0 draws the dashes. Also saves tools/shots/cause-base.png (the counted strip).
//   node tools/line-cause.mjs [extra address switches]      SHOT_PORT (8130), SHOT_WAIT (25000)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '&res=medium&quality=balanced';
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 911 }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&shader=studio&seed=1&view=3&dof=0${extra}`);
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
const clip = { x: 500, y: 380, width: 1400, height: 260 };
const count = async (save) => {
  const buf = await page.screenshot({ clip, ...(save ? { path: save } : {}) });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
    const diff = (i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
    let runs = 0;
    for (let y = 1; y < H - 1; y++) {
      let run = 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, up = i - W * 4, dn = i + W * 4;
        const hit = diff(i, up) > 70 && diff(i, dn) > 70 && diff(up, dn) < 45;
        if (hit) run++; else { if (run >= 6) runs++; run = 0; }
      }
      if (run >= 6) runs++;
    }
    return runs;
  }, buf.toString('base64'));
};
const names = await page.evaluate(() => window.__inf.scene.children.map((o, i) => ({ i, name: (o.name || o.type) + (o.children.length ? ` (${o.children.length})` : ''), visible: o.visible })));
const rows = [{ part: 'NOTHING hidden', dashes: await count('tools/shots/cause-base.png') }, { part: 'NOTHING hidden (again)', dashes: await count() }];
for (const n of names) {
  if (!n.visible) continue;
  await page.evaluate((i) => { window.__inf.scene.children[i].visible = false; }, n.i);
  await page.waitForTimeout(900);
  const dashes = await count();
  await page.evaluate((i) => { window.__inf.scene.children[i].visible = true; }, n.i);
  rows.push({ part: `${n.i} ${n.name}`, dashes });
}
// picture-step suspects
for (const [part, fn] of [['sun shadows off', () => { const e = window.__inf.editor; e.settings.shadows = false; e.apply(); window.__inf.renderer.shadowMap.needsUpdate = true; }], ['edge smoothing off', () => window.__inf.post.setEdgeSmoothing(false)]]) {
  await page.evaluate(fn); await page.waitForTimeout(1500);
  rows.push({ part, dashes: await count() });
}
rows.sort((a, b) => a.dashes - b.dashes);
console.log(JSON.stringify(rows, null, 1));
await browser.close();
