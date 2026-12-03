import { makeLand } from '../land.js';
import { coastRockRecords, coastRockHeight } from '../coast-rock-data.js';
import { bakeTerrain } from './worker-bake.js';
let land;
onmessage = ({data:m}) => {
  try {
    if(m.type==='init'){land=makeLand(m.seed,m.mode,m.continentData);land.use?.setTune(m.tune);return;}
    const {size,res,cx,cz,level}=m, step=size/res;
    const heights=new Float32Array(res*res);
    for(let j=0;j<res;j++)for(let i=0;i<res;i++)heights[j*res+i]=(step>=64&&land.macro?land.macro.getBroadElevation(cx-size/2+(i+.5)*step,cz-size/2+(j+.5)*step):land.height(cx-size/2+(i+.5)*step,cz-size/2+(j+.5)*step))-level;
    if(step<=16)for(const rock of coastRockRecords(land,cx-size/2,cz-size/2,size,24)){
      const r=Math.max(rock.sx,rock.sz)*1.3;
      const i0=Math.max(0,Math.floor((rock.x-r-cx+size/2)/step)),i1=Math.min(res-1,Math.ceil((rock.x+r-cx+size/2)/step));
      const j0=Math.max(0,Math.floor((rock.z-r-cz+size/2)/step)),j1=Math.min(res-1,Math.ceil((rock.z+r-cz+size/2)/step));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)heights[j*res+i]=Math.max(heights[j*res+i],coastRockHeight(rock,cx-size/2+(i+.5)*step,cz-size/2+(j+.5)*step)-level);
    }
    const bake=bakeTerrain({size,res,heightAt:(x,z)=>heights[Math.min(res-1,Math.max(0,Math.floor((z+size/2)/step)))*res+Math.min(res-1,Math.max(0,Math.floor((x+size/2)/step)))]});
    const bytes=bake.tex.image.data;bake.tex.dispose();
    postMessage({...m,bytes,data:bake.data,ms:bake.ms},[bytes.buffer,bake.data.buffer]);
  }catch(error){postMessage({version:m.version,error:String(error)});}
};
