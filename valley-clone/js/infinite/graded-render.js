// Distance-graded resolution (owner 2026-11-21: "the further the distance the lower the res + blur on top", only while
// soft focus is on). The scene is cut by distance from the camera (along the view direction, the same distance the
// soft focus uses) into three bands:
//   near  0 .. d1      full size  (sharp, what you look at)
//   mid   d1 .. d2     half size  (1/4 of the pixels; soft focus is at least ~2 px there)
//   far   d2 .. sky    quarter    (1/16 of the pixels; soft focus is at least ~4 px there)
// The far and mid bands are drawn into small pictures (with their own depth), stacked (nearer wins) into the
// full-size target together with their depth, then the near band is drawn on top as usual. All bands use the main
// camera's own projection, so depth values match and fog / light rays / outlines / soft focus read correct
// distances everywhere. Each band draws only objects that reach into it (camera layers per band, worked out from
// each object's bounding sphere) and cuts big objects at the band edges with two clipping planes (the same two-plane
// shader variant in every band, so no extra shader set-ups between bands). A few metres of overlap hide the joins;
// the soft focus blur on top hides the coarse far pixels.
import * as THREE from 'three';

// Two layers per band: CUT = big objects (ground, far hills, big grass rings), cut at the band edges by the clipping
// planes; WHOLE = small objects (animals, bushes, grass patches, trees), never cut (owner 2026-11-21: "it clips
// through giraffe"): each is drawn whole, without clipping, in the nearest band it reaches.
const CUT = { near: 1 << 25, mid: 1 << 26, far: 1 << 27 };
const WHOLE = { near: 1 << 28, mid: 1 << 29, far: 1 << 30 };
const ALL = CUT.near | CUT.mid | CUT.far | WHOLE.near | WHOLE.mid | WHOLE.far;
const SMALL = 30;   // metres: objects with a smaller bounding sphere are kept whole

export function createGradedRender(renderer, scene, camera) {
  const mk = () => {
    const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: depth, stencilBuffer: false });
  };
  const midT = mk(), farT = mk();
  // stack far + mid into the full target: nearer depth wins; colour, alpha and depth all copied
  const stack = new THREE.ShaderMaterial({
    uniforms: { tMidC: { value: midT.texture }, tMidD: { value: midT.depthTexture }, tFarC: { value: farT.texture }, tFarD: { value: farT.depthTexture },
      uNear: { value: .1 }, uFar: { value: 1000 }, uCut: { value: 0 }, uTint: { value: 0 } },
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D tMidC,tMidD,tFarC,tFarD;uniform float uNear,uFar,uCut,uTint;varying vec2 vUv;
      float lin(float z){return uNear*uFar/(uFar-z*(uFar-uNear));}
      void main(){
        float zm=texture2D(tMidD,vUv).x,zf=texture2D(tFarD,vUv).x;
        bool mid=zm<zf;float z=mid?zm:zf;
        // no cut-off here: a hard discard at the band edge left thin dark dashes (owner 2026-11-21 "fix the lines");
        // the near band is drawn on top with the depth test, so it wins wherever it has something nearer
        gl_FragColor=mid?texture2D(tMidC,vUv):texture2D(tFarC,vUv);
        if(uTint>.5&&z<1.)gl_FragColor.rgb*=mid?vec3(.45,1.15,.45):vec3(.45,.6,1.5);   // debug: half size green, quarter size blue
        gl_FragDepth=z;
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stack);
  quad.frustumCulled = false;
  const stackScene = new THREE.Scene(); stackScene.add(quad);
  const stackCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // objects and their bounding spheres, refreshed every 10 frames (new grass tiles, animals coming and going)
  let list = [], frame = 0;
  const sphere = new THREE.Sphere(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  function refresh() {
    list = [];
    // lights obey camera layers too: they shine in every band
    scene.traverse(o => { if (o.isLight) o.layers.mask |= ALL; });
    scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) list.push(o); });
  }
  function classify(d1, d2, ov) {
    camera.getWorldDirection(fwd);
    const cam = camera.position;
    for (const o of list) {
      // switched off on purpose (no layers of its own, e.g. main.js turns the sandbox's far land off under our ground):
      // leave it off. Giving it band layers drew that far land again, and with no stencil in the band pictures it covered
      // the Savanna 2 waterhole (its ground has no lake bed, about 2.5 m above the water), hiding the water (2026-11-21).
      if ((o.layers.mask & ~ALL) === 0) { o.layers.mask = 0; continue; }
      let bits;
      if (!o.frustumCulled || o.isSprite) bits = CUT.near | CUT.mid | CUT.far;
      else {
        if (o.isInstancedMesh || o.isSkinnedMesh) { if (o.boundingSphere === null) o.computeBoundingSphere(); }
        const g = o.geometry; if (g && g.boundingSphere === null) g.computeBoundingSphere();
        const local = (o.isInstancedMesh || o.isSkinnedMesh) && o.boundingSphere ? o.boundingSphere : g?.boundingSphere;
        if (!local) bits = CUT.near | CUT.mid | CUT.far;
        else {
          sphere.copy(local).applyMatrix4(o.matrixWorld);
          const z = tmp.subVectors(sphere.center, cam).dot(fwd), r = sphere.radius + 2;
          if (sphere.radius < SMALL) bits = z - r < d1 + ov ? WHOLE.near : z - r < d2 + ov ? WHOLE.mid : WHOLE.far;
          else {
            bits = 0;
            if (z - r < d1 + ov) bits |= CUT.near;
            if (z + r > d1 - ov && z - r < d2 + ov) bits |= CUT.mid;
            if (z + r > d2 - ov) bits |= CUT.far;
          }
        }
      }
      o.layers.mask = (o.layers.mask & ~ALL) | bits;
    }
  }
  // keep the slab a <= distance <= b (b = Infinity: no far cut); always two planes so every band shares one shader variant
  const pA = new THREE.Plane(), pB = new THREE.Plane(), planes = [pA, pB];
  function slab(a, b) {
    const k = fwd.dot(camera.position);
    pA.set(fwd, -(a + k));                                    // fwd.p - (a + k) >= 0  -> distance >= a
    if (b === Infinity) pB.set(fwd, 1e9); else pB.set(fwd.clone().negate(), b + k);   // (b + k) - fwd.p >= 0
  }

  function setSize(w, h) {
    midT.setSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)));
    farT.setSize(Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(h / 4)));
  }

  function draw(target, d1, d2) {
    // keep both small pictures in step with the full one in width AND height (a height-only window resize was missed)
    if (midT.width !== Math.max(1, Math.ceil(target.width / 2)) || midT.height !== Math.max(1, Math.ceil(target.height / 2))) setSize(target.width, target.height);
    if ((frame++ % 10) === 0) refresh();
    scene.updateMatrixWorld();
    const ov = Math.max(2, d1 * .12);   // wide overlap: full-size grass carries on a little past the band edge
    classify(d1, d2, ov);
    const keepMask = camera.layers.mask, keepClear = renderer.autoClear, keepPlanes = renderer.clippingPlanes, keepBg = scene.background;
    // one band = the big objects cut to the slab, then the small objects whole (no clipping) on top of them
    const band = (rt, band, a, b, clear) => {
      renderer.setRenderTarget(rt);
      renderer.autoClear = clear;
      renderer.clippingPlanes = planes; slab(a, b);
      camera.layers.mask = CUT[band]; renderer.render(scene, camera);
      renderer.autoClear = false; renderer.clippingPlanes = [];
      camera.layers.mask = WHOLE[band]; renderer.render(scene, camera);
    };
    try {
      // Sun shadows are drawn inside the first scene draw and only for objects the camera's layers show, so a band
      // draw would leave near things out of the shadow picture. When the shadows are due, do one all-bands draw
      // into a single pixel first: the shadow picture gets every object, almost nothing is painted.
      if (renderer.shadowMap.enabled && (renderer.shadowMap.needsUpdate || renderer.shadowMap.autoUpdate)) {
        camera.layers.mask = ALL; renderer.clippingPlanes = []; renderer.autoClear = true;
        farT.scissorTest = true; farT.scissor.set(0, 0, 1, 1);
        renderer.setRenderTarget(farT); renderer.render(scene, camera);
        farT.scissorTest = false;
      }
      band(farT, 'far', d2 - ov, Infinity, true);        // far band, quarter size
      band(midT, 'mid', d1 - ov, d2 + ov, true);         // middle band, half size
      // stack both into the full-size target with their depth
      stack.uniforms.uNear.value = camera.near; stack.uniforms.uFar.value = camera.far; stack.uniforms.uCut.value = d1 - ov;
      renderer.clippingPlanes = [];
      renderer.setRenderTarget(target); renderer.clear(true, true, true);
      renderer.autoClear = false;
      renderer.render(stackScene, stackCam);
      // near band, full size, on top
      scene.background = null;
      band(target, 'near', -1e9, d1 + ov, false);
    } finally {
      camera.layers.mask = keepMask; renderer.autoClear = keepClear; renderer.clippingPlanes = keepPlanes; scene.background = keepBg;
    }
  }

  // objects keep layer 0, so every other camera (shadows, lake mirror, scene cache) still sees them all
  function release() { for (const o of list) o.layers.mask &= ~ALL; }

  return { draw, release, setSize, setTint(v) { stack.uniforms.uTint.value = v ? 1 : 0; }, dispose() { midT.dispose(); farT.dispose(); stack.dispose(); quad.geometry.dispose(); } };
}
