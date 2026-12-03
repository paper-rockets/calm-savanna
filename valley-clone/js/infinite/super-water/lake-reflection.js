import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { flatWater } from './sea.js';
import { qualityFor } from '../quality.js';

// One nearby lake's reflected land and trees. The plane is a camera helper,
// never scene geometry; all water is hidden during its render.
export function createLakeReflection(renderer, scene, water) {
  const mirror = new Reflector(new THREE.PlaneGeometry(1, 1), {
    textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.003,
  });
  mirror.getRenderTarget().stencilBuffer = true; // match main terrain coverage in the reflected view
  mirror.rotation.x = -Math.PI / 2;
  const U = water.uniforms, inverse = new THREE.Matrix4();
  let last = -Infinity, lake = null;
  let qualityMode='balanced',quality=qualityFor(qualityMode);
  // Low mode (not the Locked camera): a smaller, less often redrawn mirror, same look at a glance.
  let low = false;
  const size = () => low ? Math.min(256, quality.reflectionN) : quality.reflectionN;
  const hz = () => low ? Math.min(5, quality.reflectionHz) : quality.reflectionHz;
  mirror.getRenderTarget().setSize(size(),size());
  U.tLakeReflect.value = mirror.getRenderTarget().texture;
  return {
    setQuality(mode){if(mode===qualityMode)return;qualityMode=mode;quality=qualityFor(mode);mirror.getRenderTarget().setSize(size(),size());last=-Infinity;U.uLakeReflectValid.value=0;},
    setLow(v){v=!!v;if(v===low)return;low=v;mirror.getRenderTarget().setSize(size(),size());last=-Infinity;U.uLakeReflectValid.value=0;},
    update(t, camera, focus, land) {
      const next = land.lakeNear?.(focus.x, focus.z)?.lk;
      if (!hz() || U.uSkyReflection.value>0.5 || U.uStyle.value>0.5 || !water.active.lake || !next || camera.position.y < next.level + 0.2 || Math.hypot(camera.position.x-next.x,camera.position.z-next.z)>1800) {
        U.uLakeReflectValid.value = 0; lake = null; return;
      }
      const due = t-last;
      if (next === lake && due < 1/hz()) return;
      // a wave simulation was just redrawn: wait one frame (at most a third of a step) so the two big jobs do not share a frame
      if (next === lake && water.simState.ran && due < 1.3/hz()) return;
      lake = next; last = t;
      mirror.position.set(next.x, next.level, next.z);
      mirror.updateMatrixWorld(); camera.updateMatrixWorld();
      // Painted mirror: only the animals are drawn, on a clear (alpha 0) background, so the water keeps its painted sky.
      const hidden = [], animals = scene.getObjectByName('savanna-animals');
      for (const o of scene.children) {
        if (o.visible && !o.isLight && o !== animals && !(animals && o.getObjectById(animals.id))) { hidden.push(o); o.visible = false; }
      }
      const bg = scene.background, fog = scene.fog, prevAlpha = renderer.getClearAlpha(), prevColor = renderer.getClearColor(new THREE.Color());
      scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0);
      try {
        mirror.onBeforeRender(renderer, scene, camera);
        // Reflector projects LOCAL points; the water shader projects WORLD points.
        inverse.copy(mirror.matrixWorld).invert();
        U.uLakeReflectMatrix.value.copy(mirror.material.uniforms.textureMatrix.value).multiply(inverse);
        U.uLakeReflectLevel.value = next.level;
        U.uLakeReflectValid.value = 1;
      } finally { for (const o of hidden) o.visible = true; scene.background = bg; scene.fog = fog; renderer.setClearColor(prevColor, prevAlpha); }
    },
    dispose() { mirror.geometry.dispose(); mirror.dispose(); },
  };
}
