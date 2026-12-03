import * as THREE from 'three';
import { qualityFor } from './quality.js';

// A fixed sky, independent of world streaming. One draw, no texture or CPU animation.
export function createStars(scene) {
  const count = qualityFor('detailed').stars;
  const pos = new Float32Array(count * 3), look = new Float32Array(count * 3);
  let state = 739391;
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
  for (let i = 0; i < count; i++) {
    const y = random(), angle = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    pos.set([r * Math.cos(angle), y, r * Math.sin(angle)], i * 3);
    look.set([random(), random(), random()], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aLook', new THREE.BufferAttribute(look, 3));
  const uniforms = { uTime: { value: 0 }, uVisibility: { value: 0 }, uPixelRatio: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, blending: THREE.AdditiveBlending, depthTest: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec3 aLook; uniform float uPixelRatio; varying vec3 vLook; varying float vHorizon;
      void main(){
        vLook=aLook; vHorizon=smoothstep(0.025,0.22,position.y);
        vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        gl_Position=p.xyww;
        gl_PointSize=(1.15+2.0*pow(aLook.x,5.0))*uPixelRatio;
      }`,
    fragmentShader: `uniform float uTime,uVisibility; varying vec3 vLook; varying float vHorizon;
      void main(){
        float r=length(gl_PointCoord-0.5)*2.0;
        if(r>1.0)discard;
        float twinkle=0.94+0.06*sin(uTime*(0.45+vLook.y)+vLook.z*40.0);
        vec3 tint=mix(vec3(0.67,0.79,1.0),vec3(1.0,0.88,0.69),vLook.z);
        float alpha=(1.0-smoothstep(0.15,1.0,r))*uVisibility*vHorizon*twinkle;
        gl_FragColor=vec4(tint*(0.55+vLook.x*0.8),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'night_stars'; points.frustumCulled = false; points.renderOrder = -999; points.visible = false;
  scene.add(points);
  geometry.setDrawRange(0, qualityFor('balanced').stars);
  return {
    points, disabled: true,   // the Night sky (flight-editor/sky.js) draws its own stars, Wanderlust-II style
    setQuality(mode) { geometry.setDrawRange(0, qualityFor(mode).stars); },
    setDay(t, weather) {
      const dawnFade=Number.isFinite(t.h)&&t.h<12?1-THREE.MathUtils.smoothstep(t.h,6,7):1;
      const visibility = weather === 'rain' || weather === 'overcast' ? 0 : (t.superLook?.stars ?? t.stars ?? 0) * dawnFade * (weather === 'mist' ? 0.35 : 1);
      uniforms.uVisibility.value = visibility; points.visible = visibility > 0.005 && !this.disabled;
    },
    update(time, camera, pixelRatio) {
      uniforms.uTime.value = time; uniforms.uPixelRatio.value = pixelRatio;
      points.position.copy(camera.position); points.scale.setScalar(camera.far * 0.4); points.updateMatrixWorld();
    },
    dispose() { scene.remove(points); geometry.dispose(); material.dispose(); },
  };
}
