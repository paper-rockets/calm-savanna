// A little warm indirect light for painted walls, fading with the real day/night keys.
export const PAINTED_DAY={value:1};
export function updatePaintedDay(t) { PAINTED_DAY.value=t.stars>0.5?0:Math.max(0,Math.min(1,(t.sunI-0.8)/1.4)); }
export function addPaintedBounce(sh) {
  sh.uniforms.uPaintedDay=PAINTED_DAY;
  sh.fragmentShader=sh.fragmentShader
    .replace('#include <common>','#include <common>\nuniform float uPaintedDay;')
    .replace('#include <opaque_fragment>',`outgoingLight+=diffuseColor.rgb*vec3(0.16,0.13,0.085)*uPaintedDay;
#include <opaque_fragment>`);
}
