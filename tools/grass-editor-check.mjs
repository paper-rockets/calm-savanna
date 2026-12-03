// Tall grass editor + cheap animal shadow check, no pictures: shader errors, editor rows, shadow data, a live change.
// Usage: node tools/grass-editor-check.mjs [w] [h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [w = '1500', h = '700'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' || /shader|program/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&seed=1&dof=0`);
await page.waitForFunction(() => window.__savannaGrass && window.__inf && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
const out = await page.evaluate(async () => {
  const g = window.__savannaGrass, rows = [...document.querySelectorAll('#sgPanel label span')].map(s => s.textContent);
  const before = { tris: window.__inf.renderer?.info.render.triangles };
  g.set('tuftStart', 20); g.set('nearReach', 25); g.set('shadow', 0.8);
  await new Promise(r => setTimeout(r, 2500));
  const movers = (globalThis.__grassMovers || []).map(m => ({ len: m.len && +m.len.toFixed(2), yaw: m.yaw && +m.yaw.toFixed(2) }));
  const eff = { nearReach: g.effective('nearReach'), tuftStart: g.effective('tuftStart'), tuftReach: g.effective('tuftReach') };
  g.reset();
  await new Promise(r => setTimeout(r, 1500));
  return { rows, movers, eff, after: { nearReach: g.effective('nearReach'), tuftStart: g.effective('tuftStart') }, before, triAfter: window.__inf.renderer?.info.render.triangles };
});
console.log(JSON.stringify({ ...out, errors: errors.slice(0, 6) }, null, 1));
await browser.close();
