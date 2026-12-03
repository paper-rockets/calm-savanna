// Seeded pigment surfaces for the quality proof. All texture pixels are made
// locally by this module; no pictures, image assets or UV unwraps are required.
// Geometry keeps its vertex colours and casts/receives normal Three.js shadows.

const SIZE = 512;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = t => t * t * (3 - 2 * t);

function hash(x, y, seed) {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// Integer lattice periods make every generated surface tile seamlessly.
function noise(u, v, nx, ny, seed) {
  const x = u * nx, y = v * ny;
  const ix = Math.floor(x), iy = Math.floor(y);
  const a = smooth(x - ix), b = smooth(y - iy);
  const wrap = (p, n) => ((p % n) + n) % n;
  const sample = (dx, dy) => hash(wrap(ix + dx, nx), wrap(iy + dy, ny), seed);
  const top = sample(0, 0) * (1 - a) + sample(1, 0) * a;
  const bottom = sample(0, 1) * (1 - a) + sample(1, 1) * a;
  return top * (1 - b) + bottom * b;
}

function texture(THREE, kind, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE;
      const broad = noise(u, v, 5, 5, seed);
      const brush = noise(u, v, 22, 18, seed + 17);
      const fine = noise(u, v, 74, 69, seed + 113);
      const dust = hash(x, y, seed + 991);
      let r = broad * 0.59 + brush * 0.30 + fine * 0.11;
      let g = brush, b = fine * 0.9 + dust * 0.1;
      if (kind === 'plaster') {
        // The second pigment channel is an exposed ochre undercoat. A broad
        // shape plus smaller uneven borders reads as chipped lime plaster,
        // rather than a noisy grey wash spread uniformly over the facade.
        const wipe = noise(u, v, 4, 7, seed + 9);
        const brokenEdge = noise(u, v, 25, 29, seed + 73);
        r = broad * 0.48 + brush * 0.29 + wipe * 0.16 + fine * 0.07;
        g = wipe * 0.78 + brokenEdge * 0.22;
        b = fine * 0.88 + dust * 0.12;
      } else if (kind === 'stone') {
        // Small colour blooms and mineral flecks inside each modeled block.
        const wash = noise(u, v, 15, 8, seed + 32);
        r = broad * 0.30 + wash * 0.30 + brush * 0.25 + fine * 0.15;
        g = wash * 0.72 + brush * 0.28;
        b = fine * 0.84 + dust * 0.16;
      } else if (kind === 'wood') {
        // Grain runs vertically on upright beams, with gently wandering lines.
        const bend = noise(u, v, 3, 7, seed + 31);
        const grain = noise(u + (bend - 0.5) * 0.036, v, 92, 3, seed + 59);
        const longGrain = noise(u, v, 29, 2, seed + 83);
        r = broad * 0.18 + grain * 0.44 + longGrain * 0.38;
        g = grain;
        b = noise(u, v, 145, 8, seed + 79);
      } else if (kind === 'tile' || kind === 'slate') {
        // Kiln/pigment variation with a restrained dragged-brush finish.
        const drag = noise(u, v, 52, 7, seed + 44);
        r = broad * 0.41 + brush * 0.31 + drag * 0.28;
        g = drag * 0.72 + broad * 0.28;
        b = fine * 0.93 + dust * 0.07;
      } else if (kind === 'cloth') {
        const weave = (Math.cos(u * Math.PI * 2 * 128) + Math.cos(v * Math.PI * 2 * 128)) * 0.10 + 0.5;
        r = broad * 0.65 + brush * 0.35;
        g = weave;
      }
      const i = (y * SIZE + x) * 4;
      pixels.data[i] = Math.round(clamp(r) * 255);
      pixels.data[i + 1] = Math.round(clamp(g) * 255);
      pixels.data[i + 2] = Math.round(clamp(b) * 255);
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.name = `procedural-${kind}-${seed}`;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.NoColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return map;
}

function painted(THREE, map, config = {}) {
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', vertexColors: true,
    roughness: config.roughness ?? 0.93,
    metalness: config.metalness ?? 0,
    ...config.material,
  });
  const uniforms = {
    storyPigment: { value: map },
    storyScale: { value: config.scale ?? 0.65 },
    storyAmount: { value: config.amount ?? 0.20 },
    storyWarmth: { value: config.warmth ?? 0.035 },
    storyPatch: { value: config.patch ?? 0 },
    storyToon: { value: 0 },
  };
  material.userData.storyUniforms = uniforms;
  material.userData.proceduralTexture = map;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec3 vStoryPosition;
      varying vec3 vStoryNormal;
    `).replace('#include <project_vertex>', `
      #include <project_vertex>
      vStoryPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vStoryNormal = normalize(mat3(modelMatrix) * objectNormal);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 vStoryPosition;
      varying vec3 vStoryNormal;
      uniform sampler2D storyPigment;
      uniform float storyScale;
      uniform float storyAmount;
      uniform float storyWarmth;
      uniform float storyPatch;
      uniform float storyToon;
      vec3 storySurface(vec3 p, vec3 n) {
        vec3 w = pow(abs(n), vec3(5.0));
        w /= max(w.x + w.y + w.z, 0.0001);
        vec3 sx = texture2D(storyPigment, p.zy * storyScale).rgb;
        vec3 sy = texture2D(storyPigment, p.xz * storyScale).rgb;
        vec3 sz = texture2D(storyPigment, p.xy * storyScale).rgb;
        return sx * w.x + sy * w.y + sz * w.z;
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 pigment = storySurface(vStoryPosition, normalize(vStoryNormal));
      float wash = (pigment.r - 0.5) * storyAmount;
      float stroke = (pigment.g - 0.5) * storyAmount * 0.32;
      float aggregate = (pigment.b - 0.5) * storyAmount * 0.12;
      diffuseColor.rgb *= 1.0 + wash + stroke + aggregate;
      diffuseColor.rgb *= vec3(1.0 + wash * storyWarmth, 1.0, 1.0 - wash * storyWarmth * 1.6);
      float limeChip = smoothstep(0.574, 0.616, pigment.g);
      float underwash = smoothstep(0.51, 0.67, pigment.r) * 0.12;
      vec3 agedUndercoat = diffuseColor.rgb * vec3(0.83, 0.69, 0.48);
      diffuseColor.rgb = mix(diffuseColor.rgb, agedUndercoat,
        (limeChip * 0.83 + underwash) * storyPatch);
    `).replace('#include <opaque_fragment>', `
      // Gentle cel grouping operates on the existing light, including shadows.
      // Low strength keeps the painterly surface and ambient fill readable.
      float storyLuminance = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      float storyBand = (floor(storyLuminance * 6.0) + 0.5) / 6.0;
      float storyRatio = clamp(storyBand / max(storyLuminance, 0.09), 0.82, 1.13);
      outgoingLight *= mix(1.0, storyRatio, storyToon);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'storybook-triplanar-v2';
  return material;
}

export function createMaterials(THREE, seed = 4217) {
  const maps = {};
  for (const [index, kind] of ['plaster', 'stone', 'wood', 'tile', 'slate', 'cloth'].entries()) {
    maps[kind] = texture(THREE, kind, (seed + index * 173) | 0);
  }
  const materials = {
    solid: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.88 }),
    plaster: painted(THREE, maps.plaster, { scale: 0.41, amount: 0.38, warmth: 0.08, patch: 1.0 }),
    // Smooth painted render for the harbour houses: soft wash only, no chipped undercoat.
    render: painted(THREE, maps.plaster, { scale: 0.22, amount: 0.13, warmth: 0.05, patch: 0 }),
    stone: painted(THREE, maps.stone, { scale: 1.12, amount: 0.42, warmth: 0.08 }),
    wood: painted(THREE, maps.wood, { scale: 0.94, amount: 0.70, warmth: 0.085 }),
    tile: painted(THREE, maps.tile, { scale: 1.06, amount: 0.38, roughness: 0.89, warmth: 0.085 }),
    slate: painted(THREE, maps.slate, { scale: 1.15, amount: 0.23, roughness: 0.90, warmth: 0.04 }),
    cloth: painted(THREE, maps.cloth, { scale: 1.8, amount: 0.15, roughness: 1.0, material: { side: THREE.DoubleSide } }),
    metal: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.67, metalness: 0.26 }),
    glass: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.29, metalness: 0.13 }),
    glassLit: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.35, emissive: '#eabe69', emissiveIntensity: 0.28 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    flower: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }),
    ground: painted(THREE, maps.stone, { scale: 0.63, amount: 0.22, warmth: 0.065, roughness: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: '#fff4bb', vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }),
  };
  const paletteUniforms={storyPalette:{value:Array.from({length:7},()=>new THREE.Vector3(0,0,0))},storyPaletteEnabled:{value:Array(7).fill(0)}};
  for (const [name, material] of Object.entries(materials)) {
    material.name = `storybook-${name}`;
    if(!['stone','wood','plaster','render','tile','slate'].includes(name))continue;
    const paintedCompile=material.onBeforeCompile;
    material.userData.paletteUniforms=paletteUniforms;
    material.onBeforeCompile=shader=>{
      paintedCompile(shader);
      Object.assign(shader.uniforms,paletteUniforms);
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float surfaceId; varying float vSurfaceId;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        vSurfaceId=surfaceId;`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying float vSurfaceId; uniform vec3 storyPalette[7]; uniform float storyPaletteEnabled[7];`);
      // Apply pigment before the existing world-space weathering and texture.
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        int category=int(floor(vSurfaceId+0.5));
        if(category>0 && category<7 && storyPaletteEnabled[category]>0.5){
          vec3 base=diffuseColor.rgb;
          float luminance=dot(base,vec3(0.2126,0.7152,0.0722));
          float reference=category==1?0.49:category==2?0.58:category==3?0.22:category==4?0.19:category==5?0.76:0.28;
          vec3 pigment=storyPalette[category]*clamp(luminance/reference,0.28,1.8);
          diffuseColor.rgb=max(vec3(0.0),pigment+(base-vec3(luminance))*0.10);
        }`);
    };
    material.customProgramCacheKey=()=> 'storybook-triplanar-semantic-v3';
  }
  return materials;
}

export const PALETTE_CHANNELS={stone:1,trim:2,frames:3,shutters:4,plaster:5,roof:6};
export function setPalette(materials,colors={}){
  const uniforms=materials.stone.userData.paletteUniforms;
  // Color.set parses sRGB inputs into linear components, matching vertex colours.
  for(const [name,index] of Object.entries(PALETTE_CHANNELS)){
    const value=colors[name];uniforms.storyPaletteEnabled.value[index]=value?1:0;
    if(value){const color=materials.stone.color.clone().set(value);uniforms.storyPalette.value[index].set(color.r,color.g,color.b);}
  }
}

/** Change the rendering treatment without rebuilding any building geometry. */
export function setMaterialStyle(materials, style = 'painted') {
  const toon = style === 'toon' ? 0.72 : 0;
  for (const material of Object.values(materials)) {
    if (material.userData?.storyUniforms) material.userData.storyUniforms.storyToon.value = toon;
  }
}

/** Dispose shared textures once as well as their material owners. */
export function disposeMaterials(materials) {
  const maps = new Set();
  for (const material of Object.values(materials)) {
    if (material.userData?.proceduralTexture) maps.add(material.userData.proceduralTexture);
    material.dispose();
  }
  for (const map of maps) map.dispose();
}
