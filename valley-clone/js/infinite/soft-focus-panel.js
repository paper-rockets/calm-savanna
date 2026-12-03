// Soft focus editor (owner 2026-11-20: "we'll have a manual editor for it"): depth of field set by hand while you
// watch the scene. Opened from Settings > Tools > Soft focus (the #sfBtn launcher is hidden in Savanna painted, like
// Debug / Trees / Tall grass). Computer: a panel on the right. Phone: a short sheet from the bottom, closed at first.
// s = the saved settings object (main.js atmosphere): dof, dofFocusMode, dofDistance, dofAmount, dofMax, dofDepth;
// view = { focusView } (not saved); getFocus() -> metres now in focus; onChange() saves.
const CSS = `
#sfBtn{position:fixed;right:112px;bottom:64px;z-index:2000;min-width:88px;min-height:44px;padding:0 16px;border-radius:10px;
  border:1px solid #3a4250;background:#1d232c;color:#e8edf3;font:600 14px system-ui,sans-serif;cursor:pointer}
#sfPanel{position:fixed;z-index:2002;background:#1d232c;color:#e8edf3;border:1px solid #3a4250;font:13px system-ui,sans-serif;
  display:flex;flex-direction:column;right:12px;top:72px;width:330px;max-height:calc(100vh - 140px);border-radius:12px}
#sfPanel[hidden],#sfPanel [hidden]{display:none!important}
#sfPanel .sfHead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #3a4250}
#sfPanel .sfHead b{flex:1;font-size:15px;white-space:nowrap}
#sfPanel .sfFps{color:#9fb0c3;font-variant-numeric:tabular-nums;white-space:nowrap}
#sfPanel button{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid #3a4250;background:#2a313c;color:#e8edf3;cursor:pointer;white-space:nowrap}
#sfPanel button[aria-pressed=true]{background:#2f4a3c;border-color:#5fbf8f}
#sfPanel .sfBody{overflow-y:auto;padding:4px 12px 12px}
#sfPanel h4{margin:12px 0 4px;font-size:12px;color:#9fb0c3;text-transform:uppercase;letter-spacing:.04em}
#sfPanel label.sfCheck{display:grid;grid-template-columns:28px 1fr;gap:8px;align-items:center;min-height:36px;cursor:pointer}
#sfPanel input[type=checkbox]{width:20px;height:20px;margin:0}
#sfPanel .sfSlider{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;margin:6px 0}
#sfPanel .sfSlider em{font-style:normal;color:#9fb0c3;font-variant-numeric:tabular-nums;white-space:nowrap}
#sfPanel .sfSlider input{grid-column:1/3;width:100%;margin:0;min-height:28px;accent-color:#5fbf8f}
#sfPanel .sfRow{display:flex;gap:8px;margin:6px 0}
#sfPanel .sfRow button{flex:1}
#sfPanel .sfNote{color:#9fb0c3;font-size:12px;margin-top:6px}
#sfPanel .sfNow{color:#e8edf3;font-variant-numeric:tabular-nums}
@media (max-width:767px){
  #sfPanel{left:0;right:0;top:auto;bottom:0;width:auto;max-height:40vh;border-radius:14px 14px 0 0}
  #sfBtn{bottom:calc(64px + env(safe-area-inset-bottom))}
  #sfPanel label.sfCheck{min-height:44px}
  #sfPanel .sfSlider input{min-height:36px}
  #sfPanel button{min-height:44px}
}`;

export const SOFT_FOCUS_DEFAULTS = { dofGraded: true, dofNear: 0, dofStyle: 'backdrop', dofFocusMode: 'auto', dofDistance: 20, dofAmount: 50, dofMax: 22, dofDepth: 8 };

export function createSoftFocusPanel(s, view, { getFocus, onChange }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'sfBtn'; btn.textContent = 'Focus'; btn.title = 'Soft focus (depth of field)'; btn.setAttribute('aria-expanded', 'false');
  const panel = document.createElement('div'); panel.id = 'sfPanel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Soft focus');
  panel.innerHTML = `<div class="sfHead"><b>Soft focus</b><span class="sfFps" id="sfFps">-- FPS</span><button data-a="close">Close</button></div>
<div class="sfBody">
<label class="sfCheck"><input type="checkbox" id="sfOn"><span>Soft focus on</span></label>
<h4>Focus</h4>
<div class="sfRow"><button data-a="auto" id="sfAuto">Animals + tap</button><button data-a="centre" id="sfCentre">Centre</button><button data-a="manual" id="sfManual">Manual</button></div>
<div class="sfSlider" id="sfDistRow"><span>Focus distance</span><em id="sfDistV"></em><input type="range" id="sfDist" min="0" max="1000" step="1"></div>
<div class="sfNote">In focus now: <span class="sfNow" id="sfNow">--</span>. Animals + tap: sharp on the animal nearest the middle; tap an animal or the ground to focus there, tap the sky to go back.</div>
<h4>Blur</h4>
<div class="sfRow"><button data-a="backdrop" id="sfBack">Backdrop only</button><button data-a="lens" id="sfLens">Front and back</button></div>
<div class="sfNote">Backdrop only: just what is behind the focus goes soft (cheaper). Front and back: the grass in front goes soft too.</div>
<div class="sfSlider"><span>Amount</span><em id="sfAmountV"></em><input type="range" id="sfAmount" min="0" max="100" step="1"></div>
<div class="sfSlider"><span>Largest blur</span><em id="sfMaxV"></em><input type="range" id="sfMax" min="4" max="40" step="1"></div>
<div class="sfSlider"><span>Sharp up to</span><em id="sfNearV"></em><input type="range" id="sfNear" min="0" max="200" step="1"></div>
<div class="sfSlider"><span>Sharp zone depth</span><em id="sfDepthV"></em><input type="range" id="sfDepth" min="2" max="50" step="1"></div>
<h4>Speed</h4>
<label class="sfCheck"><input type="checkbox" id="sfGraded"><span>Lower detail far away (faster)</span></label>
<h4>Check</h4>
<label class="sfCheck"><input type="checkbox" id="sfView"><span>Focus view (green sharp, red in front, blue behind)</span></label>
<div class="sfRow"><button data-a="reset">Reset to default</button></div>
</div>`;
  document.body.append(btn, panel);
  const $ = (id) => panel.querySelector('#' + id);
  // focus distance slider: 0..1000 -> 1..500 m on a log scale, so near distances get fine steps
  const toM = (v) => Math.round(Math.exp(Math.log(1) + v / 1000 * Math.log(500)) * 10) / 10;
  const fromM = (m) => Math.round(Math.log(Math.max(1, m)) / Math.log(500) * 1000);
  const sync = () => {
    $('sfOn').checked = !!s.dof; $('sfView').checked = !!view.focusView; $('sfGraded').checked = s.dofGraded !== false;
    $('sfAuto').setAttribute('aria-pressed', String(s.dofFocusMode !== 'manual' && s.dofFocusMode !== 'centre'));
    $('sfCentre').setAttribute('aria-pressed', String(s.dofFocusMode === 'centre'));   // owner 2026-12-03 'autofocus centre' (like the DOF demo)
    $('sfManual').setAttribute('aria-pressed', String(s.dofFocusMode === 'manual'));
    $('sfDistRow').hidden = s.dofFocusMode !== 'manual';
    $('sfBack').setAttribute('aria-pressed', String(s.dofStyle !== 'lens'));
    $('sfLens').setAttribute('aria-pressed', String(s.dofStyle === 'lens'));
    $('sfDist').value = fromM(s.dofDistance); $('sfDistV').textContent = s.dofDistance.toFixed(1) + ' m';
    $('sfAmount').value = s.dofAmount; $('sfAmountV').textContent = s.dofAmount + '%';
    $('sfMax').value = s.dofMax; $('sfMaxV').textContent = s.dofMax + ' px';
    $('sfNear').value = s.dofNear; $('sfNearV').textContent = s.dofNear > 0 ? s.dofNear + ' m from camera' : 'off';
    $('sfDepth').value = s.dofDepth; $('sfDepthV').textContent = s.dofDepth + '% of distance';
  };
  $('sfOn').onchange = () => { s.dof = $('sfOn').checked; onChange(); };
  $('sfGraded').onchange = () => { s.dofGraded = $('sfGraded').checked; onChange(); };
  $('sfView').onchange = () => { view.focusView = $('sfView').checked; if (view.focusView && !s.dof) { s.dof = true; onChange(); } sync(); };
  $('sfDist').oninput = () => { s.dofDistance = toM(+$('sfDist').value); sync(); };
  $('sfAmount').oninput = () => { s.dofAmount = +$('sfAmount').value; sync(); };
  $('sfMax').oninput = () => { s.dofMax = +$('sfMax').value; sync(); };
  $('sfDepth').oninput = () => { s.dofDepth = +$('sfDepth').value; sync(); };
  $('sfNear').oninput = () => { s.dofNear = +$('sfNear').value; sync(); };
  for (const id of ['sfDist', 'sfAmount', 'sfMax', 'sfDepth', 'sfNear']) $(id).onchange = onChange;
  const open = (v) => { panel.hidden = !v; btn.setAttribute('aria-expanded', String(v)); if (v) sync(); };
  btn.onclick = () => open(panel.hidden);
  panel.onclick = (e) => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'close') open(false);
    if (a === 'auto' || a === 'manual' || a === 'centre') {
      if (a === 'manual' && s.dofFocusMode !== 'manual') s.dofDistance = Math.round(getFocus() * 10) / 10;   // start from what is sharp now
      s.dofFocusMode = a; onChange(); sync();
    }
    if (a === 'backdrop' || a === 'lens') { s.dofStyle = a; onChange(); sync(); }
    if (a === 'reset') { Object.assign(s, SOFT_FOCUS_DEFAULTS); view.focusView = false; onChange(); sync(); }
  };
  let frames = 0, t0 = performance.now();
  const tick = () => {
    frames++; const t = performance.now();
    if (t - t0 > 500) { if (!panel.hidden) { $('sfFps').textContent = `${Math.round(frames * 1000 / (t - t0))} FPS`; $('sfNow').textContent = s.dof ? getFocus().toFixed(1) + ' m' : 'off'; } frames = 0; t0 = t; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return { open, sync };
}
