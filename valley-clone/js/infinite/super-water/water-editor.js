// Water editor for the endless world: every Super Water setting on sliders (waves, whitecaps,
// colour and light), saved on this device. "Copy settings" puts them on the clipboard as text.
// Dark editor look, solid panel. Opened from the "Water editor" button in the menu.
import { PROFILES } from './fft-ocean.js';
import { superTime } from './super-lighting.js';
import { QUALITY } from '../quality.js';
import { WATER_LOOKS } from './water-presets.js';

const STORE = 'infWaterEditor';
const WAVE_KEYS = ['size', 'scale', 'chop', 'wind', 'spread', 'gust', 'foamStorm', 'foamCalm', 'foamLife'];

const CSS = `
#wpanel{position:fixed;right:12px;bottom:12px;width:300px;max-height:72vh;display:flex;flex-direction:column;background:#1e1f22;color:#d8d9dc;
 border:1px solid #3a3c41;border-radius:8px;font:12px/1.35 -apple-system,"Segoe UI",Roboto,sans-serif;z-index:1000;box-shadow:0 6px 24px rgba(0,0,0,.45)}
#wpanel[hidden],#wpanel [hidden]{display:none!important}
@media (max-width:700px){#wpanel{left:8px;right:8px;bottom:8px;width:auto;max-height:62vh}}
#wpanel .whead{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid #3a3c41;font-weight:600}
#wpanel button{background:#2c2e33;color:#d8d9dc;border:1px solid #44474d;border-radius:5px;padding:4px 9px;font:inherit;cursor:pointer}
#wpanel button:hover{background:#383b41}
#wpanel .wtabs{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;padding:8px 10px 4px}
#wpanel .wtabs button.on{background:#3b6ea5;border-color:#4d86c4;color:#fff}
#wpanel .wbody{overflow:auto;padding:4px 12px 8px;flex:1}
#wpanel .wrow{padding:7px 0;border-bottom:1px solid #2c2e33}
#wpanel .wtop{display:flex;align-items:center;gap:6px}
#wpanel .wtop b{flex:1;font-weight:600}
#wpanel .wtop output{min-width:38px;text-align:right;color:#9fc3ee}
#wpanel .wundo{padding:1px 6px;font-size:11px}
#wpanel input[type=range]{width:100%;margin:5px 0 2px;accent-color:#4d86c4}
#wpanel .whint{display:block;color:#8d9096;font-size:11px}
#wpanel .wcols{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px}
#wpanel .wcols label{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px}
#wpanel .wcols input{width:100%;height:28px;border:1px solid #44474d;background:none;padding:0}
#wpanel select{width:100%;background:#2c2e33;color:#d8d9dc;border:1px solid #44474d;border-radius:5px;padding:4px;margin-top:5px}
#wpanel .wfoot{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid #3a3c41}
#wpanel .wfoot button{flex:1 1 40%}
#wpanel .wseg{display:flex;gap:4px;padding:8px 12px 0}
#wpanel .wseg span{align-self:center;color:#8d9096;margin-right:2px}
#wpanel .wseg button{flex:1}
#wpanel .wseg button.on{background:#3b6ea5;border-color:#4d86c4;color:#fff}
#wpanel .wlook{padding:6px 12px 0}
#wpanel .wnote{margin:4px 0 0;color:#8d9096;font-size:11px}
#wpanel .wstatus{margin:0;padding:0 12px 8px;color:#9fc3ee;font-size:11px;min-height:0}
#wpanel .wstatus.error{color:#e8908a}
`;

export function createWaterEditor({ water, toonWater = null, light, onRefresh, quality }) {
  const fft = water.fft, u = water.uniforms, P = PROFILES.ocean;
  const waveDefaults = p => ({size:p.size,scale:p.scale,chop:p.chop,wind:Math.round(p.windAngle*180/Math.PI),spread:p.spread,gust:p.gust,foamStorm:p.foamStorm,foamCalm:p.foamCalm,foamLife:p.foamLife[1]});
  const defaults = {
    waves: { size: P.size, scale: P.scale, chop: P.chop, wind: Math.round(P.windAngle*180/Math.PI), spread: P.spread, gust: P.gust,
      foamStorm: P.foamStorm, foamCalm: P.foamCalm, foamLife: P.foamLife[1] },
    profiles: Object.fromEntries(Object.entries(PROFILES).map(([k,p])=>[k,waveDefaults(p)])), profile: 'ocean',
    storm: 0, detail: 128, lighting: 'super', clarity: 1, glints: 1, reflect: 1, shoreFoam: 1, lookVersion: 3,
    lakeLookVersion:1, lakeReflection:0.25,
    colours: { shallow: '#4acdc0', mid: '#27b4d2', deep: '#1c6190', far: '#4d7b97', tint: '#ffffff',   // brighter blues (owner 2026-11-11: the sea was too dark)

      lakeShallow:'#609c88',lakeMid:'#609c88',lakeDeep:'#214548',lakeFar:'#425961',riverShallow:'#51b8b5',riverMid:'#51b8b5',riverDeep:'#23535d',riverFar:'#526b5e' },
    // Super Water V3 options: Toon Stylized look, opaque surface, sky-only reflection
    system: 'super-water-toon', systemVersion: 1, style: 'realistic', opacity: 0, skyReflection: 0, toonBands: 3, toonContrast: 0.65, toonFoam: 0.7, toonPattern: 0.45, toonScale: 1,
  };
  let s = structuredClone(defaults);
  try { const v = JSON.parse(localStorage.getItem(STORE) || 'null'); if (v) s = { ...s, ...v, waves: { ...s.waves, ...v.waves }, colours: { ...s.colours, ...v.colours } }; } catch (e) { /* no store */ }
  // Upgrade the old partial look once; later deliberate choices remain saved.
  let old;try{old=JSON.parse(localStorage.getItem(STORE)||'null');}catch{}
  if(old?.lookVersion!==3){s.lighting='super';s.lookVersion=3;for(const k of ['shallow','mid','deep','far'])s.colours[k]=defaults.colours[k];}   // brighter default sea, applied once to saved settings
  if(old?.lakeLookVersion!==1){
    for(const [key,legacy] of [['lakeMid','#32b9bc'],['lakeDeep','#14616c']])if(s.colours[key]===legacy)s.colours[key]=defaults.colours[key];
    s.lakeLookVersion=1;
  }
  s.profiles=Object.fromEntries(Object.entries(defaults.profiles).map(([k,v])=>[k,{...v,...s.profiles?.[k]}]));
  if(old?.waves&&!old?.profiles)s.profiles.ocean={...s.profiles.ocean,...old.waves};
  if(old?.foamVersion!==1){
    const oldFoam={ocean:[0.7,4],lake:[0.62,3],river:[0.55,2]};
    for(const [k,[st,life]] of Object.entries(oldFoam)){const w=s.profiles[k];if(w&&w.foamStorm===st&&w.foamLife===life){w.foamStorm=defaults.profiles[k].foamStorm;w.foamLife=defaults.profiles[k].foamLife;}}
    s.foamVersion=1;
  }
  if(old&&old.systemVersion!==1){s.system='super-water-toon';s.systemVersion=1;}   // one time: Toon water is the default, also for saved settings
  if(!PROFILES[s.profile])s.profile='ocean';
  if(!toonWater||!['legacy','super-water-toon'].includes(s.system))s.system='legacy';
  s.waves=s.profiles[s.profile];
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { /* no store */ } };

  const built = {};
  function apply() {
    toonWater?.setEnabled(s.system==='super-water-toon');
    for(const type of Object.keys(PROFILES)){
    const w = s.profiles[type], P=PROFILES[type], fft=water.ffts[type];
    P.size = w.size; P.scale = w.scale; P.chop = w.chop; P.gust = w.gust;
    P.foamStorm = w.foamStorm; P.foamCalm = w.foamCalm; P.foamLife = [Math.max(0.5, w.foamLife*0.5), w.foamLife];
    P.windAngle = w.wind*Math.PI/180; P.spread = w.spread;
    const key = w.wind + '/' + w.spread;
    if (built[type] !== key) { built[type] = key; fft.rebuild(); }
    }
    water.setDetail(Infinity);   // wave detail comes from Render quality only (old saved 'detail' no longer limits it)
    u.uFftL.value.set(...[250, 47, 9].map(L => L*P.size));
    u.uGust.value = PROFILES.ocean.gust;
    u.uLakeGust.value = PROFILES.lake.gust;u.uRiverGust.value = PROFILES.river.gust;
    u.uClarity.value = s.clarity; u.uSpecMul.value = s.glints; u.uReflMul.value = s.reflect;
    u.uShallow.value.set(s.colours.shallow); u.uMid.value.set(s.colours.mid); u.uDeep.value.set(s.colours.deep); u.uFar.value.set(s.colours.far); u.uTint.value.set(s.colours.tint);
    u.uFarOn.value = s.colours.far !== defaults.colours.far ? 1 : 0;   // the open-sea colour only shows once it is changed (keeps the current sea look)
    for(const key of ['lakeShallow','lakeMid','lakeDeep','lakeFar','riverShallow','riverMid','riverDeep','riverFar'])u['u'+key[0].toUpperCase()+key.slice(1)].value.set(s.colours[key]);
    u.uStyle.value = s.style === 'toon' ? 1 : 0; u.uOpacity.value = s.opacity; u.uSkyReflection.value = s.skyReflection;
    u.uToonBands.value = s.toonBands; u.uToonContrast.value = s.toonContrast; u.uToonFoam.value = s.toonFoam; u.uToonPattern.value = s.toonPattern; u.uToonScale.value = s.toonScale;
    u.uShoreFoam.value=s.shoreFoam;
    u.uLakeReflection.value=s.lakeReflection;
    water.setStormExtra(s.storm);
    const fn = s.lighting === 'super' ? superTime : null;
    if (light && light.timeFn !== fn) { light.timeFn = fn; if (light.onSky) light.setHour(light.hour); }
  }

  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.id = 'wpanel'; el.hidden = true;
  const refreshers = [];
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  const head = make('div', 'whead'); head.append(make('span', '', 'Water editor'));
  const close = make('button', '', 'Close'); close.onclick = () => { el.hidden = true; }; head.append(close);
  const systemRow=make('div','wlook'),systemSelect=make('select');systemSelect.setAttribute('aria-label','Water system');
  systemSelect.add(new Option('Current water','legacy'));if(toonWater)systemSelect.add(new Option('Super Water Toon (complete system)','super-water-toon'));
  systemRow.append(make('b','','Water system'),systemSelect);
  const tabs = make('div', 'wtabs'), body = make('div', 'wbody'), pages = {};
  let tab = 'waves';
  function page(key, name) {
    const b = make('button', '', name), pg = make('div', 'wpage');
    b.onclick = () => { tab = key; showTab(); };
    tabs.append(b); body.append(pg); pages[key] = [b, pg]; return pg;
  }
  function showTab() { const native=s.system==='super-water-toon';for (const [k,[b,pg]] of Object.entries(pages)){b.classList.toggle('on',k===tab);pg.hidden=native||k!==tab;}body.scrollTop=0; }
  function syncSystem(){const native=s.system==='super-water-toon';systemSelect.value=s.system;tabs.hidden=typeRow.hidden=lookRow.hidden=foot.hidden=native;showTab();toonWater?.editor?.syncVisibility();}
  systemSelect.onchange=()=>{s.system=systemSelect.value;apply();save();syncSystem();};
  refreshers.push(syncSystem);

  const holder = (key, src = s) => WAVE_KEYS.includes(key) ? src.profiles[s.profile] : src;
  function slider(pg, key, label, hint, min, max, step, onlyOnRelease = false) {
    const r = make('div', 'wrow'), top = make('div', 'wtop'), out = make('output'), undo = make('button', 'wundo', 'Reset');
    top.append(make('b', '', label), undo, out);
    const inp = Object.assign(document.createElement('input'), { type: 'range', min, max, step }); inp.setAttribute('aria-label', label);
    const fmt = v => (+v).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0);
    const mark = () => { undo.hidden = Math.abs(holder(key)[key] - holder(key, defaults)[key]) < step*0.5; };
    const show = () => { inp.value = holder(key)[key]; out.textContent = fmt(holder(key)[key]); mark(); };
    inp.oninput = () => { holder(key)[key] = +inp.value; out.textContent = fmt(inp.value); mark(); if (!onlyOnRelease) apply(); };
    inp.onchange = () => { apply(); save(); };
    undo.onclick = () => { holder(key)[key] = holder(key, defaults)[key]; apply(); save(); show(); };
    r.append(top, inp, make('i', 'whint', hint)); pg.append(r); refreshers.push(show);
  }
  // colours of the water being edited (Ocean / Lake / River): shallow, middle, deep, open sea. The inland tint is shared.
  const COLOUR_NAMES = [['shallow', 'Shallow'], ['mid', 'Middle'], ['deep', 'Deep'], ['far', 'Open sea']];
  const ckey = (profile, c) => profile === 'ocean' ? c : profile + c[0].toUpperCase() + c.slice(1);
  function colours(pg) {
    const r = make('div', 'wrow'), top = make('div', 'wtop'), undo = make('button', 'wundo', 'Reset'), g = make('div', 'wcols'), inputs = [];
    top.append(make('b', '', 'Water colour'), undo);
    const keysNow = () => [...COLOUR_NAMES.map(([c]) => ckey(s.profile, c)), 'tint'];
    const mark = () => { undo.hidden = keysNow().every(k => s.colours[k] === defaults.colours[k]); };
    for (const [c, name] of [...COLOUR_NAMES, ['tint', 'Inland tint']]) {
      const lab = make('label'), inp = Object.assign(document.createElement('input'), { type: 'color' });
      const key = () => c === 'tint' ? 'tint' : ckey(s.profile, c);
      inp.setAttribute('aria-label', name + ' colour');
      inp.oninput = () => { s.colours[key()] = inp.value; apply(); mark(); }; inp.onchange = save;
      lab.append(inp, document.createTextNode(name)); g.append(lab); inputs.push([key, inp]);
    }
    const show = () => { inputs.forEach(([key, inp]) => { inp.value = s.colours[key()]; }); mark(); };
    undo.onclick = () => { for (const k of keysNow()) s.colours[k] = defaults.colours[k]; apply(); save(); show(); };
    r.append(top, g, make('i', 'whint', 'Colours of the water chosen under "Editing". Lakes and rivers show the open-sea colour only in the Toon look; the inland tint (white = no change) tints lakes and rivers.')); pg.append(r); refreshers.push(show);
  }

  const lp = page('light', 'Lighting');
  { // where the sun, sky and haze colours come from: this world's own table or Super Water's looks
    const r = make('div', 'wrow'), top = make('div', 'wtop'), sel = make('select');
    top.append(make('b', '', 'Lighting source'));
    for (const [v, n] of [['world', 'This world'], ['super', 'Super Water (default)']]) sel.add(new Option(n, v));
    sel.onchange = () => { s.lighting = sel.value; apply(); save(); };
    r.append(top, sel, make('i', 'whint', 'Super Water lighting changes sun, sky, haze and light colour for the whole world, following the Time of day setting')); lp.append(r);
    refreshers.push(() => { sel.value = s.lighting; });
  }
  const w = page('waves', 'Waves');
  slider(w, 'size', 'Wave size', 'the whole sea bigger or smaller; big waves also move slower', 0.4, 2.5, 0.05);
  slider(w, 'scale', 'Wave height', 'how tall the waves are for their size', 0.3, 2.5, 0.05);
  slider(w, 'chop', 'Sharp crests', 'pointed tops and flat troughs (0 = smooth rolling waves)', 0, 2.2, 0.05);
  slider(w, 'wind', 'Wind direction', 'degrees; the waves and whitecap streaks follow it', 0, 359, 1, true);
  slider(w, 'spread', 'Wave lines', 'low = waves from many directions, high = neat lines along the wind', 1, 14, 0.5, true);
  slider(w, 'gust', 'Gust patches', 'rough and calmer patches across the water (0 = the same everywhere)', 0, 1, 0.05);
  slider(w, 'storm', 'Extra storm', 'rougher sea on top of the weather (0 = calm)', 0, 1, 0.05);
  { // wave detail = Menu > Render quality (one setting for the whole world, so the two never disagree)
    const r = make('div', 'wrow'), top = make('div', 'wtop'), sel = make('select');
    top.append(make('b', '', 'Wave detail'));
    for (const [v, n] of [['fast', 'Fast'], ['balanced', 'Balanced'], ['detailed', 'Detailed']]) sel.add(new Option(`${n} (waves ${QUALITY[v].oceanN})`, v));
    sel.onchange = () => { if (quality) quality.set(sel.value); };
    r.append(top, sel, make('i', 'whint', 'same as Menu > Render quality: changing one changes the other')); w.append(r);
    refreshers.push(() => { if (quality) sel.value = quality.get(); });
  }
  const f = page('foam', 'Whitecaps');
  slider(f, 'foamStorm', 'In a storm', 'how many crests break into white foam in rough weather', 0.3, 0.95, 0.01);
  slider(f, 'foamCalm', 'When calm', 'the same in calm weather', 0.2, 0.9, 0.01);
  slider(f, 'foamLife', 'Foam trails', 'seconds the white trail takes to fade', 1, 10, 0.5);
  slider(f, 'shoreFoam', 'Breaking shore foam', 'ocean waves break in shallow water and wash onto the beach', 0, 2, 0.05);
  const c = page('look', 'Colour and light');
  { // water style: realistic, or the Toon Stylized look (flat light bands, cellular surface pattern, crisp foam edge)
    const r = make('div', 'wrow'), top = make('div', 'wtop'), sel = make('select');
    top.append(make('b', '', 'Water style'));
    for (const [v, n] of [['realistic', 'Realistic'], ['toon', 'Toon Stylized']]) sel.add(new Option(n, v));
    sel.onchange = () => { s.style = sel.value; apply(); save(); markCustom(); };
    r.append(top, sel, make('i', 'whint', 'Toon keeps the same waves, shore wash and foam; only the surface shading changes')); c.append(r);
    refreshers.push(() => { sel.value = s.style; });
  }
  colours(c);
  slider(c, 'clarity', 'Clearness', 'how far you see into the water (higher = clearer)', 0.3, 3, 0.05);
  slider(c, 'glints', 'Sun glints', 'strength of the sun sparkle on the water', 0, 2, 0.05);
  slider(c, 'reflect', 'Reflections', 'how strongly the water mirrors the sky', 0, 2, 0.05);
  slider(c, 'skyReflection', 'Sky reflection', '0 = lakes mirror the land and trees; 1 = fast sky-only reflections (no extra mirror pass)', 0, 1, 1);
  slider(c, 'opacity', 'Water opacity', '1 = opaque surface: the seabed is no longer seen through the water', 0, 1, 0.05);
  slider(c, 'toonBands', 'Toon light bands', 'number of broad light bands in the Toon look', 2, 6, 1);
  slider(c, 'toonContrast', 'Toon contrast', 'strength of the graphic light and shadow bands', 0, 1, 0.05);
  slider(c, 'toonFoam', 'Toon foam edge', 'soft foam at 0; crisp foam shapes at 1', 0, 1, 0.05);
  slider(c, 'toonPattern', 'Toon surface pattern', 'amount of cellular surface detail; 0 = clean wave faces', 0, 1, 0.05);
  slider(c, 'toonScale', 'Toon pattern scale', 'size of the cellular detail; independent of the real waves', 0.25, 3, 0.05);
  slider(c, 'lakeReflection', 'Lake reflections', 'strength of reflected land, trees and sky on lakes', 0, 1, 0.05);

  // ---- which water is edited (Ocean / Lake / River): waves, whitecaps and colours below belong to it
  const typeRow = make('div', 'wseg'); typeRow.setAttribute('role', 'group'); typeRow.setAttribute('aria-label', 'Edited water type');
  typeRow.append(make('span', '', 'Editing'));
  for (const [t, name] of [['ocean', 'Ocean'], ['lake', 'Lake'], ['river', 'River']]) {
    const b = make('button', '', name);
    b.onclick = () => { s.profile = t; s.waves = s.profiles[t]; refresh(); save(); };
    typeRow.append(b);
    refreshers.push(() => { const on = s.profile === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  // ---- water looks (Super Water V3 presets): one choice sets that water's waves, colours and clearness
  const lookRow = make('div', 'wlook'), lookSel = make('select'), lookNote = make('p', 'wnote', 'Choose a water look, then adjust its settings.');
  lookSel.setAttribute('aria-label', 'Water look');
  lookSel.append(new Option('Water look...', ''));
  for (const [key, look] of Object.entries(WATER_LOOKS)) lookSel.append(new Option(`${look.label} (${look.type})`, key));
  function markCustom() { lookSel.value = ''; lookNote.textContent = 'Custom water settings. Choose a look to start again.'; }
  lookSel.onchange = () => {
    const look = WATER_LOOKS[lookSel.value]; if (!look) return;
    const t = look.type; s.profile = t; s.waves = s.profiles[t];
    Object.assign(s.profiles[t], defaults.profiles[t], look.waves || {});
    for (const [c] of COLOUR_NAMES) s.colours[ckey(t, c)] = look.colours?.[c] ?? defaults.colours[ckey(t, c)];
    Object.assign(s, { clarity: 1, glints: 1, reflect: 1 }, look.optics || {});
    s.storm = look.storm || 0;
    apply(); save(); refresh(); lookNote.textContent = look.description;
  };
  lookRow.append(lookSel, lookNote);
  el.addEventListener('input', e => { if (e.target.matches('input[type=range],input[type=color]')) markCustom(); });
  el.addEventListener('click', e => { if (e.target.closest('.wundo')) markCustom(); });

  const status = make('p', 'wstatus'); status.setAttribute('role', 'status');
  const say = (text, error = false) => { status.textContent = text; status.classList.toggle('error', error); };
  const foot = make('div', 'wfoot'), reset = make('button', '', 'Reset all'), copy = make('button', '', 'Copy settings');
  reset.onclick = () => { s = structuredClone(defaults); s.waves = s.profiles[s.profile]; apply(); save(); refresh(); markCustom(); };
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(s)); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Copy failed'; }
    setTimeout(() => { copy.textContent = 'Copy settings'; }, 1500);
  };
  // Export / Import JSON: only known settings are read, numbers and colours are checked
  const exportBtn = make('button', '', 'Export JSON'), importBtn = make('button', '', 'Import JSON'), file = make('input');
  file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  exportBtn.onclick = () => {
    const blob = new Blob([JSON.stringify({ format: 'village-v3-water', version: 1, settings: s }, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'village-v3-water.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); say('Water settings exported.');
  };
  importBtn.onclick = () => file.click();
  file.onchange = async () => {
    const chosen = file.files?.[0]; if (!chosen) return;
    try {
      if (chosen.size > 65536) throw new RangeError('file is larger than 64 KB');
      const data = JSON.parse(await chosen.text()), src = data.format === 'village-v3-water' ? data.settings : data;
      if (!src || typeof src !== 'object' || !src.profiles || !src.colours) throw new TypeError('this is not a village water settings file');
      const next = structuredClone(defaults);
      for (const k of Object.keys(defaults)) {
        if (typeof defaults[k] === 'number' && Number.isFinite(src[k])) next[k] = src[k];
        else if (k === 'style' && ['realistic', 'toon'].includes(src.style)) next.style = src.style;
        else if(k==='system'&&['legacy','super-water-toon'].includes(src.system))next.system=src.system;
        else if (k === 'profile' && PROFILES[src.profile]) next.profile = src.profile;
        else if (k === 'colours') { for (const c of Object.keys(defaults.colours)) if (/^#[0-9a-f]{6}$/i.test(src.colours[c] || '')) next.colours[c] = src.colours[c]; }
        else if (k === 'profiles') { for (const t of Object.keys(PROFILES)) for (const w of Object.keys(defaults.profiles[t])) if (Number.isFinite(src.profiles[t]?.[w])) next.profiles[t][w] = src.profiles[t][w]; }
      }
      s = next; s.waves = s.profiles[s.profile]; apply(); save(); refresh(); markCustom(); say('Water settings imported.');
    } catch (err) { say('Import failed: ' + err.message + '. Settings kept.', true); }
    finally { file.value = ''; }
  };
  foot.append(reset, copy, exportBtn, importBtn, file);
  el.append(head, systemRow, typeRow, lookRow, tabs, body, foot, status);
  if(toonWater)toonWater.makeEditor(body);
  const menu = document.querySelector('.panel');
  const narrow = matchMedia('(max-width:700px)');
  const syncMenu = () => { if (menu) menu.style.visibility = (!el.hidden && narrow.matches) ? 'hidden' : ''; };
  new MutationObserver(syncMenu).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  function refresh() { refreshers.forEach(fn => fn()); onRefresh && onRefresh(); }
  document.body.appendChild(el);
  apply(); refresh(); showTab();
  return { el, apply, refresh, setSystem(value){if(!['legacy','super-water-toon'].includes(value)||(!toonWater&&value!=='legacy'))return; s.system=value;apply();save();refresh();}, toggle() { el.hidden = !el.hidden; refresh(); }, get settings() { return s; } };
}
