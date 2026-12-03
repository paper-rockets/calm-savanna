// Film finish for the big world, same recipe as Super Water: soft bloom, a gentle dark edge, then the tone curve.
// ?post=0 in the page link turns it off (plain render).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, uAspect: { value: 1 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uAspect; varying vec2 vUv;
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
      col *= mix(1.0, smoothstep(1.15, 0.25, length(q)), 0.35);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.55, 0.95);
  // the glow is soft anyway, so work it out at half size
  const setBloom = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => setBloom(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  bloom.setSize(size.x, size.y);
  composer.addPass(bloom);
  const vig = new ShaderPass(VignetteShader);
  composer.addPass(vig);
  composer.addPass(new OutputPass());
  function setSize(w, h) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    vig.uniforms.uAspect.value = s.x / s.y;
  }
  return { render: dt => composer.render(dt), setSize };
}
