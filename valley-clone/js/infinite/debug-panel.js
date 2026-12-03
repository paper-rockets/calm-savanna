// Quick Debug panel (owner 2026-11-17 "make debug mode faster to access, and add other things, clouds, birds, animals,
// water, etc"): one tap on the "Debug" button (bottom right, PC and phone) or the ` key (left of 1) opens a list of
// show / hide switches for each part of the scene, the live frame rate, and "Measure" which times every part
// on and off in turn so you can see what costs the most. Same look as the Trees panel (tree-debug.js).
// Computer: a panel on the right. Phone: a sheet from the bottom, closed at first.
// items: [{ group, name, get() -> bool, set(bool) }]
const CSS = `
#dbBtn{position:fixed;right:12px;bottom:12px;z-index:2000;min-width:88px;min-height:44px;padding:0 16px;border-radius:10px;
  border:1px solid #3a4250;background:#1d232c;color:#e8edf3;font:600 14px system-ui,sans-serif;cursor:pointer}
#dbBtn[aria-expanded=true]{background:#2f4a3c;border-color:#5fbf8f}
#dbPanel{position:fixed;z-index:2002;background:#1d232c;color:#e8edf3;border:1px solid #3a4250;font:13px system-ui,sans-serif;
  display:flex;flex-direction:column;right:12px;top:72px;bottom:118px;width:330px;border-radius:12px}   /* ends above the Tall grass button */
#dbPanel[hidden]{display:none}
#dbPanel .dbHead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #3a4250}
#dbPanel .dbHead b{flex:1;font-size:15px;white-space:nowrap}
#dbPanel .dbFps{color:#9fb0c3;font-variant-numeric:tabular-nums;white-space:nowrap}
#dbPanel button{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid #3a4250;background:#2a313c;color:#e8edf3;cursor:pointer;white-space:nowrap}
#dbPanel .dbBody{overflow-y:auto;padding:4px 12px 12px}
#dbPanel h4{margin:12px 0 4px;font-size:12px;color:#9fb0c3;text-transform:uppercase;letter-spacing:.04em}
#dbPanel label{display:grid;grid-template-columns:28px 1fr auto;gap:8px;align-items:center;min-height:36px;cursor:pointer}
#dbPanel label em{font-style:normal;color:#9fb0c3;font-variant-numeric:tabular-nums;white-space:nowrap}
#dbPanel input[type=checkbox]{width:20px;height:20px;margin:0}
#dbPanel .dbRow{display:flex;gap:8px;margin:10px 0 2px}
#dbPanel .dbNote{color:#9fb0c3;font-size:12px;margin-top:6px}
@media (max-width:767px){
  #dbPanel{left:0;right:0;top:auto;bottom:0;width:auto;height:60vh;border-radius:14px 14px 0 0}
  #dbBtn{bottom:max(12px,env(safe-area-inset-bottom))}
  #dbPanel label{min-height:44px}
}`;

// frames per second over ms milliseconds
const fpsFor = (ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; const t = performance.now() - t0; if (t < ms) requestAnimationFrame(f); else res(n * 1000 / t); }; requestAnimationFrame(f); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createDebugPanel(items, { onMarkDistance } = {}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'dbBtn'; btn.textContent = 'Debug'; btn.title = 'Show / hide parts of the scene (` key)'; btn.setAttribute('aria-expanded', 'false');
  const panel = document.createElement('div'); panel.id = 'dbPanel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Debug: show or hide');
  panel.innerHTML = `<div class="dbHead"><b>Debug</b><span class="dbFps" id="dbFps">-- FPS</span><button data-a="close">Close</button></div>
<div class="dbBody"><div class="dbRow"><button data-a="all">Show all</button><button data-a="measure" id="dbMeasure">Measure</button>${onMarkDistance ? '<button data-a="distance">Mark distance</button>' : ''}</div>
<div class="dbNote" id="dbNote">Untick to hide. Measure: stand still; it turns each part off and on and shows the frames a second it costs.</div>
<div id="dbList"></div></div>`;
  document.body.append(btn, panel);
  const $ = (id) => panel.querySelector('#' + id);
  const list = $('dbList');
  let lastGroup = null;
  for (const it of items) {
    if (it.group !== lastGroup) { const h = document.createElement('h4'); h.textContent = it.group; list.append(h); lastGroup = it.group; }
    const l = document.createElement('label');
    l.innerHTML = `<input type="checkbox"><span></span><em></em>`;
    l.querySelector('span').textContent = it.name;
    it.box = l.querySelector('input'); it.cost = l.querySelector('em');
    it.box.onchange = () => { it.set(it.box.checked); };
    list.append(l);
  }
  const sync = () => { for (const it of items) it.box.checked = !!it.get(); };
  const open = (v) => { panel.hidden = !v; btn.setAttribute('aria-expanded', String(v)); if (v) sync(); };
  btn.onclick = () => open(panel.hidden);
  addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault(); open(panel.hidden);
  });
  let measuring = false;
  panel.onclick = async (e) => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'close') open(false);
    if (a === 'distance') { open(false); onMarkDistance(); }
    if (a === 'all') { for (const it of items) if (!it.get()) it.set(true); sync(); }
    if (a === 'measure' && !measuring) {
      measuring = true; $('dbMeasure').disabled = true;
      for (const it of items) it.cost.textContent = '';
      const was = items.map((it) => !!it.get());
      for (const it of items) if (!it.get()) it.set(true);   // measure each part against everything on
      sync();
      let n = 0;
      for (const it of items) {
        n++; $('dbNote').textContent = `Measuring ${n} of ${items.length}: ${it.name}...`;
        it.cost.textContent = '...';
        it.set(false); await wait(700); const off = await fpsFor(1500);
        it.set(true); await wait(700); const on = await fpsFor(1500);
        const d = off - on;
        it.cost.textContent = `${d >= 0 ? '+' : ''}${d.toFixed(1)} FPS`;
        it.cost.title = `${on.toFixed(1)} FPS with it, ${off.toFixed(1)} without`;
      }
      items.forEach((it, i) => { if (!was[i]) it.set(false); }); sync();
      $('dbNote').textContent = 'Number = frames a second gained by hiding that part (small numbers swing by about 1).';
      $('dbMeasure').disabled = false; measuring = false;
    }
  };
  // live frame rate while open; keeps the boxes in step with the other buttons
  let frames = 0, t0 = performance.now();
  const tick = () => { frames++; const t = performance.now(); if (t - t0 > 1000) { if (!panel.hidden) { $('dbFps').textContent = `${Math.round(frames * 1000 / (t - t0))} FPS`; if (!measuring) sync(); } frames = 0; t0 = t; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return { open, items };
}
