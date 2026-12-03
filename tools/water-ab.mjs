// Water cost in ONE page, rounds of: all on / lake mirror reflection off (sky-only) / lake hidden / Toon Water ocean off.
//   node tools/water-ab.mjs [extra address text] [rounds=2] [w=1500] [h=700]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [extra = '', rounds = 2, w = 1500, h = 700] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(8000);
const state = await page.evaluate(() => { const t = window.__inf.toonWater, s = window.__inf.superWater; return { toonEnabled: t.enabled, toonActive: t.active, toonShown: t.root.visible, lakeActive: s.active?.lake, skyOnly: s.uniforms.uSkyReflection.value, style: s.uniforms.uStyle.value }; });
const cases = ['all on', 'lake mirror off', 'lake hidden', 'toon ocean off'];
const res = Object.fromEntries(cases.map(c => [c, []]));
const calls = {};
for (let r = 0; r < +rounds; r++) for (const c of cases) {
  const out = await page.evaluate(async (c) => {
    const I = window.__inf, U = I.superWater.uniforms, lakes = [];
    I.scene.traverse(o => { if (o.name === 'lake' || o.name === 'river') lakes.push(o); });
    const sky = U.uSkyReflection.value, toon = I.toonWater.enabled;
    if (c === 'lake mirror off' || c === 'lake hidden') U.uSkyReflection.value = 1;
    if (c === 'lake hidden') lakes.forEach(o => { o.userData.abWas = o.visible; o.visible = false; o.onBeforeRender = o.onBeforeRender; });
    if (c === 'toon ocean off' && toon) I.toonWater.setEnabled(false);
    // keep lakes hidden even if the game re-shows them each frame
    let stop = false; const keep = () => { if (stop) return; if (c === 'lake hidden') lakes.forEach(o => { o.visible = false; }); requestAnimationFrame(keep); }; keep();
    await new Promise(r => setTimeout(r, 1200));
    let callSum = 0, frames = 0;
    const v = await new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; callSum += I.renderStats?.calls || 0; frames++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); });
    stop = true;
    U.uSkyReflection.value = sky;
    if (c === 'lake hidden') lakes.forEach(o => { o.visible = o.userData.abWas ?? true; });
    if (c === 'toon ocean off' && toon) I.toonWater.setEnabled(true);
    return { fps: +v.toFixed(1), calls: Math.round(callSum / frames), lakes: lakes.length };
  }, c);
  res[c].push(out.fps); calls[c] = out.calls; calls.lakeMeshes = out.lakes;
}
console.log(JSON.stringify({ extra, state, fps: res, avgDrawCalls: calls }));
await browser.close();
