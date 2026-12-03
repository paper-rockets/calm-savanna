import { finishSteps } from './build-steps.js';
// Small garden accents, merged into the existing props mesh. Their own dice never alter houses.
import { P, shade } from './builder.js';
import { toWorld } from './geom.js';
import { makeRng, hash } from './rng.js';
import { leafClump } from './leaf-clump.js';

export function buildGardenDetails(B, L, terrain, SEAS, season) {
  return finishSteps(buildGardenDetailsSteps(B, L, terrain, SEAS, season));
}
export function* buildGardenDetailsSteps(B, L, terrain, SEAS, season) {
  if (season === 'winter') return 0;
  const keep = { rng: B.rng, mat: B.mat, ao: B.ao };
  let clusters = 0;
  try {
    for (const garden of L.gardens) {
      if (clusters >= 96 || garden.o.hw < 1.4 || garden.o.hd < 1.4) continue;
      const rng = makeRng(hash(L.seed, 'cozy-garden', garden.owner, Math.round(garden.o.x), Math.round(garden.o.z)));
      if (!['flowers','lawn','veg'].includes(garden.kind)) continue;
      B.rng = rng;
      const flowers = ['#f1b7b0', '#fff1cf', '#d9be7c', '#ad9bc7'];
      const accent = rng.pick(flowers);
      const count = garden.kind === 'flowers' ? 6 : garden.kind === 'lawn' ? 3 : 2;
      for (let c = 0; c < count && clusters < 96; c++) {
        // Back corners, inset from the fence; keep the front gate and crop rows clear.
        const lx = (2*c/(count-1)-1) * (garden.o.hw - 0.95);
        const lz = garden.o.hd - 0.95;
        const [x,z] = toWorld(garden.o,lx,lz), y = terrain.sample(x,z);
        if (!Number.isFinite(y)) continue;
        B.push(x,y,z,garden.o.rot);
        B.ao = y; B.mat = 6;
        const green = shade(SEAS.grassDark,0.85);
        // leafy shrubs, same rule as the village bushes and the big world's (js/leaf-clump.js)
        const seed = Math.round(x*5.7 + z*9.3) + c || 1;
        leafClump(B,-0.18,0.3,0,{rx:0.5,ry:0.33,rz:0.44,leaves:12,leaf:0.4,color:green,seed});
        leafClump(B,0.24,0.37,0.05,{rx:0.4,ry:0.36,rz:0.38,leaves:9,leaf:0.38,color:shade(green,1.12),seed:seed+7});
        B.mat = 0;
        for(let i=0;i<6;i++) {
          const a=rng()*Math.PI*2, r=0.3+rng()*0.3, h=0.35+rng()*0.28;
          const fx=Math.cos(a)*r,fz=Math.sin(a)*r;
          B.boxB(fx,0,fz,0.025,h,0.025,'#63834d');
          B.sphere(fx,h,fz,0.11,0.065,0.11,i%4===0?'#fff1d8':accent,{proto:P.sph0});
        }

        B.pop(); clusters++;
        yield;
      }
    }
  } finally { B.rng=keep.rng; B.mat=keep.mat; B.ao=keep.ao; }
  return clusters;
}
