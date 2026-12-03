// Grass speed ideas, measured fairly: ONE page, after loading, each idea switched on in turn (the grass shader is
// patched in the page, nothing in the game files changes), repeated in rounds so a busy PC hits every case alike.
//   node tools/grass-ideas.mjs [extra address text] [rounds=3] [cases=comma list]
// Cases: base, noshadow (blades take no shadow), unlit (no lighting at all: upper limit of any lighting cut),
//   thin20 (near ring: half the blades past 20-30 m), seg3 (near ring blades 3 segments not 5), nonear (near ring hidden),
//   nograss.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '', rounds = +(process.argv[3] || 3);
const cases = (process.argv[4] || 'base,noshadow,unlit,thin20,seg3,nonear,nograss').split(',');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1500), height: +(process.env.H || 700) } });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 150000, polling: 500 });
await page.waitForTimeout(8000);
await page.evaluate(() => {
  const g = window.__savannaGrass.group, mats = [...new Set(g.children.map(m => m.material))];
  const near = mats[0], nearTiles = g.children.filter(m => m.material === near), geo0 = nearTiles[0].geometry;
  // a 3-segment blade made like field-grass.js bladeGeometry, sharing the near ring's blade list
  const seg = 3, pos = [], uv = [], idx = [];
  for (let i = 0; i < seg; i++) { const t = i / seg; pos.push(-1, t, 0, 1, t, 0); uv.push(0, t, 1, t); }
  pos.push(0, 1, 0); uv.push(0.5, 1);
  for (let i = 0; i < seg - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  idx.push((seg - 1) * 2, (seg - 1) * 2 + 1, seg * 2);
  const A = geo0.attributes.position.constructor, geo3 = new geo0.constructor();
  geo3.setAttribute('position', new A(new Float32Array(pos), 3));
  geo3.setAttribute('normal', new A(new Float32Array(pos.length).map((_, i) => i % 3 === 2 ? 1 : 0), 3));
  geo3.setAttribute('uv', new A(new Float32Array(uv), 2));
  geo3.setIndex(idx); geo3.setAttribute('aCell', geo0.attributes.aCell); geo3.instanceCount = geo0.instanceCount;
  geo3.boundingSphere = geo0.boundingSphere; geo3.boundingBox = geo0.boundingBox;
  // wrap every ring's shader once; the case in force when a program is first built is part of its cache key
  for (const m of mats) {
    const orig = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      orig(sh, r); const c = window.__gx || 'base';
      if (c === 'unlit') sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * 0.8;\n#include <opaque_fragment>');
      if (c === 'thin20') sh.vertexShader = sh.vertexShader.replace('float d = length(xz - cameraPosition.xz);', 'float d = length(xz - cameraPosition.xz);\n  if (uRIn == 0.0) keep *= step(fract(hs.x * 31.7 + hs.w * 11.3), mix(1.0, 0.5, smoothstep(20.0, 30.0, d)));');
    };
    m.customProgramCacheKey = () => key() + '-gx-' + (window.__gx || 'base');
  }
  const I = window.__inf, pr0 = I.renderer.getPixelRatio();
  window.__gxSet = (c) => {
    // whole-picture cases: nomsaa = no 4x smoothing; low = picture drawn at 2/3 size (owner's "low res" option);
    // half = half size; *-ng = the same with no grass
    const base = c.replace(/-ng$/, '');
    I.post.setSamples(base === 'nomsaa' ? 0 : 4);
    const pr = base === 'low' ? pr0 * 2 / 3 : base === 'half' ? pr0 / 2 : pr0;
    if (I.renderer.getPixelRatio() !== pr) { I.renderer.setPixelRatio(pr); dispatchEvent(new Event('resize')); }
    if (c.endsWith('-ng')) c = 'nograss';
    window.__gx = (c === 'unlit' || c === 'thin20') ? c : 'base';
    for (const m of mats) { m.needsUpdate = true; m.visible = !(c === 'nograss' || (c === 'nonear' && m === near)); }
    for (const t of g.children) t.receiveShadow = c !== 'noshadow';
    for (const t of nearTiles) t.geometry = c === 'seg3' ? geo3 : geo0;
  };
});
const res = Object.fromEntries(cases.map(c => [c, []]));
for (let r = 0; r < rounds; r++) for (const c of cases) {
  const fps = await page.evaluate(async (c) => {
    window.__gxSet(c);
    await new Promise(r => setTimeout(r, 2500));   // first time: shader build
    const v = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
    return +v.toFixed(1);
  }, c);
  res[c].push(fps);
}
await page.evaluate(() => window.__gxSet('base'));
const avg = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]));
console.log(JSON.stringify({ extra: extra || '(none)', size: `${process.env.W || 1500}x${process.env.H || 700}`, blades: (await page.evaluate(() => window.__savannaGrass.stats)), avg, fps: res, errors }));
await browser.close();
