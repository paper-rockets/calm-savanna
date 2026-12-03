// "Tall grass" panel, savanna island only: the field-grass sandbox's sliders (field-grass.html) for the savanna's tall
// grass (savanna-grass.js), changed live and kept in this browser. Same look as the Grass panel (valley-grass-panel.js).
// Computer: a panel on the right. Phone: a sheet from the bottom, closed at first.

// [key, label, min, max, step] ; colours: [key, label, 'color'] ; choice: [key, label, [options]]
// Short names so every row is ONE line (name, slider, number); the long name (6th item) shows when you hover.
// Sections fold; "Show" hides a grass type so you can see what a slider does (owner 2026-11-22: "make grass editor shorter
// tidier and add Debug to hide grass types to see what I'm doing").
const ROWS = [
  ['Blades'],
  ['quality', 'Detail', ['low', 'medium', 'high']],
  ['density', 'Density', 0.25, 2, 0.05],
  ['bladeWidth', 'Width', 0.5, 3, 0.05, 'Blade width'],
  ['soft', 'Softness', 0, 1, 0.05, 'Softness (0 = sharp blades, 1 = soft strokes)'],
  ['height', 'Height', 0.4, 2.5, 0.05],
  ['scale', 'Scale', 0.5, 3, 0.05],
  ['cover', 'Cover', 0.1, 1, 0.05, 'Coverage'],
  ['clumps', 'Open gaps', -0.2, 0.8, 0.01, 'Open ground between clumps'],
  ['nearReach', 'Reach (m)', 5, 40, 1, 'Blades reach to (metres)'],
  ['bendMax', 'Wind lean', 0, 80, 1, 'Wind lean, most (degrees)'],
  ['bendCurve', 'Bend shape', 1, 2.5, 0.05, 'Bend shape (1 curve, 2 tip)'],
  ['Tufts'],
  ['tuftStart', 'From (m)', 0, 40, 1, 'Tufts start at (metres)'],
  ['tuftReach', 'To (m)', 45, 160, 1, 'Tufts reach to (metres)'],
  ['tuftSize', 'Size', 0.5, 2.5, 0.05, 'Tuft size'],
  ['tuftSpacing', 'Spacing', 0.6, 2, 0.05, 'Tuft spacing'],
  ['Far tufts'],
  ['farReach', 'To (m)', 0, 224, 2, 'Far tufts reach to (metres, 0 = off)'],
  ['farSpacing', 'Spacing (m)', 1.2, 6, 0.1, 'Far tuft spacing (metres)'],
  ['farSize', 'Size', 0.4, 2.5, 0.05, 'Far tuft size'],
  ['farCover', 'Cover', 0.2, 1, 0.05, 'Far tuft cover (1 = everywhere, lower = only on the painted spots)'],
  ['Trees'],
  ['treeSoft', 'Softness', 0, 1, 0.05, 'Tree softness (0 = sharp leaf dabs, 1 = soft crowns)'],
  ['Colour and wind'],
  ['base', 'Bottom', 'color', 0, 0, 'Colour bottom'], ['tip', 'Top', 'color', 0, 0, 'Colour top'],
  ['wind', 'Wind', 0, 2, 0.05],
  ['gust', 'Gusts', 0, 2, 0.05],
  ['shadow', 'Animal shadow', 0, 1, 0.05, 'Animals: shadow on the grass'],
];
// the three grass types the Show row can hide (ring order in field-grass.js)
const TYPES = ['Blades', 'Tufts', 'Far tufts'];
// these rebuild the blades: wait until the finger stops
const SLOW = ['density', 'quality', 'clumps', 'nearReach', 'tuftStart', 'tuftReach', 'tuftSize', 'tuftSpacing', 'farReach', 'farSpacing', 'farSize', 'farCover', 'bladeWidth'];

const CSS = `
#sgBtn{position:fixed;right:12px;bottom:64px;z-index:2000;min-width:88px;min-height:44px;padding:0 16px;border-radius:10px;
  border:1px solid #3a4250;background:#1d232c;color:#e8edf3;font:600 14px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#sgPanel{position:fixed;z-index:2001;background:#1d232c;color:#e8edf3;border:1px solid #3a4250;font:13px system-ui,sans-serif;
  display:flex;flex-direction:column;right:12px;top:72px;max-height:calc(100vh - 200px);width:330px;border-radius:12px}
#sgPanel[hidden]{display:none}
#sgPanel .sgHead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #3a4250}
#sgPanel .sgHead b{flex:1;font-size:15px;white-space:nowrap}
#sgPanel button{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid #3a4250;background:#2a313c;color:#e8edf3;cursor:pointer;white-space:nowrap}
#sgPanel .sgBody{overflow-y:auto;padding:4px 12px 12px}
#sgPanel .sgPhase{display:flex;gap:8px;align-items:center;padding:6px 12px;border-bottom:1px solid #3a4250;background:#11161c}
#sgPanel .sgPhase span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f1d58a;font-weight:600}
#sgPanel h4{margin:8px 0 2px;padding:6px 8px;font-size:12px;color:#c9d6e4;text-transform:uppercase;letter-spacing:.04em;
  background:#2a313c;border-radius:6px;cursor:pointer;user-select:none;white-space:nowrap}
#sgPanel h4::before{content:'+ ';color:#9fb0c3}
#sgPanel h4.open::before{content:'- '}
#sgPanel .sgSec[hidden]{display:none}
#sgPanel .sgShow{display:flex;gap:6px;margin:8px 0 2px}
#sgPanel .sgShow button{flex:1;padding:0 4px}
#sgPanel .sgShow button[aria-pressed=false]{background:#11161c;color:#7f8ea0;text-decoration:line-through}
#sgPanel label{display:grid;grid-template-columns:96px 1fr 58px;gap:0 8px;align-items:center;margin:2px 0}
#sgPanel label span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sgPanel input[type=range]{width:100%;height:26px;margin:0}
#sgPanel input[type=number]{width:58px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px;padding:3px}
#sgPanel input[type=color]{width:58px;height:26px;border:0;background:none;padding:0}
#sgPanel select{grid-column:2/4;min-height:28px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px}
@media (max-width:767px){
  #sgPanel{left:0;right:0;top:auto;bottom:0;width:auto;max-height:none;height:55vh;border-radius:14px 14px 0 0}
  #sgBtn{bottom:calc(64px + env(safe-area-inset-bottom))}
  #sgPanel input[type=range]{height:36px}
}`;

export function createSavannaGrassPanel(grass) {
  const S = grass.settings;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'sgBtn'; btn.textContent = 'Tall grass';
  const panel = document.createElement('div'); panel.id = 'sgPanel'; panel.hidden = true;
  panel.innerHTML = '<div class="sgHead"><b>Tall grass</b><button data-a="copy">Copy</button><button data-a="reset">Reset</button><button data-a="close">Close</button></div><div class="sgPhase"><span></span><button data-a="all" title="Copy these settings to day, sunset and night">Use for all times</button></div><div class="sgBody"></div>';
  const body = panel.querySelector('.sgBody'), inputs = {};
  let timer = 0;
  // density / detail rebuild the blades and clumps redo the grass map: wait until the finger stops
  const value = (key) => grass.effective ? grass.effective(key) : S[key];
  const change = (key, v) => {
    if (SLOW.includes(key)) { clearTimeout(timer); timer = setTimeout(() => grass.set(key, v), 250); }
    else grass.set(key, v);
    // the first change at Sunset or Night gives that time its own set: drop the "(same as Day)" note
    const p = grass.phaseInfo?.(), line = panel.querySelector('.sgPhase span');
    if (p && line && p.phase !== 0) line.textContent = 'Editing: ' + p.name;
  };
  // Show row: hide a grass type to see what the others do (not saved: everything shows again after a reload)
  const show = document.createElement('div'); show.className = 'sgShow';
  TYPES.forEach((name, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.title = 'Show or hide: ' + name;
    b.setAttribute('aria-pressed', 'true');
    b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); grass.setTypeShown?.(i, on); };
    show.appendChild(b);
  });
  body.appendChild(show);
  // sections fold; which ones are open is remembered in this browser
  let open = ['Blades'];
  try { open = JSON.parse(localStorage.getItem('savannaTallGrassOpen')) || open; } catch (e) {}
  let section = body;
  for (const row of ROWS) {
    if (row.length === 1) {
      const h = document.createElement('h4'), sec = document.createElement('div'); h.textContent = row[0]; sec.className = 'sgSec';
      sec.hidden = !open.includes(row[0]); h.classList.toggle('open', !sec.hidden);
      h.onclick = () => {
        sec.hidden = !sec.hidden; h.classList.toggle('open', !sec.hidden);
        open = open.filter((n) => n !== row[0]); if (!sec.hidden) open.push(row[0]);
        try { localStorage.setItem('savannaTallGrassOpen', JSON.stringify(open)); } catch (e) {}
      };
      body.append(h, sec); section = sec; continue;
    }
    const [key, name, a, b, step, hint] = row, lab = document.createElement('label');
    lab.innerHTML = `<span title="${hint || name}">${name}</span>`;
    if (a === 'color') {
      const c = document.createElement('input'); c.type = 'color'; c.value = S[key];
      c.oninput = () => change(key, c.value);
      lab.append(document.createElement('i'), c); inputs[key] = { set: (v) => { c.value = v; } };
    } else if (Array.isArray(a)) {
      const s = document.createElement('select');
      for (const o of a) s.add(new Option(o[0].toUpperCase() + o.slice(1), o));
      s.value = S[key]; s.onchange = () => change(key, s.value);
      lab.append(s); inputs[key] = { set: (v) => { s.value = v; } };
    } else {
      const r = document.createElement('input'); r.type = 'range'; r.min = a; r.max = b; r.step = step; r.value = value(key);
      const n = document.createElement('input'); n.type = 'number'; n.min = a; n.max = b; n.step = step; n.value = value(key);
      r.oninput = () => { n.value = r.value; change(key, +r.value); };
      n.onchange = () => { r.value = n.value; change(key, +n.value); };
      lab.append(r, n); inputs[key] = { set: (v) => { r.value = v; n.value = v; } };
    }
    section.appendChild(lab);
  }
  // Day, Sunset and Night each keep their own settings (owner 2026-11-22): the line under the title says which set the
  // sliders are editing; it follows the time of day showing in the game
  const phaseLine = panel.querySelector('.sgPhase span');
  const showPhase = () => {
    const p = grass.phaseInfo?.(); if (!p) { phaseLine.textContent = ''; return; }
    phaseLine.textContent = 'Editing: ' + p.name + (p.own ? '' : ' (same as Day)');
    for (const k in inputs) inputs[k].set(value(k));
  };
  grass.onPhase = showPhase;
  panel.onclick = (e) => {
    const act = e.target.dataset?.a;
    if (act === 'all') { grass.useForAllTimes?.(); showPhase(); e.target.textContent = 'Done'; setTimeout(() => { e.target.textContent = 'Use for all times'; }, 1500); }
    if (act === 'close') panel.hidden = true;
    if (act === 'reset') { grass.reset(); showPhase(); }
    if (act === 'copy') navigator.clipboard?.writeText(JSON.stringify(S, null, 1)).then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1500); });
  };
  // on opening, re-read values that can change elsewhere (Detail level defaults, the Settings menu's Tuft distance)
  btn.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) showPhase(); };
  document.body.append(btn, panel);
  return { btn, panel, setVisible(v) { btn.hidden = !v; if (!v) panel.hidden = true; } };
}
