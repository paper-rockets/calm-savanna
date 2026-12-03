// Painted-style painted meadow on the existing ground surface: no added geometry, one shared picture.
// Fine blade strokes and restrained continuous colour, shared by villages, chunks and horizon.
import * as THREE from 'three';

export const MEADOW_TEX = new THREE.Texture();
MEADOW_TEX.wrapS = MEADOW_TEX.wrapT = THREE.MirroredRepeatWrapping; // mirrored, so no seam can ever show
MEADOW_TEX.colorSpace = THREE.SRGBColorSpace;
MEADOW_TEX.anisotropy = 8;
MEADOW_TEX.generateMipmaps = true;
MEADOW_TEX.minFilter = THREE.LinearMipmapLinearFilter;
new THREE.ImageLoader().load(new URL('../assets/toon-grass-painted-v2.jpg', import.meta.url).href, img => {
  MEADOW_TEX.image = img; MEADOW_TEX.needsUpdate = true;
});
export const MEADOW_UNIFORM = { value: MEADOW_TEX };

// Continuous, quiet colour variation; fine strokes remain on the existing surface.
export const PAINTED_MEADOW_GLSL = `
uniform sampler2D uMeadow;
vec3 vgPaintMeadow(vec3 base, vec2 wp) {
  float green=step(base.b*1.3,base.g)*step(base.r*.85,base.g);
  if(green<.5)return base;
  const vec3 LUM=vec3(.2126,.7152,.0722);
  const float MEAN=.335;
  float dist=max(length(cameraPosition.xz-wp),abs(cameraPosition.y)*.75);
  float nearK=1.0-smoothstep(35.0,160.0,dist);
  mat2 R=mat2(.8,.6,-.6,.8);
  float broadTone=clamp(dot(texture2D(uMeadow,R*wp/55.0+.17,5.0).rgb,LUM)/MEAN-1.0,-.4,.4);
  vec3 grass=pow(vec3(.47,.65,.32),vec3(2.2));
  vec3 c=mix(base,grass,.32);
  // fine blade strokes only near the camera: past nearK = 0 they add exactly nothing, so the picture is not read there
  float fineTone=0.0;vec3 hue=vec3(1.0);
  if(nearK>0.0){
    vec3 fine=texture2D(uMeadow,wp/1.25).rgb;
    fineTone=clamp(dot(fine,LUM)/MEAN-1.0,-.55,.55);
    hue=clamp(fine/max(dot(fine,LUM),.01),vec3(.85),vec3(1.15));
  }
  c*=1.0+broadTone*.12+fineTone*.15*nearK;
  // Small colour modulation retains blades without large pale/dark islands.
  c*=mix(vec3(1.0),hue,.10*nearK);
  return c;
}`;
