// Shared prepared Tripo surfaces: scene and existing shore-depth worker use the same triangles.
import shape0 from './coast-shape-0.js';
import shape1 from './coast-shape-1.js';
import shape2 from './coast-shape-2.js';
import shape3 from './coast-shape-3.js';
import shape4 from './coast-shape-4.js';
import shape5 from './coast-shape-5.js';
const types={Float32Array,Uint16Array};
export const COAST_ROCK_SHAPES=[shape0,shape1,shape2,shape3,shape4,shape5].map(record=>{
  const buffer=Uint8Array.from(atob(record.data),c=>c.charCodeAt(0)).buffer;
  const shape=Object.fromEntries(Object.entries(record.description).map(([key,d])=>[key,new types[d.type](buffer,d.offset,d.length)]));
  // Projected triangle bins keep depth sampling cheap, including overhangs.
  const N=16,bins=Array.from({length:N*N},()=>[]),{pos,idx}=shape;
  const cell=v=>Math.max(0,Math.min(N-1,Math.floor((v+1)*N/2)));
  for(let t=0;t<idx.length;t+=3){const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;
    const x0=cell(Math.min(pos[a],pos[b],pos[c])),x1=cell(Math.max(pos[a],pos[b],pos[c]));
    const z0=cell(Math.min(pos[a+2],pos[b+2],pos[c+2])),z1=cell(Math.max(pos[a+2],pos[b+2],pos[c+2]));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)bins[z*N+x].push(t);
  }
  return {...shape,bins};
});
