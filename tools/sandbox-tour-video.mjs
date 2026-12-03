// Records the animal sandbox tour (animal-sandbox.html ?tour=...) to a video for review (owner 2026-11-21: Gemini
// watches all the animal movements). Saves <out>.webm, then <out>.mp4 if ffmpeg is on the PATH.
//   node tools/sandbox-tour-video.mjs <out without extension> [tour=all|one] [animal] [w=1280] [h=720]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [out, tour = 'all', animal = '', w = 1280, h = 720] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, recordVideo: { dir: dirname(out), size: { width: +w, height: +h } } });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('page error', String(e).slice(0, 300)));
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8130}/animal-sandbox.html?skeleton=over&tour=${tour}${animal ? '&animal=' + animal : ''}`);
await page.waitForFunction(() => window.__ready && window.__sandbox.tour, null, { timeout: 180000, polling: 500 });
const steps = await page.evaluate(() => window.__sandbox.tour.steps.length);
console.log('tour started,', steps, 'steps');
let last = -1;
while (await page.evaluate(() => !!window.__sandbox.tour)) {
  const i = await page.evaluate(() => window.__sandbox.tour?.i ?? -1);
  if (i !== last && i % 10 === 0) console.log('step', i + 1, 'of', steps);
  last = i;
  await page.waitForTimeout(2000);
}
await page.waitForTimeout(1500);
const video = page.video();
await page.close(); await ctx.close();
const raw = await video.path();
renameSync(raw, out + '.webm');
await browser.close();
console.log('saved', out + '.webm');
try {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', out + '.webm', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-movflags', '+faststart', out + '.mp4']);
  console.log('saved', out + '.mp4');
} catch (e) { console.log('no mp4:', String(e).slice(0, 200)); }
