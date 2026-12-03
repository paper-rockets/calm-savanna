// Fog overrides do not affect the seeded layout or consume random numbers.
import * as THREE from 'three';
export function applyVisualFog(stage) {
  const f=stage.visualLook?.fog;
  if(!f || f.mode==='auto') return;
  if(f.mode==='off' || +f.strength===0) {stage.scene.fog=null;return;}
  const near=Math.max(0,Number(f.near)||0), far=Math.max(near+1,Number(f.far)||1600);
  const color=/^#[0-9a-f]{6}$/i.test(f.color||'')?f.color:'#cbd9de';
  stage.scene.fog=new THREE.Fog(color,near,near+(far-near)/Math.max(.05,(Number(f.strength)||100)/100));
}
