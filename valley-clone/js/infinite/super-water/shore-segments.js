// Trace sea-level contours through the sampled seabed (including the real rock
// triangles). One record per segment: endpoints, two shared seaward normals and local slope.
export function shoreSegments(heights,n,step,x0,z0,accept=()=>true){
 const out=[],joins=new Map();
 const join=(x,z,gx,gz)=>{const key=`${Math.round(x*10000)},${Math.round(z*10000)}`;let p=joins.get(key);if(!p){p=[0,0];joins.set(key,p);}p[0]-=gx;p[1]-=gz;return key;};
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
  const a=heights[j*n+i],b=heights[j*n+i+1],c=heights[(j+1)*n+i+1],d=heights[(j+1)*n+i];
  if(Math.min(a,b,c,d)>0 || Math.max(a,b,c,d)<0)continue;
  const corners=[[0,0,a],[1,0,b],[1,1,c],[0,1,d]],hits=[];
  for(let e=0;e<4;e++){
   const p=corners[e],q=corners[(e+1)%4];if((p[2]>0)===(q[2]>0))continue;
   const t=p[2]/(p[2]-q[2]);hits.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,e]);
  }
  // Ambiguous saddle: pair edges around the positive corners, avoiding bridges.
  if(hits.length===4 && (a>0)!==((a+b+c+d)>0))hits.push(hits.shift());
  for(let k=0;k+1<hits.length;k+=2){
   const p=hits[k],q=hits[k+1];
   const ax=x0+(i+.5+p[0])*step,az=z0+(j+.5+p[1])*step,bx=x0+(i+.5+q[0])*step,bz=z0+(j+.5+q[1])*step;
   if(Math.hypot(bx-ax,bz-az)<.08 || !accept((ax+bx)*.5,(az+bz)*.5))continue;
   const gx=((b-a)+(c-d))/(2*step),gz=((d-a)+(c-b))/(2*step),slope=Math.hypot(gx,gz);
   if(slope<.02)continue;
   out.push({ax,az,bx,bz,a:join(ax,az,gx,gz),b:join(bx,bz,gx,gz),slope});
  }
 }
 // Identical endpoint normals keep adjacent ribbons connected even around
 // curved boulders. Separate cell normals opened rectangular gaps in the surf.
 const result=[];
 for(const s of out){const a=joins.get(s.a),b=joins.get(s.b),al=Math.hypot(...a),bl=Math.hypot(...b);if(al<1e-6||bl<1e-6)continue;result.push(s.ax,s.az,s.bx,s.bz,a[0]/al,a[1]/al,b[0]/bl,b[1]/bl,s.slope);}
 return new Float32Array(result);
}
