// Rock paint for the rock skin and the boulders: the game's own painted cliff picture (assets/tex/cliff_*.png),
// laid on from three sides by world position (no stretching on upright faces), darker in cracks and at the
// foot of each face, grass on the flat ledges. Two looks: "painted" (the game's flat toon light) and "lit".
import * as THREE from 'three';

let macroPicture;

const TEX = new URL('../../assets/tex/', import.meta.url);   // works from the game page and the test page
async function loadTile(renderer, file, colorSpace = THREE.NoColorSpace) {
  const texture = await new THREE.TextureLoader().loadAsync(new URL(`${file}.png`, TEX).href);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = colorSpace;
  texture.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  return texture;
}

export async function loadRockPicture(renderer, name = 'limestone') {
  if (!name.startsWith('cliff2_')) return { color: await loadTile(renderer, `cliff_${name}`) };
  macroPicture ??= loadTile(renderer, 'rock_macro').catch(error => {
    macroPicture = undefined;
    throw error;
  });
  const [color, height, macro] = await Promise.all([
    loadTile(renderer, name, THREE.SRGBColorSpace),
    loadTile(renderer, `${name}_height`),
    macroPicture,
  ]);
  return { color, height, macro };
}

function pictureUniforms(picture) {
  const uniforms = { uPic: { value: picture.color } };
  if (picture.height) {
    uniforms.uRockHeight = { value: picture.height };
    uniforms.uRockMacro = { value: picture.macro };
  }
  return uniforms;
}

// Use the same coordinates for the color and relief so joints stay aligned.
const cliff2Paint = `
uniform sampler2D uRockHeight;
uniform sampler2D uRockMacro;

vec3 cliff2Color(vec3 world, vec3 weights, out float edge) {
  float macro = texture2D(uRockMacro, world.xz / 280.0).r - 0.5;
  float shift = texture2D(uRockMacro, world.zx / 78.0 + vec2(world.y / 143.0, 0.37)).r - 0.5;
  vec2 drift = vec2(1.5 * shift, 0.9 * shift + 0.65 * macro);
  vec2 uvX = world.zy / uTile + drift;
  vec2 uvY = world.xz / uTile + drift;
  vec2 uvZ = world.xy / uTile + drift;
  vec3 x = texture2D(uPic, uvX).rgb;
  vec3 y = texture2D(uPic, uvY).rgb;
  vec3 z = texture2D(uPic, uvZ).rgb;
  float hX = texture2D(uRockHeight, uvX).r;
  float hY = texture2D(uRockHeight, uvY).r;
  float hZ = texture2D(uRockHeight, uvZ).r;
  edge = dot(vec3(hX, hY, hZ), weights);
  vec3 dark = mix(vec3(0.47), vec3(1.0), smoothstep(0.23, 0.69, vec3(hX, hY, hZ)));
  vec3 paint = x * (weights.x * dark.x) + y * (weights.y * dark.y) + z * (weights.z * dark.z);
  return paint * (1.0 + 0.56 * macro + 0.18 * shift) * (1.0 + macro * vec3(0.18, 0.02, -0.19));
}

// Convert the sampled height to a shallow surface normal in view space.
vec3 cliff2Normal(vec3 position, vec3 baseNormal, float height, float strength) {
  vec3 dx = dFdx(position);
  vec3 dy = dFdy(position);
  vec3 tx = cross(dy, baseNormal);
  vec3 ty = cross(baseNormal, dx);
  float area = dot(dx, tx);
  vec3 gradient = (tx * dFdx(height) + ty * dFdy(height)) * sign(area) / max(abs(area), 0.0001);
  return normalize(baseNormal - gradient * strength);
}
`;

const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 150, 205, 255]), 4, 1, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

// opts: { look: 'painted'|'lit', rock: THREE.Color, grass: THREE.Color, tile: metres per picture, ledge: how flat before grass (0.8),
//         ramp: toon light steps (the game's own), grassFromVertex: ledge grass colour from the vertex colour (game pieces) }
export function rockMaterial(picture, opts) {
  const m = opts.look === 'lit'
    ? new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
    : new THREE.MeshToonMaterial({ gradientMap: opts.ramp ?? ramp, vertexColors: !!opts.grassFromVertex });
  const u = { ...pictureUniforms(picture), uRock: { value: opts.rock }, uGrass: { value: opts.grass }, uTile: { value: opts.tile ?? 14 }, uLedge: { value: opts.ledge ?? 0.8 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 shade;\nvarying vec2 vShade;\nvarying vec3 vPW;\nvarying vec3 vPN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShade = shade;
        vec4 rkW = vec4(transformed, 1.0); vec3 rkN = objectNormal;
        #ifdef USE_INSTANCING
          rkW = instanceMatrix * rkW; rkN = mat3(instanceMatrix) * rkN;
        #endif
        vPW = (modelMatrix * rkW).xyz; vPN = normalize(mat3(modelMatrix) * rkN);`);
    const cliff2 = picture.height ? cliff2Paint : '';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPic;\nuniform vec3 uRock;\nuniform vec3 uGrass;\nuniform float uTile;\nuniform float uLedge;\nvarying vec2 vShade;\nvarying vec3 vPW;\nvarying vec3 vPN;' + cliff2)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rkN = normalize(vPN);
        vec3 rkB = pow(abs(rkN), vec3(4.0)); rkB /= (rkB.x + rkB.y + rkB.z);
        ${picture.height ? `
        float pY;
        vec3 rk = cliff2Color(vPW, rkB, pY);` : `
        float pX = texture2D(uPic, vec2(vPW.z, -vPW.y) / uTile).r;
        float pY = texture2D(uPic, vPW.xz / uTile).r;
        float pZ = texture2D(uPic, vec2(vPW.x, -vPW.y) / uTile).r;
        float pic = pX * rkB.x + pY * rkB.y + pZ * rkB.z;
        vec3 rk = uRock * (0.42 + 0.95 * pic);`}
        rk *= 1.0 - 0.55 * vShade.x - 0.3 * vShade.y;
        // ledge grass: painted lighter / darker patches, a soft ragged edge, no rock cracks on it
        ${picture.height ? `
        float gv = texture2D(uRockMacro, vPW.xz / 23.0).r, gv2 = texture2D(uRockMacro, vPW.xz / 5.0 + 0.31).r;` : `
        float gv = pY, gv2 = pY;`}
        vec3 gBase = ${opts.grassFromVertex ? 'vColor.rgb' : 'uGrass'};
        // the game's grass paint ends up greener than the land's own colour: keep the brightness, use the painted green
        const vec3 gHue = vec3(0.5, 1.0, 0.18), gLum = vec3(0.2126, 0.7152, 0.0722);
        gBase = gHue * (0.78 * dot(gBase, gLum) / dot(gHue, gLum));
        vec3 grass = gBase * (0.78 + 0.4 * gv2) * mix(1.0, 0.82, smoothstep(0.45, 0.75, gv));
        float gr = smoothstep(uLedge - 0.05, uLedge + 0.12, rkN.y + (gv2 - 0.5) * 0.4);
        diffuseColor.rgb = mix(rk, grass, gr);`);
  };
  m.userData.rockUniforms = u;   // the game swaps in the pictures once they have loaded
  m.customProgramCacheKey = () => 'rock-skin-' + opts.look + (picture.height ? '-cliff2' : '') + (opts.grassFromVertex ? '-vc' : '');
  return m;
}

// "Paint only": the ground itself, no rock shapes. Where the ground is steep, its flat grey is swapped for the
// cliff picture laid on from the sides (no stretching), darker in the picture's cracks. Zero extra triangles.
export function groundPaintMaterial(picture, opts) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: opts.ramp ?? ramp });
  const u = { ...pictureUniforms(picture), uRock: { value: opts.rock }, uTile: { value: opts.tile ?? 14 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPW;\nvarying vec3 vPN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz; vPN = normalize(mat3(modelMatrix) * objectNormal);');
    const cliff2 = picture.height ? cliff2Paint : '';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPic;\nuniform vec3 uRock;\nuniform float uTile;\nvarying vec3 vPW;\nvarying vec3 vPN;' + cliff2)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gN = normalize(vPN);
        vec3 gB = pow(abs(gN), vec3(4.0)); gB /= (gB.x + gB.y + gB.z);
        ${picture.height ? `
        float q;
        vec3 paint = cliff2Color(vPW, gB, q);` : `
        float qX = texture2D(uPic, vec2(vPW.z, -vPW.y) / uTile).r;
        float qY = texture2D(uPic, vPW.xz / uTile).r;
        float qZ = texture2D(uPic, vec2(vPW.x, -vPW.y) / uTile).r;
        float q = qX * gB.x + qY * gB.y + qZ * gB.z;
        vec3 paint = uRock * (0.4 + 0.95 * q);`}
        float steep = 1.0 - smoothstep(0.8, 0.9, gN.y + (q - 0.5) * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, paint, steep);`);
    if (cliff2) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = cliff2Normal(-vViewPosition, normal, q, steep * 0.22);`);
    }
  };
  m.customProgramCacheKey = () => picture.height ? 'ground-rock-paint-cliff2' : 'ground-rock-paint';
  return m;
}
