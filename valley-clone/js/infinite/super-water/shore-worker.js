// Seabed samples for surf are generated off the UI thread.
import { makeLand } from '../land.js';
import { coastRockRecords, coastRockHeight } from '../coast-rock-data.js';
import { shoreSegments } from './shore-segments.js';
import { shoreField, shoreSurface } from './shore-field.js';
let land;
// Positive [0,1] half floats preserve centimetre-scale depth around sea level.
const half = v => {
  if(v<2**-14)return Math.round(v*2**24);
  const e=Math.floor(Math.log2(v));
  return (e+15)*1024+Math.round((v/2**e-1)*1024);
};
onmessage = ({data:m}) => {
  if(m.type === 'init') { land=makeLand(m.seed,m.mode,m.continentData); land.use?.setTune(m.tune); return; }
  const bytes=new Uint16Array(m.n*m.n*4),heights=new Float32Array(m.n*m.n);
  for(let j=0;j<m.n;j++) for(let i=0;i<m.n;i++) {
    const h=land.height(m.x+(i+0.5)*m.step,m.z+(j+0.5)*m.step)-m.level;
    heights[j*m.n+i]=h;
  }
  // Stamp the same block triangles that are visible in the scene. Work stays in
  // this worker; no per-frame terrain queries or particle system are required.
  for(const rock of m.step <= 8 ? coastRockRecords(land,m.x,m.z,m.n*m.step,12) : []) {
    const radius=Math.max(rock.sx,rock.sz)*1.25;
    const i0=Math.max(0,Math.floor((rock.x-radius-m.x)/m.step)),i1=Math.min(m.n-1,Math.ceil((rock.x+radius-m.x)/m.step));
    const j0=Math.max(0,Math.floor((rock.z-radius-m.z)/m.step)),j1=Math.min(m.n-1,Math.ceil((rock.z+radius-m.z)/m.step));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++) {
      const h=coastRockHeight(rock,m.x+(i+.5)*m.step,m.z+(j+.5)*m.step)-m.level;
      if(h!==-Infinity){
        heights[j*m.n+i]=Math.max(heights[j*m.n+i],h);
      }
    }
  }
  const field=shoreField(heights,m.n,m.step);
  const flow=m.step===2?new Uint16Array(m.n*m.n*4):null;
  for(let k=0;k<heights.length;k++){
    bytes[k*4]=half(Math.max(0,Math.min(1,(heights[k]+32)/64)));
    bytes[k*4+1]=half((field.distance[k]+64)/128);
    bytes[k*4+2]=field.wet[k]?half(1):0;
    bytes[k*4+3]=half(1);
    if(flow){flow[k*4]=half(field.normals[k*2]*.5+.5);flow[k*4+1]=half(field.normals[k*2+1]*.5+.5);flow[k*4+2]=half(1);flow[k*4+3]=half(1);}
  }
  const segments=m.step===2?shoreSegments(heights,m.n,m.step,m.x,m.z,(x,z)=>{
    const i=Math.max(0,Math.min(m.n-2,Math.floor((x-m.x)/m.step-.5))),j=Math.max(0,Math.min(m.n-2,Math.floor((z-m.z)/m.step-.5))),k=j*m.n+i;
    return (field.wet[k]||field.wet[k+1]||field.wet[k+m.n]||field.wet[k+m.n+1])&&(!land.macro||Math.abs(land.macro.coastAt(x,z))<85);
  }):null;
  const surface=m.step===2?shoreSurface(field.distance,m.n,m.step,m.x,m.z):null;
  const transfers=[bytes.buffer];if(flow)transfers.push(flow.buffer);if(segments)transfers.push(segments.buffer);if(surface)transfers.push(surface.pos.buffer,surface.idx.buffer);
  postMessage({...m,bytes,flow,segments,surface},transfers);
};
