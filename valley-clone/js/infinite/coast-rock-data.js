// Shared exposed limestone blocks: geometry and the water depth map use the SAME
// triangulated surface. Fixed cells keep rocks stable across chunk detail changes.
import { hash } from '../rng.js';
import { COAST_ROCK_SHAPES } from './coast-shapes.js';
import { coastBandRecords } from './coast-band-data.js';
export { COAST_ROCK_SHAPES };
export const ROCK_CELL = 18;
const unit = (...a) => hash(...a) / 4294967296;

// pad includes rocks owned by adjacent chunks when stamping the water map.
export function coastRockRecords(land, x0, z0, size, pad = 0) {
  if (!land.macro || !['endless','island-sandbox','island-savanna','island-savanna2'].includes(land.mode)) return [];
  const M = land.macro, margin=pad>0?Math.max(pad,30):0, rocks = coastBandRecords(land,x0,z0,size,pad);
  for (let gz = Math.floor((z0-margin)/ROCK_CELL); gz <= Math.floor((z0+size+margin)/ROCK_CELL); gz++)
    for (let gx = Math.floor((x0-margin)/ROCK_CELL); gx <= Math.floor((x0+size+margin)/ROCK_CELL); gx++) {
      const hv = hash(gx, gz, land.seed, 'coast-block');
      if (unit(hv, 0) > 0.42) continue;
      const x = (gx + 0.2 + unit(hv, 1) * 0.6) * ROCK_CELL, z = (gz + 0.2 + unit(hv, 2) * 0.6) * ROCK_CELL;
      if (x < x0-margin || x >= x0+size+margin || z < z0-margin || z >= z0+size+margin) continue;
      const h = M.getBroadElevation(x, z), d = M._cd, r = M._cr;
      if (d < -30 || d > -3 || h < -4 || h > -.05 || r < 0.2 || unit(hv, 3) > r * 0.9) continue;
      // Keep settlement pads, river mouths and lake surfaces free of sea boulders.
      if (land.cover(x, z) > 0 || Math.abs(land.height(x, z) - h) > 1.2) continue;
      const sx = 4.0 + unit(hv, 4) * 3.0, sz = sx * (.65 + unit(hv,5)*.25);
      const y=h-.45, sy=Math.max(3.5+unit(hv,6)*2.5,1.5-y);
      if (y + sy < -1.2) continue;
      rocks.push({x,z,y,sx,sy,sz,rot:unit(hv,7)*Math.PI*2,shape:[2,3,5][hv%3],tint:.96+unit(hv,8)*.06,band:false});
    }
  return rocks;
}

// Highest intersection with the actual triangular block, not a circular proxy.
export function coastRockHeight(rock, x, z) {
  const c = Math.cos(rock.rot), s = Math.sin(rock.rot), dx = x-rock.x, dz = z-rock.z;
  const u = (c*dx-s*dz)/rock.sx, v = (s*dx+c*dz)/rock.sz;
  if (Math.abs(u)>1.2 || Math.abs(v)>1.2) return -Infinity;
  const {pos,idx,bins} = COAST_ROCK_SHAPES[rock.shape];
  if(Math.abs(u)>1||Math.abs(v)>1)return -Infinity;
  const binX=Math.min(15,Math.floor((u+1)*8)),binZ=Math.min(15,Math.floor((v+1)*8));
  let height = -Infinity;
  for (const t of bins[binZ*16+binX]) {
    const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;
    const ax=pos[a],az=pos[a+2],bx=pos[b],bz=pos[b+2],cx=pos[c],cz=pos[c+2];
    const det=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
    if (Math.abs(det)<1e-9) continue;
    const A=((bz-cz)*(u-cx)+(cx-bx)*(v-cz))/det, B=((cz-az)*(u-cx)+(ax-cx)*(v-cz))/det;
    if(A>=-1e-6 && B>=-1e-6 && A+B<=1.000001) height=Math.max(height,rock.y+rock.sy*(A*pos[a+1]+B*pos[b+1]+(1-A-B)*pos[c+1]));
  }
  return height;
}
