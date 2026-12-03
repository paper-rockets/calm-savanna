// Game picture of the nearest umbrella acacia on Savanna painted, plus FPS.
//   node tools/tree-shot.mjs <out.png> [extra address switches, e.g. '&acacia=0'] [width=1500] [height=700] [pose json file]
// Finds the acacia nearest the start (kind 11 trees in the game), stands 30 m from it at eye height 1.7 m and looks at
// it. The pose is saved next to the picture (out.pose.json); pass it back as the 5th argument to shoot the same spot
// again (e.g. before/after). FPS = frames counted over 6 s after everything settles.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out = 'tools/shots/tree.png', extra = '', w = '1500', h = '700', poseFile = ''] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const styleArg = /[?&]style=(\d)/.exec(extra);
if (styleArg) await page.addInitScript(v => { try { localStorage.setItem('treeStyle', v); } catch {} }, styleArg[1]);
const errors = [], logs = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (/^trees /.test(m.text())) logs.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT||8122}/infinite.html?terrain=island-savanna2&seed=1${extra}`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(25000);
const given = poseFile ? JSON.parse(fs.readFileSync(poseFile, 'utf8')) : null;
const pose = await page.evaluate(async (given) => {
  const { controls, camera, land, scene } = window.__inf;
  for (const el of document.querySelectorAll('body > *:not(canvas)')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden';
  let tree = given?.tree;
  if (!tree) {
    let best = null, bd = 1e18;
    const m = new window.__inf.camera.matrix.constructor(), p = camera.position.clone();
    scene.traverse(o => {
      if (!o.isInstancedMesh) return;
      const gg = o.geometry; if (!gg.boundingBox) gg.computeBoundingBox();
      const bb = gg.boundingBox; const hgt = bb.max.y - bb.min.y, wantBaobab = /shotkind=baobab/.test(location.search);
      if (wantBaobab ? !(hgt > 9.6 && hgt < 13 && bb.max.x - bb.min.x > 8) : !(bb.max.x - bb.min.x > 13 && hgt > 7 && hgt < 9.6)) return;   // baobabs 10-12 m tall, acacias 8.4 m   // the painted acacia: ~16 m wide, ~9 m tall
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
        const d = p.x * p.x + p.z * p.z;
        if (d < bd) { bd = d; best = [p.x, p.y, p.z]; }
      }
    });
    if (!best) return { error: 'no painted acacia found' };
    tree = best;
  }
  const D = +(new URLSearchParams(location.search).get('shotdist') || 34), [tx, ty, tz] = tree, a = Math.atan2(-tz, -tx) + 0.5 + +(new URLSearchParams(location.search).get('shotturn') || 0), cx = tx + Math.cos(a) * D, cz = tz + Math.sin(a) * D;
  const g = land.height(cx, cz);
  camera.fov = 50; camera.updateProjectionMatrix(); controls.minDistance = 1;
  const up = +(new URLSearchParams(location.search).get('shoth') || 9); camera.position.set(cx, g + up, cz); controls.target.set(tx, ty + 5, tz); controls.update();
  return { tree, camera: [cx, g + up, cz] };
}, given);
await page.waitForTimeout(8000);
const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
await page.screenshot({ path: out });
fs.writeFileSync(out.replace(/\.png$/, '.pose.json'), JSON.stringify(pose));
console.log(JSON.stringify({ out, fps, pose, trees: (logs[0] || "").split(" | ").filter(t => /^1[123]:/.test(t)).join(" | "), errors: errors.slice(0, 5) }));
await browser.close();
