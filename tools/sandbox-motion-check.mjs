// Animal sandbox motion debug check: opens animal-sandbox.html with each Show mode (line-up clip, walking track,
// parade, each game behaviour), waits, saves a picture and the caption text, lists console errors.
//   node tools/sandbox-motion-check.mjs <outPrefix> [w=1400] [h=800] [only=case name part]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [prefix, w = 1400, h = 800, only = ''] = process.argv.slice(2);
const phone = +w < 768;
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: phone ? 2.8 : 1, isMobile: phone, hasTouch: phone });
const cases = [
  ['clips', 'animal=giraffe_motions&skeleton=over', 3],
  ['track', 'view=track&animal=zebra&skeleton=over', 12],
  ['parade', 'view=track&skeleton=over', 14],
  ['cross', 'view=beh&beh=cross&skeleton=over', 30],
  ['curious', 'view=beh&beh=curious&animal=giraffe_motions', 40],
  ['giraffes', 'view=beh&beh=giraffes&skeleton=over', 12],
  ['flamingos', 'view=beh&beh=flamingos', 12],
  ['elephants', 'view=beh&beh=elephants&skeleton=bones', 25],
  ['herd', 'view=beh&beh=herd', 20],
  ['tour', 'tour=one&animal=baboon', 12],
].filter(c => c[0].includes(only));
for (const [name, query, wait] of cases) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/animal-sandbox.html?${query}`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 180000, polling: 500 });
  await page.waitForTimeout(wait * 1000);
  const info = await page.evaluate(() => ({
    caption: document.getElementById('stats').textContent,
    clips: Object.fromEntries(window.__sandbox.shown.map(a => [a.m.kind, a.m.all.length])),
    overlays: window.__sandbox.OV.size,
  }));
  await page.screenshot({ path: `${prefix}-${name}.png` });
  console.log(`== ${name}\n${info.caption}\noverlays ${info.overlays}` + (name === 'clips' ? '\nclips ' + JSON.stringify(info.clips) : '') + (errors.length ? '\nERRORS ' + errors.join(' | ') : ''));
  await page.close();
}
await browser.close();
