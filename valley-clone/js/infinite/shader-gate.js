// Shader gate: a thing whose shader is still being built is skipped for those frames instead of freezing the game.
// Measured (work/gpu-trace.cjs, work/shader-census.cjs): the first villages, villagers, animals and tree kinds made new
// shaders mid-flight; Direct3D builds the big ones ~1.2 s each and the game waited for every one (0.5-1 s freezes).
// three.js makes a shader without waiting (the browser builds it in the background, KHR_parallel_shader_compile) and
// only waits at its first getUniforms() - before any drawing state is touched. So every new shader's getUniforms is
// wrapped: while it is not built, a draw of the world (main scene, its mirror, sun shadows) stops right there and that
// one thing is left out of this frame. Screen effect passes and other helper scenes are never gated (no blank frames).
const NOT_READY = { notReady: true };

export function installShaderGate(renderer, worldScene) {
  let gating = false, skipped = 0;
  const programs = renderer.info.programs, push = programs.push;
  programs.push = function (...list) {
    for (const pr of list) {
      const getUniforms = pr.getUniforms; let built = false;
      pr.getUniforms = function () {
        if (!built) { if (gating && !pr.isReady()) throw NOT_READY; built = true; }
        return getUniforms.call(this);
      };
    }
    return push.apply(this, list);
  };
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    // scene is null in the sun-shadow pass; the lake mirror draws the world scene too
    if (scene !== worldScene && scene !== null) return draw.call(this, camera, scene, geometry, material, object, group);
    gating = true;
    try { return draw.call(this, camera, scene, geometry, material, object, group); }
    catch (e) { if (e !== NOT_READY) throw e; skipped++; }
    finally { gating = false; }
  };
  return { get skipped() { return skipped; } };
}
