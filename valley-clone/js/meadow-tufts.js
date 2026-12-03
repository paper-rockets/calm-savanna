// Sparse accents around already placed trees, merged into props rather than individual objects.
import { makeRng, hash } from './rng.js';
import { shade } from './builder.js';
export function buildMeadowTufts(B,L,terrain,SEAS,season) {
  if(SEAS.snow || season==='winter') return 0;
  const keep={rng:B.rng,mat:B.mat,ao:B.ao}; let clumps=0;
  try {
    B.mat=0;
    for(const t of (L.trees||[]).slice(0,64)) {
      if(['bush','bushf','palm','banana'].includes(t.kind)) continue;
      const rng=makeRng(hash(L.seed,'meadow-tuft',t.x,t.z)); B.rng=rng;
      for(let k=0;k<3;k++) {
        const a=rng()*Math.PI*2,r=1.1+rng()*0.65;
        const x=t.x+Math.cos(a)*r,z=t.z+Math.sin(a)*r,y=terrain.sample(x,z);
        if(!Number.isFinite(y) || Math.abs(y-t.y)>1.5 || Math.abs(x)>L.E-1 || Math.abs(z)>L.E-1) continue;
        B.push(x,y+0.02,z,a); B.ao=y;
        for(let i=0;i<4;i++) {
          const bx=(i-1.5)*0.09,h=0.2+rng()*0.22,lean=(rng()-0.5)*0.25;
          B.tri([bx-0.055,0,0],[bx+0.055,0,0],[bx+lean,h,0],shade(SEAS.grassDark,1.0+i*0.08));
        }
        B.pop();clumps++;
      }
    }
  } finally {B.rng=keep.rng;B.mat=keep.mat;B.ao=keep.ao;}
  return clumps;
}
