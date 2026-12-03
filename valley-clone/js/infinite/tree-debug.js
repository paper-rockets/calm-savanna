// Trees panel for the valley sandbox: tree look, the two distances, live counts per level, colour by level,
// the two shadow switches, and "Measure cost". Distances are kept in this browser (localStorage 'treeDist').
// Computer: a panel on the right. Phone: a sheet from the bottom, closed at first.
import { TREE_STYLES, fluffyStyle, setFluffyStyle } from './fluffy-trees.js';
import { treeDebug, applyTreeTint, countTreeLevels } from './forests.js';

const KEY = 'treeDist';
const CSS = `
#tdBtn{position:fixed;right:112px;bottom:12px;z-index:2000;min-width:88px;min-height:44px;padding:0 16px;border-radius:10px;
  border:1px solid #3a4250;background:#1d232c;color:#e8edf3;font:600 14px system-ui,sans-serif;cursor:pointer}
#tdPanel{position:fixed;z-index:2001;background:#1d232c;color:#e8edf3;border:1px solid #3a4250;font:13px system-ui,sans-serif;
  display:flex;flex-direction:column;right:12px;top:72px;bottom:64px;width:330px;border-radius:12px}
#tdPanel[hidden]{display:none}
#tdPanel .tdHead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #3a4250}
#tdPanel .tdHead b{flex:1;font-size:15px}
#tdPanel button{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid #3a4250;background:#2a313c;color:#e8edf3;cursor:pointer;white-space:nowrap}
#tdPanel .tdBody{overflow-y:auto;padding:4px 12px 12px}
#tdPanel h4{margin:12px 0 4px;font-size:12px;color:#9fb0c3;text-transform:uppercase;letter-spacing:.04em}
#tdPanel label{display:grid;grid-template-columns:1fr 64px;gap:2px 8px;align-items:center;margin:6px 0}
#tdPanel label.tdChk{grid-template-columns:28px 1fr;min-height:36px}
#tdPanel label span{grid-column:1/3;white-space:nowrap}
#tdPanel label.tdChk span{grid-column:2;white-space:normal}
#tdPanel input[type=range]{width:100%;height:28px;margin:0}
#tdPanel input[type=number]{width:64px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px;padding:4px}
#tdPanel input[type=checkbox]{width:20px;height:20px}
#tdPanel select{grid-column:1/3;min-height:36px;background:#11161c;color:#e8edf3;border:1px solid #3a4250;border-radius:6px}
#tdPanel table{width:100%;border-collapse:collapse}
#tdPanel td{padding:3px 0}#tdPanel td:last-child{text-align:right}
#tdPanel .tdNote{color:#9fb0c3;font-size:12px;margin-top:6px}
@media (max-width:767px){
  #tdPanel{left:0;right:0;top:auto;bottom:0;width:auto;height:55vh;border-radius:14px 14px 0 0}
  #tdBtn{bottom:max(12px,env(safe-area-inset-bottom))}
  #tdPanel input[type=range]{height:36px}
}`;

export function createTreePanel({ terrain, horizonTrees }) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ near: terrain.treeNear, mid: terrain.treeMid })); } catch {} };
  if (saved.near > 0) terrain.treeNear = saved.near;
  if (saved.mid > 0) terrain.treeMid = saved.mid;
  const near = () => terrain.treeNear ?? terrain.quality.nearTrees;
  const mid = () => terrain.treeMid ?? Math.max(140, near() * 2.5);

  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'tdBtn'; btn.textContent = 'Trees';
  const panel = document.createElement('div'); panel.id = 'tdPanel'; panel.hidden = true;
  panel.innerHTML = `<div class="tdHead"><b>Trees</b><button data-a="reset">Reset distances</button><button data-a="close">Close</button></div>
<div class="tdBody">
<h4>Look</h4><label><span>Tree style</span><select id="tdStyle"></select></label>
<h4>Distances (metres)</h4>
<label><span>Close trees out to</span><input type="range" id="tdNearR" min="10" max="300" step="5"><input type="number" id="tdNearN" min="10" max="300" step="5"></label>
<label><span>LOD 2 trees out to</span><input type="range" id="tdMidR" min="40" max="1000" step="10"><input type="number" id="tdMidN" min="40" max="1000" step="10"></label>
<h4>Trees showing now</h4><table id="tdCounts"></table>
<label class="tdChk"><input type="checkbox" id="tdTint"><span>Colour near pieces by level (red, yellow, blue)</span></label>
<h4>Shadows</h4>
<label class="tdChk"><input type="checkbox" id="tdReal"><span>Real tree shadows</span></label>
<label class="tdChk"><input type="checkbox" id="tdBlob"><span>Soft ground shadows</span></label>
<h4>Cost</h4><button data-a="measure" id="tdMeasure">Measure cost</button>
<table id="tdCost"></table><div class="tdNote" id="tdNote">Stand still while the game compares frame time with each item on and off. Requires at least 25 FPS.</div>
</div>`;
  document.body.append(btn, panel);
  const $ = id => panel.querySelector('#' + id);

  const sel = $('tdStyle');
  sel.innerHTML = TREE_STYLES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  sel.value = String(fluffyStyle());
  sel.onchange = () => { setFluffyStyle(+sel.value); const o = document.getElementById('treeStyle'); if (o) o.value = sel.value; };

  const bindDist = (r, n, get, set) => {
    const apply = v => { v = Math.max(+r.min, Math.min(+r.max, +v || get())); r.value = n.value = v; set(v); save(); };
    r.oninput = () => apply(r.value); n.onchange = () => apply(n.value);
    return () => { r.value = n.value = Math.round(get()); };
  };
  const syncNear = bindDist($('tdNearR'), $('tdNearN'), near, v => { terrain.treeNear = v; });
  const syncMid = bindDist($('tdMidR'), $('tdMidN'), mid, v => { terrain.treeMid = v; });
  syncNear(); syncMid();

  const groups = () => [...terrain.chunks.values()].map(c => c.trees).filter(Boolean);
  const tint = $('tdTint'); tint.checked = treeDebug.tint;
  tint.onchange = () => { treeDebug.tint = tint.checked; applyTreeTint(groups()); };
  const real = $('tdReal'), blob = $('tdBlob');
  real.checked = terrain.treeRealShadowsOn !== false; blob.checked = terrain.treeBlobsOn !== false;
  real.onchange = () => { terrain.treeRealShadowsOn = real.checked; };
  blob.onchange = () => { terrain.treeBlobsOn = blob.checked; };

  // live counts: close / LOD 2 from the near pieces, LOD 4 from near pieces + merged far pieces + far woods
  const names = ['Close', 'LOD 2', 'LOD 4'];
  const farTrees = () => { let n = 0; if (terrain.treeTiles.group.visible) for (const t of terrain.treeTiles.tiles.values()) for (const im of t.meshes.values()) if (im.visible) n += im.count; return n; };
  const woods = () => horizonTrees ? `${horizonTrees.group.visible ? horizonTrees.count : 0} drawn of ${horizonTrees.total}` : 0;
  const refresh = () => {
    if (panel.hidden) return;
    const c = countTreeLevels(groups()), far = farTrees(), w = woods();
    $('tdCounts').innerHTML = `<tr><td>${names[0]}</td><td>${c[0]}</td></tr><tr><td>${names[1]}</td><td>${c[1]}</td></tr>` +
      `<tr><td>${names[2]} (near pieces)</td><td>${c[2]}</td></tr><tr><td>LOD 4 (far pieces)</td><td>${far}</td></tr><tr><td>Far woods (in view)</td><td>${w}</td></tr>`;
  };
  setInterval(refresh, 500);

  // Two seconds of frame intervals after each change. Slow or interrupted samples
  // can swamp the differences between individual tree settings.
  const frames = () => new Promise(resolve => {
    const intervals = [];
    let start, last, warmup = 5;
    const tick = time => {
      if (document.hidden) { resolve(null); return; }
      if (warmup-- > 0) { start = time; }
      else intervals.push(time - last);
      last = time;
      const duration = time - start;
      if (duration < 2000) { requestAnimationFrame(tick); return; }
      if (intervals.length * 1000 < duration * 25) { resolve(null); return; }
      intervals.sort((a, b) => a - b);
      resolve(intervals[intervals.length >> 1]);
    };
    requestAnimationFrame(tick);
  });
  $('tdMeasure').onclick = async () => {
    const button = $('tdMeasure'), cost = $('tdCost'), note = $('tdNote');
    const keep = { real: terrain.treeRealShadowsOn, blob: terrain.treeBlobsOn, far: horizonTrees?.hidden };
    const items = [
      ['All trees', v => terrain.setMeasuredTreeVisibility(v)],
      ['Close level', v => { terrain.measureCloseOff = !v; }],
    ];
    if (terrain.treeShadows !== false) {
      items.push(
        ['Real shadows', v => { terrain.treeRealShadowsOn = v; }],
        ['Ground shadows', v => { terrain.treeBlobsOn = v; }],
      );
    }
    if (horizonTrees?.group.visible) items.push(['Far woods', v => { horizonTrees.hidden = !v; }]);
    const controls = panel.querySelectorAll('input, select, [data-a="reset"]');
    controls.forEach(control => { control.disabled = true; });
    button.disabled = true;
    cost.innerHTML = '';
    const rows = [];
    const slow = 'Frame rate is too low to measure reliably. Use Fast quality or try a less busy view.';
    try {
      note.textContent = 'Checking frame rate…';
      if (await frames() === null) { note.textContent = slow; return; }
      terrain.setMeasuredTreeVisibility(true);
      for (const [name, set] of items) {
        note.textContent = 'Measuring ' + name + '…';
        set(true);
        const on = await frames();
        if (on === null) { note.textContent = slow; return; }
        set(false);
        const off = await frames();
        if (off === null) { note.textContent = slow; return; }
        set(true);
        const delta = on - off;
        rows.push(`<tr><td>${name}</td><td>on ${on.toFixed(1)} / off ${off.toFixed(1)} ms &nbsp; <b>${delta >= 0 ? '+' : ''}${delta.toFixed(1)}</b></td></tr>`);
      }
      cost.innerHTML = rows.join('');
      note.textContent = 'Difference in frame time with the item on and off. At the screen refresh limit, both can read the same.';
    } finally {
      terrain.setMeasuredTreeVisibility(undefined);
      terrain.measureCloseOff = false;
      terrain.treeRealShadowsOn = keep.real;
      terrain.treeBlobsOn = keep.blob;
      if (horizonTrees) horizonTrees.hidden = keep.far;
      controls.forEach(control => { control.disabled = false; });
      button.disabled = false;
    }
  };

  panel.onclick = e => {
    const a = e.target.dataset?.a;
    if (a === 'close') panel.hidden = true;
    if (a === 'reset') { terrain.treeNear = terrain.treeMid = undefined; try { localStorage.removeItem(KEY); } catch {} syncNear(); syncMid(); }
  };
  btn.onclick = () => { panel.hidden = !panel.hidden; refresh(); };
  return { btn, panel };
}
