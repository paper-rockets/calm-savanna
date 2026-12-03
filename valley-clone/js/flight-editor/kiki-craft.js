import * as THREE from 'three';

// New Kiki (kiki_sandbox, rigged by work/rig_kiki2.py) helpers for the flight game, same logic as kiki_sandbox/index.html.

// Straw detail on the broom bristles (their picture is one flat yellow): thin darker gaps between straws running
// along the broom, each straw its own shade. Bristles = model points behind the binding ring (z < -0.19, model
// units); straws are counted around the broom's middle line (x 0, y 0.145). Rest-pose position, so the pattern
// stays on the straws while they sway. Other onBeforeCompile hooks added later (toon shader) keep this one.
export function strawDetail(mat) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        sh.vertexShader = `varying vec3 vStrawP;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vStrawP = position;`);
        sh.fragmentShader = `varying vec3 vStrawP;
float strawHash(float n){return fract(sin(n*127.1)*43758.5453);}
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float m = smoothstep(-0.185, -0.21, vStrawP.z);
        if (m > 0.0) {
          float a = atan(vStrawP.x, vStrawP.y - 0.145) / 6.2832 + 0.5;
          float u = a * 70.0 + 0.25 * sin(vStrawP.z * 18.0 + a * 23.0);
          float f = fract(u);
          float gap = smoothstep(0.0, 0.12, f) * smoothstep(1.0, 0.88, f);
          float tone = 0.84 + 0.26 * strawHash(floor(u)) + 0.05 * strawHash(floor(u * 3.0) + 7.0);
          diffuseColor.rgb *= mix(1.0, tone * (0.7 + 0.3 * gap), m);
        }
      }`);
    };
    mat.needsUpdate = true;
}

// Seats the rigged cat (cat_rig.glb) on the broom handle of `rider` (both children of `root`, rest pose):
// handle top measured under its front paws and its back, cat tilted to that slope, set on that line minus `sink`,
// centred by its paws over the handle's middle. cfg = {z, size, sink, x, turn} in rider model units.
export function seatCat(root, rider, cat, cfg) {
    const v = new THREE.Vector3();
    cat.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(cat), c = bb.getCenter(new THREE.Vector3());
    const r = 0.3 * Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    let low = Infinity, sx = 0, n = 0;
    cat.traverse(o => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
            if (Math.hypot(v.x - c.x, v.z - c.z) < r) low = Math.min(low, v.y);
            if (v.y < bb.min.y + 0.05 * (bb.max.y - bb.min.y) && v.x < c.x + 0.05) { sx += v.x; n++; }
        }
    });
    const minY = isFinite(low) ? low : bb.min.y, pawX = n ? sx / n : 0;
    const unit = 1 / Math.max(0.001, bb.max.y - bb.min.y);

    root.updateMatrixWorld(true);
    rider.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.boundingSphere = null; o.boundingBox = null; } });
    const rc = new THREE.Raycaster();
    const hit = (o, d) => { rc.set(o, d); rc.far = 2; const h = rc.intersectObject(rider, true)[0]; return h ? h.point : null; };
    const top = (x, z) => { const h = hit(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0)); return h ? h.y : null; };
    const midX = (y, z) => {
        const a = hit(new THREE.Vector3(0.3, y, z), new THREE.Vector3(-1, 0, 0)), b = hit(new THREE.Vector3(-0.3, y, z), new THREE.Vector3(1, 0, 0));
        return a && b ? (a.x + b.x) / 2 : 0;
    };
    const k = cfg.size * unit, turn = (cfg.turn || 0) * Math.PI / 180;
    const fx = Math.sin(turn), fz = Math.cos(turn);
    const zf = 0.15 * cfg.size, zb = -0.3 * cfg.size;
    const yF = top(cfg.x + fx * zf, cfg.z + fz * zf), yB = top(cfg.x + fx * zb, cfg.z + fz * zb);
    if (yF === null || yB === null) return false;
    const y0 = yB + (yF - yB) * (0 - zb) / (zf - zb);
    const hx = midX(y0 - 0.008, cfg.z), px = pawX * k;
    cat.scale.setScalar(k);
    cat.position.set(hx + cfg.x - px * Math.cos(turn), y0 - minY * k - cfg.sink, cfg.z + px * Math.sin(turn));
    cat.rotation.set(-Math.atan2(yF - yB, zf - zb), turn, 0, 'YXZ');
    return true;
}
