import * as THREE from 'three';

// Save the frame's static color and depth at the actual output size. Copy it
// into the same HDR/depth target the live scene normally uses before drawing
// moving objects, so foreground terrain still hides grass, clouds and animals.
export function createSavannaSceneCache(renderer, scene, camera) {
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
  depth.format = THREE.DepthStencilFormat;
  const saved = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: depth, stencilBuffer: true, type: THREE.HalfFloatType,
  });
  const copy = new THREE.ShaderMaterial({
    uniforms: { colorImage: { value: saved.texture }, depthImage: { value: depth } },
    depthFunc: THREE.AlwaysDepth,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform sampler2D colorImage,depthImage; varying vec2 vUv; void main(){gl_FragColor=texture2D(colorImage,vUv);gl_FragDepth=texture2D(depthImage,vUv).r;}',
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy);
  quad.frustumCulled = false;
  const screen = new THREE.Scene(), screenCamera = new THREE.Camera();
  screen.add(quad);
  const gl = renderer.getContext();
  const view = new THREE.Matrix4(), projection = new THREE.Matrix4();
  let dirty = true, locked = false, hits = 0, captures = 0, roots = [];
  function invalidate() { dirty = true; }
  renderer.domElement.addEventListener('webglcontextrestored', invalidate);
  function copyCachedFrame(target) {
    const source = renderer.properties.get(saved).__webglFramebuffer;
    const destination = renderer.properties.get(target).__webglFramebuffer;
    if (!source || !destination) { renderer.render(screen, screenCamera); return; }
    // Both targets use single-sample RGBA16F and depth/stencil at identical sizes.
    // Keep the draw target and restore the read binding to Three's current target.
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
    try {
      gl.blitFramebuffer(0, 0, saved.width, saved.height, 0, 0, target.width, target.height,
        gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT, gl.NEAREST);
    } finally {
      renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, destination);
    }
  }
  function drawHidden(objects, draw) {
    const shown = objects.filter(o => o.visible);
    try {
      for (const o of shown) o.visible = false;
      draw();
    } finally {
      for (const o of shown) o.visible = true;
    }
  }
  return {
    invalidate,
    setLocked(value) {
      locked = value;
      invalidate();
      if (!value) { saved.dispose(); roots = []; }
    },
    get stats() { return { locked, hits, captures, ready: locked && !dirty }; },
    render(target, staticRoots, sun, capture = draw => draw(), foreground = draw => draw()) {
      if (!locked || !target || target.samples > 0) return false;
      camera.updateMatrixWorld();
      if (saved.width !== target.width || saved.height !== target.height) {
        saved.setSize(target.width, target.height);
        invalidate();
      }
      if (!view.equals(camera.matrixWorld) || !projection.equals(camera.projectionMatrix)) invalidate();
      if (staticRoots.length !== roots.length || staticRoots.some((root, i) => root !== roots[i])) invalidate();
      const autoClear = renderer.autoClear, background = scene.background;
      try {
        if (dirty) {
          const staticSet = new Set(staticRoots);
          const dynamic = scene.children.filter(o => !staticSet.has(o) && !o.isLight && o !== sun.target);
          renderer.setRenderTarget(saved);
          renderer.autoClear = true;
          renderer.shadowMap.needsUpdate = sun.castShadow;
          drawHidden(dynamic, () => capture(() => renderer.render(scene, camera)));
          roots = staticRoots;
          view.copy(camera.matrixWorld);
          projection.copy(camera.projectionMatrix);
          dirty = false;
          captures++;
        } else hits++;
        renderer.setRenderTarget(target);
        renderer.autoClear = false;
        renderer.shadowMap.needsUpdate = false;
        copyCachedFrame(target);
        scene.background = null;
        drawHidden(roots, () => foreground(() => renderer.render(scene, camera)));
        return true;
      } finally {
        renderer.autoClear = autoClear;
        scene.background = background;
      }
    },
  };
}
