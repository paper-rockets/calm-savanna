// Off-screen cloud copies are skipped in the main view.
// The clouds are drawn as copies (InstancedMesh) whose slots belong to the cloud code, and the whole set was always
// drawn: measured ~58% of the ~1 million cloud triangles per frame were behind or beside the camera (cost grows with
// triangles, not screen size). Just before the main view is drawn, the copies inside the view (with room for the
// shader's billowing) are packed into a second array; right after, the cloud code's own array and count come back,
// so its slots, the lake mirror and every other pass still see all clouds. Same picture.
import * as THREE from 'three';

const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), m = new THREE.Matrix4(), sphere = new THREE.Sphere();

export function createCloudCull(getRoot) {
  const swapped = [];
  function billowPad() {   // the cloud vertex shader pushes the surface out by up to 9 units x billow amount
    let b = 1;
    for (const u of window.cloudShaderUniformsList || []) if (u.uBillowAmount) b = Math.max(b, Math.abs(u.uBillowAmount.value));
    return 9 * b * 1.25;
  }
  return {
    begin(camera) {
      const root = getRoot();
      if (!root || !root.visible) return;
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const pad = billowPad();
      root.traverseVisible(o => {
        if (!o.isInstancedMesh || o.count === 0) return;
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        o.updateWorldMatrix(true, false);
        const full = o.instanceMatrix.array, cols = o.instanceColor ? o.instanceColor.array : null;
        let draw = o.userData.cullMatrices; if (!draw || draw.length !== full.length) draw = o.userData.cullMatrices = new Float32Array(full.length);
        let drawCol = null; if (cols) { drawCol = o.userData.cullColors; if (!drawCol || drawCol.length !== cols.length) drawCol = o.userData.cullColors = new Float32Array(cols.length); }
        let n = 0;
        for (let i = 0; i < o.count; i++) {
          m.fromArray(full, i * 16).premultiply(o.matrixWorld);
          sphere.center.copy(g.boundingSphere.center); sphere.radius = g.boundingSphere.radius + pad; sphere.applyMatrix4(m);
          if (!frustum.intersectsSphere(sphere)) continue;
          draw.set(full.subarray(i * 16, i * 16 + 16), n * 16);
          if (cols) drawCol.set(cols.subarray(i * 3, i * 3 + 3), n * 3);
          n++;
        }
        if (n === o.count) return;   // all in view: leave it untouched
        swapped.push([o, full, cols, o.count, o.visible]);
        o.instanceMatrix.array = draw; o.instanceMatrix.needsUpdate = true;
        if (cols) { o.instanceColor.array = drawCol; o.instanceColor.needsUpdate = true; }
        o.count = n; if (n === 0) o.visible = false;
      });
    },
    end() {
      for (const [o, full, cols, count, visible] of swapped) {
        o.instanceMatrix.array = full; o.instanceMatrix.needsUpdate = true;
        if (cols) { o.instanceColor.array = cols; o.instanceColor.needsUpdate = true; }
        o.count = count; o.visible = visible;
      }
      swapped.length = 0;
    },
  };
}
