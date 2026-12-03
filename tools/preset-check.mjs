// Performance preset check on a FRESH start (no saved settings): the Savanna should start on 'Cozy balanced'
// (0.75 km, softness 30, Balanced, Regular res, Auto smoothing, Painted tufts 112 m); switching to 'Full detail'
// and back must set every row. Picture of the open Performance folder: tools/shots/<name>-perf.png
//   node tools/preset-check.mjs <name> [width=1500] [height=700]      SHOT_PORT (8130), SHOT_WAIT (25000)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name = 'preset', w = '1500', h = '700'] = process.argv.slice(2);
const phone = +w < 768;
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/infinite.html?terrain=island-savanna2`);
await page.waitForFunction(() => window.__inf && window.__inf.controls && window.__inf.land, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.SHOT_WAIT || 25000));
const state = () => page.evaluate(() => { const a = window.__inf.atmosphere; return { view: +new URL(location.href).searchParams.get('view'), soft: Math.round(a.blur * 100), quality: a.quality, res: a.res, aa: a.smoothing, grass: a.exploringGrass, tufts: a.tuftDistance }; });
const shown = () => page.evaluate(() => [...document.querySelectorAll('#sky-pane .controller')].filter(c => /Preset|View distance|Render quality|Exploring grass/.test(c.textContent)).map(c => c.querySelector('.name').textContent + '=' + (c.querySelector('select')?.selectedOptions[0]?.textContent ?? '')));
const out = { start: await state() };
await page.click('#settings-button'); await page.waitForTimeout(300);
await page.getByText('Performance', { exact: true }).click(); await page.waitForTimeout(300);
out.startShown = await shown();
await page.screenshot({ path: `tools/shots/${name}-perf.png` });
const pick = async (label) => { await page.locator('#sky-pane .controller', { hasText: 'Preset' }).locator('select').selectOption({ label }); await page.waitForTimeout(4000); };
await pick('Full detail'); out.full = await state(); out.fullShown = await shown();
await pick('Cozy balanced'); out.cozy = await state(); out.cozyShown = await shown();
console.log(JSON.stringify({ ...out, errors: errors.slice(0, 5) }));
await browser.close();
