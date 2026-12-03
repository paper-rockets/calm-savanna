// Grass panel for the valley sandbox: every 3D grass number (valley-grass-look.js), named and ranged as in the
// stylized-meadow app's controls, changed live. Kept in this browser (localStorage 'valleyGrass').
// "Copy" puts the values on the clipboard, so good settings can be made the defaults.
// Computer: a panel on the right. Phone: a sheet from the bottom, closed at first.
import { GRASS, GRASS_DEFAULTS, REBUILD, saveGrass } from './valley-grass-look.js';

// [key, label, min, max, step] ; colours: [key, label, 'color'] ; choice: [key, label, [options]]
const ROWS = [
  ['Size and reach'],
  ['unit', 'Metres per app unit (2 = Kiki size)', 0.5, 10, 0.1],
  ['detail', 'Detail', ['full', 'high', 'low']],
  ['reach', 'Reach (app units round you)', 4, 40, 1],
  ['Blades'],
  ['density', 'Density (blades per unit²)', 5, 300, 0.1],
  ['minWidth', 'Min width', 0.005, 0.5, 0.005], ['maxWidth', 'Max width', 0.005, 0.5, 0.005],
  ['minLength', 'Min length', 0.02, 3, 0.01], ['maxLength', 'Max length', 0.02, 3, 0.01],
  ['tiltMax', 'Max tilt', 0, 1.5, 0.01], ['segments', 'Segments (close blades)', 1, 8, 1],
  ['Colour'],
  ['colorBottom', 'Colour bottom', 'color'], ['colorTop', 'Colour top', 'color'],
  ['gradStart', 'Gradient start', 0, 1, 0.01], ['gradEnd', 'Gradient end', 0, 1, 0.01],
  ['gradPower', 'Gradient power', 0.1, 4, 0.01], ['brightness', 'Brightness', 0, 2, 0.01],
  ['Patches'],
  ['patchStrength', 'Patch strength', 0, 1, 0.01], ['patchScale', 'Patch scale', 0.01, 5, 0.01], ['patchBias', 'Patch bias (more dry)', 0.1, 4, 0.01],
  ['Ground'],
  ['dirtColor', 'Dirt colour', 'color'], ['dirtCoverage', 'Coverage (0 = off)', 0, 1, 0.01],
  ['dirtScale', 'Patch scale (bigger = smaller patches)', 0.01, 2, 0.01], ['dirtSoftness', 'Edge softness', 0, 0.5, 0.01],
  ['dirtWarp', 'Warp (ragged edges)', 0, 2, 0.01], ['dirtCut', 'Blade shortening on dirt', 0, 1, 0.01],
  ['dirtBlend', 'Blade colour blend', 0, 1, 0.01],
  ['gndVarColor', 'Variation colour', 'color'], ['gndVarStrength', 'Variation strength', 0, 2, 0.01],
  ['gndVarScale', 'Variation scale', 0.01, 2, 0.01], ['grainStrength', 'Grain strength', 0, 2, 0.01],
  ['grainScale', 'Grain scale', 0.1, 20, 0.1], ['tintFloor', 'Tint ground to match', 0, 1, 0.01],
  ['Translucency'],
  ['transColor', 'Colour', 'color'], ['transStrength', 'Strength', 0, 6, 0.01],
  ['transPower', 'Power', 0.5, 16, 0.1], ['transTip', 'Tip only', 0, 1, 0.01],
  ['Wind'],
  ['windStrength', 'Strength', 0, 1, 0.01], ['windSpeed', 'Speed', 0, 6, 0.01], ['windFreq', 'Frequency', 0, 3, 0.01],
  ['windDir', 'Direction (degrees)', 0, 360, 1], ['windTurb', 'Turbulence', 0, 1, 0.01], ['windLean', 'Lean', 0, 0.5, 0.01],
];

const CSS = `
#vgGrassBtn{position:fixed;right:12px;bottom:12px;z-index:2000;min-width:88px;min-height:44px;padding:0 16px;border-radius:10px;
  border:1px solid #3a4250;background:#1d232c;color:#e8edf3;font:600 14px system-ui,sans-serif;cursor:pointer}
#vgGrassPanel{position:fixed;z-index:2001;background:#1d232c;color:#e8edf3;border:1px solid #3a4250;font:13px system-ui,sans-serif;
  display:flex;flex-direction:column;right:12px;top:72px;bottom:64px;width:330px;border-radius:12px}
#vgGrassPanel[hidden]{display:none}
#vgGrassPanel .vgHead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #3a4250}
#vgGrassPanel .vgHead b{flex:1;font-size:15px}
#vgGrassPanel button{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid #3a4250;background:#2a313c;color:#e8edf3;cursor:pointer;white-space:nowrap}
#vgGrassPanel .vgBody{overflow-y:auto;padding:4px 12px 12px}
#vgGrassPanel h4{margin:12px 0 4px;font-size:12px;color:#9fb0c3;text-transform:uppercase;letter-spacing:.04em}
#vgGrassPanel label{display:grid;grid-template-columns:1fr 64px;gap:2px 8px;align-items:center;margin:6px 0}
#vgGrassPanel label span{grid-column:1/3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#vgGrassPanel input[type=range]{width:100%;height:28px;margin:0}
#vgGrassPanel input[type=number]{width:64px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px;padding:4px}
#vgGrassPanel input[type=color]{width:64px;height:30px;border:0;background:none;padding:0}
#vgGrassPanel select{grid-column:1/3;min-height:32px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px}
@media (max-width:767px){
  #vgGrassPanel{left:0;right:0;top:auto;bottom:0;width:auto;height:55vh;border-radius:14px 14px 0 0}
  #vgGrassBtn{bottom:max(12px,env(safe-area-inset-bottom))}
  #vgGrassPanel input[type=range]{height:36px}
}`;

export function createGrassPanel(grass) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'vgGrassBtn'; btn.textContent = 'Grass';
  const panel = document.createElement('div'); panel.id = 'vgGrassPanel'; panel.hidden = true;
  panel.innerHTML = '<div class="vgHead"><b>Grass</b><button data-a="copy">Copy</button><button data-a="reset">Reset</button><button data-a="close">Close</button></div><div class="vgBody"></div>';
  const body = panel.querySelector('.vgBody');
  let timer = 0;
  const changed = key => {
    saveGrass();
    const rebuild = REBUILD.includes(key);
    clearTimeout(timer);
    if (rebuild) timer = setTimeout(() => grass.changed(true), 250); else grass.changed(false);
  };
  const inputs = {};
  for (const row of ROWS) {
    if (row.length === 1) { const h = document.createElement('h4'); h.textContent = row[0]; body.appendChild(h); continue; }
    const [key, name, a, b, step] = row, lab = document.createElement('label');
    lab.innerHTML = `<span title="${name}">${name}</span>`;
    if (a === 'color') {
      const c = document.createElement('input'); c.type = 'color'; c.value = GRASS[key];
      c.oninput = () => { GRASS[key] = c.value; changed(key); };
      lab.append(document.createElement('i'), c); inputs[key] = { set: v => { c.value = v; } };
    } else if (Array.isArray(a)) {
      const s = document.createElement('select');
      for (const o of a) s.add(new Option(o[0].toUpperCase() + o.slice(1), o));
      s.value = GRASS[key]; s.onchange = () => { GRASS[key] = s.value; changed(key); };
      lab.append(s); inputs[key] = { set: v => { s.value = v; } };
    } else {
      const r = document.createElement('input'); r.type = 'range'; r.min = a; r.max = b; r.step = step; r.value = GRASS[key];
      const n = document.createElement('input'); n.type = 'number'; n.min = a; n.max = b; n.step = step; n.value = GRASS[key];
      r.oninput = () => { GRASS[key] = +r.value; n.value = r.value; changed(key); };
      n.onchange = () => { GRASS[key] = +n.value; r.value = n.value; changed(key); };
      lab.append(r, n); inputs[key] = { set: v => { r.value = v; n.value = v; } };
    }
    body.appendChild(lab);
  }
  panel.onclick = e => {
    const act = e.target.dataset?.a;
    if (act === 'close') panel.hidden = true;
    if (act === 'reset') { Object.assign(GRASS, GRASS_DEFAULTS); for (const k in inputs) inputs[k].set(GRASS[k]); saveGrass(); grass.changed(true); }
    if (act === 'copy') navigator.clipboard?.writeText(JSON.stringify(GRASS, null, 1)).then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1500); });
  };
  btn.onclick = () => { panel.hidden = !panel.hidden; };
  document.body.append(btn, panel);
  return { btn, panel };
}
