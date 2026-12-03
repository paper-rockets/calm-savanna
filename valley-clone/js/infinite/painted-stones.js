// Painted valley's stones (E:\Z Current Projects\painted-valley src/valley/dressing.js: stoneGeometry and its stone
// shader) in place of the game's grey boulders (tree kind 10). Used only for terrain=island-sandbox (main.js passes
// { paintedStones: true } to buildTreeShapes). The shape is Painted valley's: a lumpy ball with a few flat faces
// broken off it, lying on its widest side. The paint is Painted valley's too: warm light grey on the sunny side,
// a cool green-grey in shade with a narrow turn between them, yellow-green lichen where it looks at the sky, and a
// dark foot where it stands in the grass. The game's own lights, cloud shadows and toon steps do the lighting.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonGradient } from '../toon.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { PAINTED_SURFACE_PHASE } from './savanna-lighting.js';

const TAU = Math.PI * 2;
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// smooth value noise in 3D, 0..1 (Painted valley's noise3)
function noise3(x, y, z, seed) {
  const h = (i, j, k) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const s = t => t * t * (3 - 2 * t), fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h(ix, iy, iz), h(ix + 1, iy, iz), fx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy),
    l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy),
    fz,
  );
}

// One stone, about 2 m across and 1.1 m tall before the tree data's own size: indexed, with the attributes the
// game's tree shapes carry (colour, wood), its base 0.25 below its origin like the game's boulders (tree-shapes.js).
export function paintedStoneGeometry(seed) {
  const random = mulberry(seed), cuts = [];
  for (let i = 0; i < 3; i++) {
    const a = random() * TAU, up = -0.2 + 1.1 * random(), ring = Math.sqrt(Math.max(0, 1 - up * up));
    cuts.push([Math.cos(a) * ring, up, Math.sin(a) * ring, 0.62 + 0.25 * random()]);
  }
  const shape = (x, y, z) => {
    const r = 0.78 + 0.34 * noise3(x * 1.4 + 9, y * 1.4, z * 1.4, seed) + 0.1 * noise3(x * 4.1, y * 4.1 + 3, z * 4.1, seed + 7);
    let px = x * r, py = y * r * 0.72, pz = z * r;
    for (const [nx, ny, nz, d] of cuts) {
      const over = px * nx + py * ny + pz * nz - d;
      if (over > 0) { px -= nx * over; py -= ny * over; pz -= nz * over; }
    }
    return [px, Math.max(py, -0.3), pz];
  };
  const base = new THREE.IcosahedronGeometry(1, 3).attributes.position;
  const position = new Float32Array(base.count * 3), normal = new Float32Array(base.count * 3);
  const v = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < base.count; i++) {
    v.fromBufferAttribute(base, i).normalize();
    const p = shape(v.x, v.y, v.z);
    position.set(p, i * 3);
    // its slope there, from two points close by on the ball
    t1.set(v.y, -v.x, 0);
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0);
    t1.normalize();
    t2.crossVectors(v, t1);
    const e = 0.045;
    const a = shape(...q.copy(v).addScaledVector(t1, e).normalize().toArray());
    const b = shape(...q.copy(v).addScaledVector(t2, e).normalize().toArray());
    t1.set(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
    t2.set(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
    t1.cross(t2).normalize();
    if (t1.dot(v) < 0) t1.negate();
    normal.set([t1.x, t1.y, t1.z], i * 3);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(base.count * 3).fill(1), 3));
  g.setAttribute('wood', new THREE.BufferAttribute(new Float32Array(base.count).fill(1), 1));
  g = mergeVertices(g, 1e-4);
  g.translate(0, 0.3 - 0.25, 0);   // bottom (-0.3) to -0.25, as the game's boulders sit
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

const STONE_GLSL = `
float vgStoneHash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vgStoneNoise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(vgStoneHash(i),vgStoneHash(i+vec3(1,0,0)),f.x),mix(vgStoneHash(i+vec3(0,1,0)),vgStoneHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(vgStoneHash(i+vec3(0,0,1)),vgStoneHash(i+vec3(1,0,1)),f.x),mix(vgStoneHash(i+vec3(0,1,1)),vgStoneHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

// Savanna 2 only (2026-11-21, owner: rocks read as blue-grey cushions with teal lichen on the gold plain): warm savanna
// granite, sandy tan in the sun, warm brown in shade, a hint of dry olive lichen. Every other terrain keeps the paint
// above. The page's terrain is fixed for the whole session, so the page address decides (same material for every detail level).
const SAV2_STONE = (() => { try { return new URLSearchParams(globalThis.location?.search || '').get('terrain') === 'island-savanna2'; } catch { return false; } })();
const PAINT = SAV2_STONE
  ? { l0: 'vec3(0.50,0.385,0.245)', l1: 'vec3(0.68,0.54,0.35)', s0: 'vec3(0.27,0.185,0.12)', s1: 'vec3(0.34,0.245,0.16)', lichen: 'vec3(0.42,0.39,0.19)', lichenShade: 'vec3(0.2,0.19,0.09)', lk: '0.2', foot: 'vec3(0.2,0.13,0.07)', footK: '0.45' }
  : { l0: 'vec3(0.36,0.35,0.33)', l1: 'vec3(0.54,0.51,0.45)', s0: 'vec3(0.24,0.29,0.40)', s1: 'vec3(0.33,0.37,0.46)', lichen: 'vec3(0.42,0.47,0.2)', lichenShade: 'vec3(0.12,0.24,0.16)', lk: '0.75', foot: 'vec3(0.05,0.16,0.06)', footK: '0.8' };

let material = null;
export function paintedStoneMaterial() {
  if (material) return material;
  material = new THREE.MeshToonMaterial({ gradientMap: toonGradient() });
  material.name = 'painted_valley_stone';
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, CLOUD_SHADOW, { uPaintedSurfacePhase: PAINTED_SURFACE_PHASE });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStoneObj;varying vec3 vStoneWorld;varying vec3 vStoneUp;varying float vStoneFoot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 stoneM=modelMatrix;
      #ifdef USE_INSTANCING
      stoneM=modelMatrix*instanceMatrix;
      #endif
      vec4 stoneW=stoneM*vec4(transformed,1.0);
      vStoneWorld=stoneW.xyz;
      // paint coordinates ride with the stone (Painted valley: its own point times its size, shifted per stone)
      vStoneObj=transformed*length(stoneM[0].xyz)+stoneM[3].xyz*0.37;
      vStoneUp=normalize(mat3(stoneM)*objectNormal);
      // metres above the grass: the tree data sinks a stone 0.42 m (tree-data.js), its base sits 0.25 under its origin
      vStoneFoot=stoneW.y-stoneM[3].y-0.42;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPaintedSurfacePhase;varying vec3 vStoneObj;varying vec3 vStoneWorld;varying vec3 vStoneUp;varying float vStoneFoot;\n' + STONE_GLSL + CLOUD_SHADOW_GLSL)
      .replace('#include <lights_toon_fragment>', `
      {
        float n1=vgStoneNoise(vStoneObj*1.3);
        float n2=vgStoneNoise(vStoneObj.zxy*3.6+7.0);
        float lit=1.0;
        #if NUM_DIR_LIGHTS > 0
        lit=smoothstep(0.02,0.2,dot(normal,directionalLights[0].direction)+(n1-0.5)*0.28);
        #endif
        // painted dabs: the noise is cut into flat patches with a soft edge, not a smooth blur
        float d1=smoothstep(0.42,0.58,n1), d2=smoothstep(0.44,0.56,n2);
        // two paints: warm light grey in the sun, a slate blue-grey in shade (lifted and bluer: in Painted valley the
        // blue sky lights the shade side, the game's sky light is weaker)
        vec3 light=mix(${PAINT.l0},${PAINT.l1},d2*0.6+d1*0.4);
        vec3 shade=mix(${PAINT.s0},${PAINT.s1},d2)*1.5;
        // lichen where it looks at the sky
        float lichen=smoothstep(0.44,0.52,normalize(vStoneUp).y*0.45+n1*0.7);
        light=mix(light,${PAINT.lichen},lichen*${PAINT.lk});
        shade=mix(shade,${PAINT.lichenShade}*1.5,lichen*${PAINT.lk});
        if (uPaintedSurfacePhase > 0.5 && uPaintedSurfacePhase < 1.5) {
          // Savanna 2 dusk (Savanna Parallax 3D sunset): no pale grey, blue shade or green lichen; warm brown-maroon rock
          // with an orange sunlit face
          float dl = dot(light, vec3(0.3333));
          light = mix(vec3(0.34, 0.13, 0.07), vec3(0.74, 0.32, 0.10), clamp(dl * 1.6, 0.0, 1.0));
          shade = vec3(0.16, 0.055, 0.04) * (0.8 + 0.5 * d2);
        }
        ${SAV2_STONE ? `if (uPaintedSurfacePhase > 1.5) {
          // Savanna 2 night (Savanna Parallax 3D night: rocks are blue-violet): periwinkle on the moonlit face, a deeper
          // blue-violet in shade, no tan or olive lichen
          float nl = dot(light, vec3(0.3333));
          light = mix(vec3(0.14, 0.16, 0.50), vec3(0.22, 0.25, 0.70), clamp(nl * 1.6, 0.0, 1.0));
          shade = vec3(0.07, 0.08, 0.32) * (0.85 + 0.4 * d2);
        }` : ''}
        vec3 paint=mix(shade,light,lit);
        #ifdef USE_INSTANCING_COLOR
        // each stone a little warmer or cooler (the land's own stone tints)
        paint*=mix(vec3(1.0),vColor.rgb/max(0.05,dot(vColor.rgb,vec3(0.3333))),0.5);
        #endif
        // it stands in grass: its foot is dark green
        float foot=1.0-smoothstep(0.0,0.45,vStoneFoot);
        paint=mix(paint,uPaintedSurfacePhase > 0.5 && uPaintedSurfacePhase < 1.5 ? vec3(0.06,0.02,0.012) : ${SAV2_STONE ? 'uPaintedSurfacePhase > 1.5 ? vec3(0.045,0.06,0.03) :' : ''} ${PAINT.foot},foot*${PAINT.footK});
        diffuseColor.rgb=paint*vgCloudShade(vStoneWorld.xz);
      }
      #include <lights_toon_fragment>`);
  };
  material.customProgramCacheKey = () => 'painted-valley-stone-v4' + (SAV2_STONE ? '-sav2' : '');
  return material;
}
