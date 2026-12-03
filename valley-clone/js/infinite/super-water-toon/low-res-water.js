// Water-only lower resolution: the Toon sea shader is drawn into a smaller render target first;
// in the main frame the sea mesh uses a lightweight composite pass with stripped varyings.
import * as THREE from 'three';

export function createLowResWater({ renderer, ocean, outer, full }) {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false });
  target.texture.minFilter = THREE.LinearFilter;
  target.texture.magFilter = THREE.LinearFilter;
  target.texture.generateMipmaps = false;
  const fullSize = new THREE.Vector2(1, 1);

  // Strip unused fragment varyings and per-vertex noise from the composite pass vertex shader
  const cheapVert = full.vertexShader
    .replace('float wx =', 'vWorld = w; vRest = p; vHeight = d.y; vTer = vec4(ter, sh); gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0); return;\n  float wx =');

  const cheap = new THREE.ShaderMaterial({
    defines: { ...(full.defines || {}) },
    uniforms: Object.assign({}, full.uniforms, { tLowWater: { value: target.texture }, uLowFull: { value: fullSize } }),
    vertexShader: cheapVert,
    fragmentShader: /* glsl */`
      uniform sampler2D tLowWater; uniform vec2 uLowFull;
      void main(){
        mediump vec4 c = texture2D(tLowWater, gl_FragCoord.xy / uLowFull);
        if (c.a < 0.5) discard;
        gl_FragColor = vec4(c.rgb / max(c.a, 1e-4), 1.0);
      }`,
  });
  cheap.toneMapped = false;
  const clear = new THREE.Color();
  let scale = 0.65;
  const meshes = [ocean.mesh, outer];
  const use = m => { for (const o of meshes) o.material = m; };
  return {
    target, cheap,
    get scale() { return scale; },
    setScale(v) { scale = Math.min(1, Math.max(0.25, Number(v) || 0.65)); if (scale >= 1) use(full); },
    reset() { use(full); },
    prepass(camera, visible) {
      if (scale >= 1 || !visible) { use(full); return false; }
      renderer.getDrawingBufferSize(fullSize);
      const w = Math.max(1, Math.round(fullSize.x * scale)), h = Math.max(1, Math.round(fullSize.y * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateWorldMatrix(true, false); ocean.mesh.updateWorldMatrix(true, true);
      use(full);
      const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.autoClear;
      renderer.getClearColor(clear);
      const info = renderer.info.autoReset; renderer.info.autoReset = false;
      renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
      const shadowDue = renderer.shadowMap.needsUpdate;
      renderer.render(ocean.mesh, camera);
      renderer.shadowMap.needsUpdate = shadowDue;
      renderer.setRenderTarget(prevTarget); renderer.setClearColor(clear, prevAlpha); renderer.autoClear = prevAuto;
      renderer.info.autoReset = info;
      use(cheap);
      return true;
    },
    dispose() { target.dispose(); cheap.dispose(); },
  };
}

