// Records the animal sandbox's debug video in a hidden browser and writes the videos and the text for Gemini to
// gemini-videos/. Needs the server on 8130 (python serve.py 8130 in valley-clone).
// node tools/record-animals.mjs <name> <kind,kind,...>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const [name, kinds] = process.argv.slice(2);
const OUT = new URL('../gemini-videos/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(`http://localhost:8130/animal-sandbox.html?terrain=island-savanna2&debug=${kinds}&record=1`);
await page.waitForFunction(() => window.__ready && window.__sandbox.dbg, null, { timeout: 120000 });
await page.waitForFunction(() => !window.__sandbox.dbg && document.querySelector('#parts button'), null, { timeout: 900000, polling: 2000 });
await page.waitForTimeout(3000);

// press every Save / Copy button and catch what it would have saved or copied
const parts = await page.evaluate(async () => {
  let link, text;
  HTMLAnchorElement.prototype.click = function () { link = this.href; };
  navigator.clipboard.writeText = async (t) => { text = t; };
  const buttons = [...document.querySelectorAll('#parts button')], out = [];
  for (let i = 0; i < buttons.length; i += 2) {
    buttons[i].click(); buttons[i + 1].click();
    const blob = await (await fetch(link)).blob();
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
    out.push({ data, text, type: blob.type });
  }
  return out;
});
await browser.close();

parts.forEach((p, i) => {
  const base = name + (parts.length > 1 ? '-' + (i + 1) : '');
  const raw = new URL(base + (p.type.includes('mp4') ? '.raw.mp4' : '.raw.webm'), OUT), mp4 = new URL(base + '.mp4', OUT);
  fs.writeFileSync(raw, Buffer.from(p.data, 'base64'));
  const path = (u) => decodeURIComponent(u.pathname.slice(1));
  // a plain mp4 with a known length (the browser's own recording has none)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path(raw), '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', '30', path(mp4)]);
  fs.rmSync(raw);
  fs.writeFileSync(new URL(base + '-prompt.txt', OUT), p.text);
  const seconds = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path(mp4)]).toString().trim();
  console.log(path(mp4), (fs.statSync(mp4).size / 1e6).toFixed(1) + ' MB', Math.round(seconds) + ' s');
});
