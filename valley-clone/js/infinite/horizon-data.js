// Three nested grids: fine nearby relief, a middle band and a broad horizon.
// Half-size outer grids keep the vertex count below the former two full grids.
import { ROAD_LINEAR,ROAD_FAR_COVER } from './road-palette.js';
export function horizonData(land, N, step, cx, cz, onGeometry) {
  const outerStep = step * 16, ox = Math.floor(cx / outerStep) * outerStep, oz = Math.floor(cz / outerStep) * outerStep;
  const sizes = [N, N / 2, N / 2], cells = [step, step * 4, outerStep];
  const grids = sizes.map((n, i) => ({ N: n, cell: cells[i], half: n * cells[i] / 2, offset: 0, H: new Float32Array((n + 1) ** 2) }));
  let count = 0;
  for (const g of grids) { g.offset = count; count += (g.N + 1) ** 2; }
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), meadow = new Float32Array(count), rock = new Uint8Array(count);
  const sample = (g, x, z) => {
    const fx = Math.max(0, Math.min(g.N - 1e-6, (x + g.half) / g.cell)), fz = Math.max(0, Math.min(g.N - 1e-6, (z + g.half) / g.cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * (g.N + 1) + i, H = g.H;
    const a = H[k], b = H[k + 1], c = H[k + g.N + 1], d = H[k + g.N + 2];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  // Build coarse to fine. Blend several rows into the enclosing grid's actual
  // triangles, rather than abruptly replacing only the last row of a ridge.
  for (let lod = grids.length - 1; lod >= 0; lod--) {
    const g = grids[lod], n = g.N + 1, band = g.cell * 12;
    for (let j = 0; j <= g.N; j++) for (let i = 0; i <= g.N; i++) {
      const x = -g.half + i * g.cell, z = -g.half + j * g.cell;
      let h = land.natural(ox + x, oz + z);
      if (lod < grids.length - 1) {
        const t = Math.max(0, Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - (g.half - band)) / band));
        if (t > 0) h += (sample(grids[lod + 1], x, z) - h) * t * t * (3 - 2 * t);
      }
      g.H[j * n + i] = h;
    }
  }
  const indices = [];
  for (let lod = 0; lod < grids.length; lod++) {
    const g = grids[lod], n = g.N + 1, H = g.H, hole = lod ? grids[lod - 1].half : 0;
    for (let j = 0; j <= g.N; j++) for (let i = 0; i <= g.N; i++) {
      const k = j * n + i, x = ox - g.half + i * g.cell, z = oz - g.half + j * g.cell, h = H[k], at = (g.offset + k) * 3;
      const gx = (H[j * n + Math.min(g.N, i + 1)] - H[j * n + Math.max(0, i - 1)]) / ((i > 0 && i < g.N ? 2 : 1) * g.cell);
      const gz = (H[Math.min(g.N, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i]) / ((j > 0 && j < g.N ? 2 : 1) * g.cell), inv = 1 / Math.hypot(gx, 1, gz);
      pos.set([x, h, z], at); nor.set([-gx * inv, inv, -gz * inv], at);
      const s = land.macro ? land.macro.getSurface(x, z, h, Math.hypot(gx, gz)) : land.surface ? land.surface(x, z, h, Math.hypot(gx, gz)) : { r: .5, g: .7, b: .3 };
      land.use?.styleSurface(s, x, z, h);
      col.set([s.r, s.g, s.b], at);
      meadow[g.offset + k] = Math.max(0, 1 - (s.rock || 0) - (s.sand || 0)) * (1 - (s.crop || 0));
      rock[g.offset + k] = Math.round(Math.max(0, Math.min(1, s.rock || 0)) * 255);
    }
    for (let j = 0; j < g.N; j++) for (let i = 0; i < g.N; i++) {
      const x = -g.half + i * g.cell, z = -g.half + j * g.cell;
      if (lod && x >= -hole && x < hole && z >= -hole && z < hole) continue;
      const a = g.offset + j * n + i, b = a + 1, c = a + n, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const idx = new Uint32Array(indices), at = idx.length;
  onGeometry?.({ pos, nor, col, meadow, rock, idx });
  // GROUND ATLAS (aerial-look.js): an 8 km camera-following picture of fields, rivers and roads, drawn over the
  // coarse ground so field edges stay sharp and rivers/roads stay unbroken from high up. No terrain vertices added;
  // bounded at 4 MB. Premultiplied linear colour: rgb * cover, cover = how much of the texel the thing covers.
  const cropN=N<=128?512:1024,cropSpan=8192,cropStep=cropSpan/cropN;
  const cropX=ox-cropSpan/2,cropZ=oz-cropSpan/2,crops=new Uint8Array(cropN*cropN*4);
  if((land.mode==='endless'||land.fieldsNear)&&land.surface){
    const block=256/cropStep;
    const put=(i,j,r,g,b,a)=>{const k=(j*cropN+i)*4,o=crops[k+3]/255;    // paint over what is there
      const na=a+o*(1-a);if(na<=0)return;
      crops[k]=Math.round(255*(r*a+crops[k]/255*(1-a)));crops[k+1]=Math.round(255*(g*a+crops[k+1]/255*(1-a)));crops[k+2]=Math.round(255*(b*a+crops[k+2]/255*(1-a)));crops[k+3]=Math.round(255*na);};
    const RIVER=[.075,.27,.34],ROAD=ROAD_LINEAR,LAKE=[.09,.33,.45];
    for(let bj=0;bj<cropN;bj+=block)for(let bi=0;bi<cropN;bi+=block){
      const x0=cropX+bi*cropStep,z0=cropZ+bj*cropStep,mx=x0+128,mz=z0+128;
      const valleyFarm = !!land.fieldsNear && [[0, 0], [-120, -120], [-120, 120], [120, -120], [120, 120]]
        .some(([dx, dz]) => land.fieldsNear(mx + dx, mz + dz));
      if (land.fieldsNear && !valleyFarm) continue;
      const farm = valleyFarm || land.stampsNearFarm(mx,mz)?.length;
      const river=valleyFarm ? null : land.rivers?.near(mx,mz,200), road=valleyFarm ? null : land.roads?.near(mx,mz,200);
      let lake=false;if(!valleyFarm&&land.lakeNear)for(let q=0;q<9&&!lake;q++)lake=!!land.lakeNear(x0+(q%3)*128,z0+Math.floor(q/3)*128);   // lake index reaches 25 m past every shore
      if(!farm&&!river&&!road&&!lake)continue;
      for(let j=bj;j<bj+block;j++)for(let i=bi;i<bi+block;i++){
        const x=cropX+(i+.5)*cropStep,z=cropZ+(j+.5)*cropStep;
        if(farm){
          const h=land.natural(x,z);
          if(h>=3.2&&h<=300){
            const slope=Math.hypot(land.natural(x+4,z)-h,land.natural(x,z+4)-h)/4;
            const s=land.surface(x,z,h,slope);
            if(s.crop){
              // seen from the air: a touch less saturated, and every field framed by its darker hedge/wall line
              const l=s.r*.2126+s.g*.7152+s.b*.0722,edge=.74+.26*Math.min(1,Math.max(0,((s.edgeD??9)-.5)/5));
              put(i,j,(s.r+(l-s.r)*.15)*edge,(s.g+(l-s.g)*.15)*edge,(s.b+(l-s.b)*.15)*edge,1);
            } else if (valleyFarm) {
              // Include the verges to cover crop colors that bleed past coarse terrain vertices.
              put(i,j,s.r,s.g,s.b,1);
            }
          }
        }
        // roads and rivers: cover = how much of this 8 m texel the band covers (so thin ones stay unbroken, just fainter)
        if(road){const rd=land.roads.near(x,z,14);if(rd){const a=Math.min(1,Math.max(0,(rd.w*.5+cropStep*.5-rd.d)/cropStep))*ROAD_FAR_COVER;if(a>0)put(i,j,ROAD[0],ROAD[1],ROAD[2],a);}}
        // lakes: the faraway ground does not dig lake beds or draw lake water, so paint the lake in (else lakes stop at the near land's edge)
        if(lake){const lk=land.lakeNear(x,z);if(lk){const a=Math.min(1,Math.max(0,(lk.lk.r-lk.d)/cropStep+.5));if(a>0)put(i,j,LAKE[0],LAKE[1],LAKE[2],a);}}
        if(river){const rv=land.rivers.near(x,z,24);if(rv){const a=Math.min(1,Math.max(0,(Math.max(rv.hw*1.3,5)+3-rv.d)/6));if(a>0)put(i,j,RIVER[0],RIVER[1],RIVER[2],a);}}
      }
    }
  }
  // height of the DRAWN far land at a world point (finest grid that has it), for the far woods (horizon-trees-data.js)
  const heightAt=(x,z)=>{const lx=x-ox,lz=z-oz;for(const g of grids)if(Math.abs(lx)<g.half-g.cell&&Math.abs(lz)<g.half-g.cell)return sample(g,lx,lz);return land.natural(x,z);};
  return {pos,nor,col,meadow,rock,idx:idx.slice(0,at),crops,cropN,cropRect:[cropX,cropZ,1/cropSpan,1/cropSpan],heightAt};
}
