// Speed comparison for Savanna painted (?terrain=island-savanna2): ONE browser, the address variants one after another
// (never in parallel). For each variant: open the page, wait for the game (controls + land), wait 30 s, then measure 8 s.
// Prints one JSON line per variant: FPS and frame times from requestAnimationFrame, draw calls and triangles of one frame
// (renderer.info.render and the game's own renderStats), a few counts, and console errors.
//   node tools/perf-shot.mjs "" "&animals=0" "&tallgrass=0" "&msaa=0"
// Each argument is the extra address text added after ?terrain=island-savanna2 (use "" for the plain page).
// Port: env SHOT_PORT (default 8122). Optional env: PERF_WAIT_MS (default 30000), PERF_MEASURE_MS (default 8000).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const variants = process.argv.slice(2);
if (!variants.length) variants.push('');
const port = process.env.SHOT_PORT || 8122;
const waitMs = +(process.env.PERF_WAIT_MS || 30000), measureMs = +(process.env.PERF_MEASURE_MS || 8000);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const extra of variants) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    let line;
    try {
      await page.goto(`http://localhost:${port}/infinite.html?terrain=island-savanna2${extra}`);
      await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
      await page.waitForTimeout(waitMs);
      // frame rate and frame times over the measuring time
      const timing = await page.evaluate((ms) => new Promise(res => {
        const gaps = []; const t0 = performance.now(); let last = t0;
        const f = () => {
          const n = performance.now(); gaps.push(n - last); last = n;
          if (n - t0 < ms) { requestAnimationFrame(f); return; }
          gaps.shift();   // the first gap is the wait for the first frame
          const sorted = gaps.slice().sort((a, b) => a - b), at = q => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
          res({ fps: +(gaps.length * 1000 / (n - t0)).toFixed(1), p50ms: +at(0.5).toFixed(1), p95ms: +at(0.95).toFixed(1), maxMs: +Math.max(0, ...gaps).toFixed(1), slowFrames: gaps.filter(g => g > 50).length, frames: gaps.length });
        };
        requestAnimationFrame(f);
      }), measureMs);
      // one sample, taken between frames so it holds a whole frame: renderer.info.render is reset in the middle of the game's frame
      // (after the animals and ground, before the sea), so it misses a little; renderStats is the game's own full count
      const stats = await page.evaluate(() => {
        const inf = window.__inf, out = {};
        const tryGet = (name, fn) => { try { out[name] = fn(); } catch (e) { out[name] = 'n/a'; } };
        tryGet('info', () => { const i = inf.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null }; });
        tryGet('renderStats', () => { const s = inf.renderStats; return s ? { calls: s.calls, mainCalls: s.mainCalls, waveCalls: s.waveCalls, reflectionCalls: s.reflectionCalls, triangles: s.triangles, chunks: s.chunks, pixelRatio: s.pixelRatio } : null; });
        tryGet('canvas', () => { const c = inf.renderer.domElement; return [c.width, c.height]; });
        tryGet('quality', () => inf.atmosphere.quality);
        tryGet('grass', () => { const s = window.__savannaGrass && window.__savannaGrass.stats; return s ? { blades: s.blades, tiles: s.tiles } : 'off'; });
        tryGet('clouds', () => { const s = window.paintedClouds && window.paintedClouds.stats(); return s ? { shown: s.shown, triangles: s.triangles } : null; });
        tryGet('proceduralCloudLayerVisible', () => inf.clouds.procedural.mesh.visible);
        tryGet('seaVisible', () => inf.superWater.mesh.visible);
        tryGet('sunShadow', () => ({ on: inf.light.sun.castShadow, map: inf.light.sun.shadow.mapSize.x }));
        tryGet('postTarget', () => !!inf.post.target);
        tryGet('msaaSamples', () => (inf.post.target ? inf.post.target.samples : 0));
        return out;
      });
      line = { variant: extra || '(none)', ...timing, ...stats, errors: errors.slice(0, 5) };
    } catch (e) {
      line = { variant: extra || '(none)', failed: String(e).slice(0, 300), errors: errors.slice(0, 5) };
    }
    console.log(JSON.stringify(line));
    await page.close();   // close this page before the next variant starts
  }
} finally {
  await browser.close();
}
