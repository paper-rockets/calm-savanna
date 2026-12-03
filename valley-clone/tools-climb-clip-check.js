// Claude test helper for gemini-climb-demo-2.html: how deep the baboon goes into the trunk or branch, per step and body part.
window.__clipCheck = async () => {
  if (!window.__loadedBaboon) {
    const b = await fetch('assets/savanna-animals/baboon.glb').then((r) => r.blob());
    const dt = new DataTransfer(); dt.items.add(new File([b], 'baboon.glb'));
    const i = document.getElementById('fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 4000));
    window.__loadedBaboon = true;
  }
  const R = 0.32, BRANCH = 2.7, BR = 0.17;
  let root = __climb.limbs[0].a; while (root.parent && root.parent.type !== 'Scene') root = root.parent;
  const meshes = []; root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  const p = new (__climb.camera.position.constructor)();
  const total = __climb.PARTS.reduce((s, x) => s + x[1], 0), worst = {};
  const part = (m, k) => {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; let b = 0, w = -1;
    for (let j = 0; j < 4; j++) { const ww = sw.getComponent(k, j); if (ww > w) { w = ww; b = si.getComponent(k, j); } }
    return m.skeleton.bones[b].name.replace('macaque_', '').replace('_bone', '').replace(/_\d+$/, '');
  };
  for (let t = 0; t < total; t += 0.1) {
    const name = __climb.set(t);
    for (const m of meshes) {
      m.skeleton.update();
      const pos = m.geometry.attributes.position;
      for (let k = 0; k < pos.count; k += 3) {
        m.getVertexPosition(k, p); p.applyMatrix4(m.matrixWorld);
        let d = 0, what = '';
        if (p.y > 0.05 && p.y < 4.6) { const x = R - Math.hypot(p.x, p.z); if (x > d) { d = x; what = 'trunk'; } }
        if (p.z > R && p.z < R + 1.9) { const x = BR - Math.hypot(p.x, p.y - (BRANCH - BR)); if (x > d) { d = x; what = 'branch'; } }
        if (d > 0.02) {
          const key = name + ' / ' + what + ' / ' + part(m, k), w = worst[key];
          if (!w || d > w.cm / 100) worst[key] = { cm: Math.round(d * 100), at: +t.toFixed(1) };
        }
      }
    }
  }
  return Object.entries(worst).sort((a, b) => b[1].cm - a[1].cm).slice(0, 30).map(([k, v]) => k + ': ' + v.cm + ' cm at ' + v.at + ' s');
};
