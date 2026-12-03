// Counts ALL draw calls of one frame at the Savanna painted view and says which objects they come from.
// Hooks renderer.renderBufferDirect for one frame (every pass: shadows, scene, water, post), groups by object name path.
//   node tools/draw-calls.mjs [extra address text] [width=1500] [height=700]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '', w = +(process.argv[3] || 1500), h = +(process.argv[4] || 700);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__inf && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(8000);
const out = await page.evaluate(() => new Promise(done => {
  const r = window.__inf.renderer, orig = r.renderBufferDirect.bind(r), tally = new Map(); let n = 0;
  const path = o => { const a = []; let p = o; while (p && a.length < 3) { if (p.name) a.push(p.name); p = p.parent; } return a.join('<') || (o.type + ' (no name)'); };
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    n++; const key = path(object) + (r.getRenderTarget() ? ' [offscreen pass]' : ' [screen]'); tally.set(key, (tally.get(key) || 0) + 1);
    return orig(camera, scene, geometry, material, object, group);
  };
  requestAnimationFrame(() => requestAnimationFrame(() => { n = 0; tally.clear(); requestAnimationFrame(() => requestAnimationFrame(() => {
    r.renderBufferDirect = orig;
    done({ hookedCalls: n, infoCalls: r.info.render.calls, tris: r.info.render.triangles, list: [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, c]) => c + '  ' + k) });
  })); }));
}));
console.log('draw calls in the sampled frames (hook, may span 2 frames):', out.hookedCalls, '| renderer.info last frame calls:', out.infoCalls, 'triangles:', out.tris);
console.log(out.list.join('\n'));
await browser.close();
