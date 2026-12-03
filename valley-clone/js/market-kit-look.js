// Market kit look: the Tripo pictures are darker and greyer than the game's flat bright props, so the kit
// materials lift them after the picture is read: more colour (saturation) and brighter. Shared by the game
// (js/market-kit.js) and the showroom (work/market-kit/index.html). Values are live: KIT_LOOK.sat / .bright.
export const KIT_LOOK = { sat: { value: 1.3 }, bright: { value: 1.35 } };

export function kitLook(material) {
  material.onBeforeCompile = sh => {
    sh.uniforms.kitSat = KIT_LOOK.sat; sh.uniforms.kitBright = KIT_LOOK.bright;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float kitSat;\nuniform float kitBright;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { float kl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = max(mix(vec3(kl), diffuseColor.rgb, kitSat), 0.0) * kitBright; }`);
  };
  material.customProgramCacheKey = () => 'kit-look-v1';
  return material;
}
