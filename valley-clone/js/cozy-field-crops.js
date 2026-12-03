import { fieldAt } from './cozy-fields.js';
import { shade, P } from './builder.js';
const COLOURS={wheat:'#dbc16f',barley:'#b9c78b',greens:'#74995a',sunflower:'#cab14c',lavender:'#a090b2',vineyard:'#759455',rice:'#82a865',tulips:'#c49c8f'};
export function buildPatchCrop(B,f,terrain,season,rng){
  if(!f.pts||season==='winter'||!COLOURS[f.crop])return false;
  const height=f.crop==='sunflower'?.9:season==='spring'?.22:f.crop==='lavender'?.35:.52;
  const nx=Math.min(24,Math.max(2,Math.ceil(f.o.hw*2/2.4))),nz=Math.min(24,Math.max(2,Math.ceil(f.o.hd*2/2.4)));
  const grid=[];for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const [x,z]=fieldAt(f,i/nx,j/nz);grid.push([x,terrain.sample(x,z)+height*(.95+Math.sin(x*.8+z*.6)*.035),z]);}
  const at=(i,j)=>grid[j*(nx+1)+i],base=COLOURS[f.crop];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const col=shade(base,(f.tint||1)*(j%2?.97:1.04));B.quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),col,'solid',false);}
  const edge=(a,b)=>{const ag=[a[0],terrain.sample(a[0],a[2])-.08,a[2]],bg=[b[0],terrain.sample(b[0],b[2])-.08,b[2]];B.quad(a,b,bg,ag,shade(base,.83),'solid',true);};
  for(let i=0;i<nx;i++){edge(at(i+1,0),at(i,0));edge(at(i,nz),at(i+1,nz));}for(let j=0;j<nz;j++){edge(at(0,j),at(0,j+1));edge(at(nx,j+1),at(nx,j));}
  if(['greens','lavender','vineyard','sunflower'].includes(f.crop)){
    // Quiet rounded crop accents, bounded and merged with the existing fields.
    const n=Math.min(72,Math.floor(f.o.hw*f.o.hd/10));for(let k=0;k<n;k++){const [x,z]=fieldAt(f,rng.range(.06,.94),rng.range(.06,.94));B.sphere(x,terrain.sample(x,z)+height,z,.24,.12,.22,shade(base,rng.range(.9,1.06)),{proto:P.sph0});}
  }return true;
}
