// Where does Savanna painted spend its time? One browser, one page: CPU profile from page open until the loading
// screen closes, then a second CPU profile of 6 s of play at the start view. Prints load time, the stages of the
// loading screen with times, FPS, and the top functions by own time for each part.
//   node tools/profile-load.mjs [extra address text]
// Port: env SHOT_PORT (default 8122).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '';
const port = process.env.SHOT_PORT || 8122;
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
await cdp.send('Profiler.start');
const t0 = Date.now();
await page.goto(`http://localhost:${port}/infinite.html?terrain=island-savanna2${extra}`);
// follow the loading screen's text so we see which stage takes the time
const stages = [];
let last = '';
for (;;) {
  const s = await page.evaluate(() => { const p = document.getElementById('preflight'); const t = p && p.innerText.replace(/\s+/g, ' ').slice(0, 90); return { hidden: !p || p.hidden, t }; }).catch(() => ({ hidden: false, t: '?' }));
  const key = (s.t || '').replace(/\(\d+ of \d+ pieces\)/, '(pieces)');
  if (key !== last) { stages.push([((Date.now() - t0) / 1000).toFixed(1), s.t]); last = key; }
  if (s.hidden && Date.now() - t0 > 3000) break;
  if (Date.now() - t0 > 150000) { stages.push(['timeout', '']); break; }
  await page.waitForTimeout(250);
}
const loadS = ((Date.now() - t0) / 1000).toFixed(1);
const { profile: loadProfile } = await cdp.send('Profiler.stop');
await page.waitForTimeout(4000);
await cdp.send('Profiler.start');
const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
const { profile: playProfile } = await cdp.send('Profiler.stop');
const stats = await page.evaluate(() => { const s = window.__inf && window.__inf.renderStats; return s ? { calls: s.calls, triangles: s.triangles, chunks: s.chunks } : null; }).catch(() => null);

function top(profile, n = 25) {
  const byId = new Map(profile.nodes.map(x => [x.id, x]));
  const self = new Map();
  const dt = profile.timeDeltas; let total = 0;
  profile.samples.forEach((id, i) => {
    const node = byId.get(id), f = node.callFrame;
    const key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-1)[0]}:${f.lineNumber + 1}`;
    const d = dt[i] || 0; total += d;
    self.set(key, (self.get(key) || 0) + d);
  });
  return { totalS: +(total / 1e6).toFixed(1), top: [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1e6).toFixed(2)}s ${k}`) };
}
console.log(JSON.stringify({ extra: extra || '(none)', loadS, fps, stats, stages, errors: errors.slice(0, 5) }, null, 1));
const L = top(loadProfile), P = top(playProfile);
console.log('LOAD cpu total', L.totalS, 's\n  ' + L.top.join('\n  '));
console.log('PLAY cpu total', P.totalS, 's\n  ' + P.top.join('\n  '));
await browser.close();
