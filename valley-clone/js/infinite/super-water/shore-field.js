// Ocean connectivity and distance to the actual zero-height contour. Pure worker
// code: waves use metres to shore rather than treating seabed depth as distance.
export function shoreField(heights,n,step){
 const size=n*n,wet=new Uint8Array(size),queue=new Int32Array(size);let head=0,tail=0;
 const seed=k=>{if(!wet[k]&&heights[k]<0){wet[k]=1;queue[tail++]=k;}};
 for(let i=0;i<n;i++){seed(i);seed((n-1)*n+i);seed(i*n);seed(i*n+n-1);}
 while(head<tail){const k=queue[head++],x=k%n;
  if(x>0)seed(k-1);if(x<n-1)seed(k+1);if(k>=n)seed(k-n);if(k<size-n)seed(k+n);
 }
 const sx=new Float32Array(size).fill(1e9),sz=new Float32Array(size).fill(1e9),d2=new Float32Array(size).fill(1e18);
 const put=(k,x,z)=>{const dx=k%n-x,dz=Math.floor(k/n)-z,d=dx*dx+dz*dz;if(d<d2[k]){d2[k]=d;sx[k]=x;sz[k]=z;}};
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=j*n+i;
  for(const q of [i<n-1?k+1:-1,j<n-1?k+n:-1]){
   if(q<0||wet[k]===wet[q])continue;
   const t=Math.max(0,Math.min(1,heights[k]/(heights[k]-heights[q])));
   const x=i+(q===k+1?t:0),z=j+(q===k+n?t:0);put(k,x,z);put(q,x,z);
  }
 }
 const take=(k,q)=>{if(q>=0&&q<size&&d2[q]<1e17)put(k,sx[q],sz[q]);};
 // Two bidirectional vector sweeps retain sub-cell contour positions, avoiding
 // the steps that a binary wet/dry distance transform introduces on a beach.
 for(let pass=0;pass<2;pass++){
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;if(i)take(k,k-1);if(j){take(k,k-n);if(i)take(k,k-n-1);if(i<n-1)take(k,k-n+1);}}
  for(let j=n-1;j>=0;j--)for(let i=n-1;i>=0;i--){const k=j*n+i;if(i<n-1)take(k,k+1);if(j<n-1){take(k,k+n);if(i)take(k,k+n-1);if(i<n-1)take(k,k+n+1);}}
 }
 const distance=new Float32Array(size);
 for(let k=0;k<size;k++)distance[k]=Math.min(64,Math.sqrt(d2[k])*step)*(wet[k]?1:-1);
 // Outward normal to the nearest actual shoreline. Bake it once so the
 // vertex shader never needs four extra seabed lookups per water vertex.
 const normals=new Float32Array(size*2);
 // A 6 m central difference suppresses nearest-contour sample changes and
 // points away from land on both sides of the zero contour.
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=j*n+i,left=j*n+Math.max(0,i-3),right=j*n+Math.min(n-1,i+3);
  const top=Math.max(0,j-3)*n+i,bottom=Math.min(n-1,j+3)*n+i;
  const dx=distance[right]-distance[left],dz=distance[bottom]-distance[top],d=Math.hypot(dx,dz);
  if(d>1e-5){normals[k*2]=dx/d;normals[k*2+1]=dz/d;}
 }
 return {wet,distance,normals};
}

// One continuous water surface near the coast, sampled at one metre. It shares
// the ocean material; there are no independently shaded offset contour ribbons.
export function shoreSurface(distance,n,step,x0,z0){
 const pos=[],idx=[],vertices=new Map(),sub=2,row=(n-1)*sub+1;
 const vertex=(i,j)=>{const key=j*row+i;let v=vertices.get(key);if(v!==undefined)return v;
  v=pos.length/3;vertices.set(key,v);pos.push(x0+(.5+i/sub)*step,0,z0+(.5+j/sub)*step);return v;};
 const cx=x0+n*step/2,cz=z0+n*step/2;
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
  const x=x0+(i+1)*step-cx,z=z0+(j+1)*step-cz;if(x*x+z*z>340*340)continue;
  const k=j*n+i,a=distance[k],b=distance[k+1],c=distance[k+n],d=distance[k+n+1];
  if(Math.min(a,b,c,d)>34||Math.max(a,b,c,d)<-8)continue;
  for(let v=0;v<sub;v++)for(let u=0;u<sub;u++){
   const x=i*sub+u,z=j*sub+v,A=vertex(x,z),B=vertex(x+1,z),C=vertex(x,z+1),D=vertex(x+1,z+1);
   idx.push(A,C,B,B,C,D);
  }
 }
 return {pos:new Float32Array(pos),idx:new Uint32Array(idx)};
}
