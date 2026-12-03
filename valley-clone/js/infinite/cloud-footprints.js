// Ground shadows of the big 3D clouds (the flight editor's cloud copies): each cloud copy becomes one soft ellipse on the
// ground where the sun throws it, for the shared cloud shadow map (procedural-clouds.js draws it with the cloud layer).
// Thin high cirrus and see-through wisps throw none.
import * as THREE from 'three';

const m = new THREE.Matrix4(), c = new THREE.Vector3(), p = new THREE.Vector3();
const SKIP = /^Cirro/;

export function cloudFootprints(root, sunDir, groundY = 20) {
  const out = [];
  if (!root || !root.visible || !sunDir || sunDir.y < 0.12) return out;
  root.traverseVisible(o => {
    if (!o.isInstancedMesh || !o.count || SKIP.test(o.name || '')) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat.transparent) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); m.premultiply(o.matrixWorld);
      b.getCenter(c).applyMatrix4(m);
      if (c.y < -1000 || c.y < groundY + 30) continue;           // parked (hidden) copies and fog-level banks
      // flat outline: the box's four corners at the centre height, as an x/z box
      let rx = 0, rz = 0;
      for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]]) {
        p.set(x, (b.min.y + b.max.y) / 2, z).applyMatrix4(m);
        rx = Math.max(rx, Math.abs(p.x - c.x)); rz = Math.max(rz, Math.abs(p.z - c.z));
      }
      const k = (c.y - groundY) / sunDir.y;                       // along the sun ray down to about ground level
      out.push([c.x - sunDir.x * k, c.z - sunDir.z * k, rx * 0.8, rz * 0.8]);
    }
  });
  return out;
}
