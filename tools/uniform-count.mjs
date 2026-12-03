// How many uniform slots (vec4 each) the fragment part of each big shader uses. Phones often allow only 224-256,
// and a shader over the limit fails to build there (the object just disappears). Lists the biggest uniforms too.
//   node tools/uniform-count.mjs [extra address text]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const extra = process.argv[2] || '&x=1';
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/macie/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
await page.goto(`http://localhost:${process.env.SHOT_PORT || 8122}/infinite.html?terrain=island-savanna2${extra}`);
await page.waitForFunction(() => { const p = document.getElementById('preflight'); return window.__savannaGrass && p && p.hidden; }, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(4000);
const r = await page.evaluate(() => {
  const R = window.__inf.renderer, gl = R.getContext();
  const slots = { [gl.FLOAT_MAT4]: 4, [gl.FLOAT_MAT3]: 3, [gl.FLOAT_MAT2]: 2 };
  const out = [];
  for (const p of R.info.programs) {
    const prog = p.program, shaders = gl.getAttachedShaders(prog);
    const frag = shaders.map(s => ({ s, t: gl.getShaderParameter(s, gl.SHADER_TYPE) })).find(o => o.t === gl.FRAGMENT_SHADER);
    const src = gl.getShaderSource(frag.s).replace(/\/\/.*$/gm, '');
    const declared = new Set([...src.matchAll(/uniform\s+[\w]+\s+[^;]+;/g)].flatMap(m => m[0].replace(/uniform\s+\w+\s+/, '').replace(';', '').split(',').map(x => x.trim().replace(/\[.*$/, ''))));
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); let vecs = 0; const big = [];
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(prog, i), base = u.name.replace(/\[.*$/, '').split('.')[0];
      if (!declared.has(base)) continue;
      const v = (slots[u.type] || 1) * u.size; vecs += v; if (v >= 4) big.push(u.name + ' x' + v);
    }
    out.push({ key: String(p.cacheKey).slice(0, 50), fragVectors: vecs, big: big.slice(0, 12) });
  }
  out.sort((a, b) => b.fragVectors - a.fragVectors);
  return out.slice(0, 4);
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
