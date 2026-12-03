// Animal shapes (zebra, giraffe, bird, fish) at two levels: simple (far) and detailed (near).
// Each builder returns a Group facing +z. Moving parts sit in pivot Groups tagged userData {axis, kind};
// pivots may be nested (knee inside leg, head inside neck). bake() turns a builder result into coloured
// merged shapes for instancing; each pivot's matrix = parent matrix * translate(pos) * rotate(angle).
import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {toonGradient} from './toon.js';

const S=(r,w,h)=>new THREE.SphereGeometry(r,w,h);
const C=(rt,rb,h,s)=>new THREE.CylinderGeometry(rt,rb,h,s);
const B=(x,y,z)=>new THREE.BoxGeometry(x,y,z);
const K=(r,h,s)=>new THREE.ConeGeometry(r,h,s);
// pat: 0 plain, 1 zebra body stripes, 2 giraffe patches, 3 zebra leg/neck stripes
function part(parent,geo,col,pat,p=[0,0,0],r=[0,0,0],s=[1,1,1]){
  const m=new THREE.Mesh(geo);m.userData={col,pat};m.position.fromArray(p);m.rotation.set(r[0],r[1],r[2]);m.scale.fromArray(s);parent.add(m);return m}
function pivot(parent,p,axis,kind){const g=new THREE.Group();g.position.fromArray(p);g.userData={axis,kind};parent.add(g);return g}
const dirAt=(a,len)=>[0,Math.cos(a)*len,Math.sin(a)*len]; // point along a part tilted forward by a

// tail: a thin rod from the pivot, hanging down and back (tilt from straight down) or held up (up=true),
// with an optional tuft exactly at its tip
function tail(t,len,r,col,pat,tuftCol,tuftR,tilt=0.35,up=false){
  const dy=up?Math.cos(tilt):-Math.cos(tilt),dz=-Math.sin(tilt),th=Math.atan2(dz,dy);
  part(t,C(r*0.8,r,len,6),col,pat,[0,dy*len/2,dz*len/2],[th,0,0]);
  if(tuftCol!=null)part(t,S(1,8,6),tuftCol,0,[0,dy*len,dz*len],[th,0,0],[tuftR,tuftR*1.8,tuftR]);
}


// one smooth body: stations [z, centre y, half width, half height] joined by a Catmull-Rom curve, closed at both ends
function loft(st,d){
  const cap=(e,dir)=>{const k=Math.min(e[2],e[3])*0.8;return[0.55,0.85].map(f=>{const c=Math.sqrt(1-f*f);return[e[0]+dir*k*f,e[1],e[2]*c,e[3]*c]})};
  st=[...cap(st[0],-1).reverse(),...st,...cap(st[st.length-1],1)]; // rounded ends
  const rings=d?40:14,seg=d?22:8,pts=[st[0],...st,st[st.length-1]],at=(i,j)=>pts[Math.max(0,Math.min(pts.length-1,i))][j];
  const cr=(a,b,c,e,t)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-e)*t*t+(-a+3*b-3*c+e)*t*t*t);
  const ring=r=>{const f=r/(rings-1)*(st.length-1),i=Math.min(st.length-2,Math.floor(f)),t=f-i;
    return[0,1,2,3].map(j=>cr(at(i,j),at(i+1,j),at(i+2,j),at(i+3,j),t))};
  const pos=[],idx=[],n0=st[0],n1=st[st.length-1];
  pos.push(0,n0[1],n0[0]-Math.min(n0[2],n0[3])*0.15);
  for(let r=0;r<rings;r++){const[z,cy,rx,ry]=ring(r);for(let k=0;k<seg;k++){const a=k/seg*Math.PI*2;pos.push(Math.sin(a)*rx,cy+Math.cos(a)*ry,z)}}
  pos.push(0,n1[1],n1[0]+Math.min(n1[2],n1[3])*0.15);const last=1+rings*seg;
  for(let k=0;k<seg;k++){const k2=(k+1)%seg;idx.push(0,1+k,1+k2)}
  for(let r=0;r<rings-1;r++)for(let k=0;k<seg;k++){const k2=(k+1)%seg,a=1+r*seg+k,b=1+r*seg+k2,c=a+seg,e=b+seg;idx.push(a,c,b,b,c,e)}
  for(let k=0;k<seg;k++){const k2=(k+1)%seg,a=1+(rings-1)*seg;idx.push(last,a+k2,a+k)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2)); // unused, but every part needs the same attributes to merge
  g.setIndex(idx);g.computeVertexNormals();return g}

// curved tail: tapered pieces joined by round balls, each piece tilted a (0 = straight up, - = back, + = forward);
// pivots kind, then tail2, tail3, ... so the sandbox can wave each piece a little after the one before
function curveTail(g,at,kind,axis,segs,r,col,cs){
  let pv=pivot(g,at,axis,kind),rad=r;
  segs.forEach(([len,a],i)=>{const r2=rad*0.92;
    part(pv,S(rad,cs,6),col,0,[0,0,0]);part(pv,C(r2,rad,len,cs),col,0,[0,Math.cos(a)*len/2,Math.sin(a)*len/2],[a,0,0]);
    if(i<segs.length-1)pv=pivot(pv,[0,Math.cos(a)*len,Math.sin(a)*len],'x','tail'+(i+2));else part(pv,S(r2,cs,6),col,0,[0,Math.cos(a)*len,Math.sin(a)*len]);rad=r2});
}

function zebra(d){
  const g=new THREE.Group(),W=0xefe6ce,D=0x2a2624,sw=d?22:8,sh=d?16:6,cs=d?12:5;
  if(d){
    part(g,new THREE.CapsuleGeometry(0.41,0.95,8,20),W,1,[0,1.17,-0.02],[Math.PI/2,0,0],[0.88,1,1]); // one smooth body
  }else part(g,S(1,sw,sh),W,1,[0,1.17,0],[0,0,0],[0.36,0.42,0.95]);
  const n=pivot(g,[0,1.25,0.62],'x','neck'),na=0.55;
  part(n,C(0.16,0.26,0.75,cs),W,3,[0,0.3,0.15],[na,0,0]);
  if(d){
    part(n,B(0.05,0.8,0.15),W,3,[0,0.4,-0.02],[na,0,0]); // upright mane
    const h=pivot(n,[0,0.62,0.35],'x','head'),ha=2.0;
    part(h,S(0.15,14,10),W,1,[0,0.02,0.03]);                    // forehead
    part(h,C(0.085,0.14,0.5,cs),W,3,dirAt(ha,0.22),[ha,0,0]);   // face
    part(h,S(1,12,8),0x3a3532,0,dirAt(ha,0.45),[ha,0,0],[0.08,0.07,0.085]); // muzzle
    for(const s of[-1,1]){part(h,K(0.05,0.2,8),W,0,[s*0.08,0.18,-0.02],[0,0,-s*0.3]);
      part(h,S(0.026,8,6),D,0,[s*0.12,0.03,0.12])}
  }else part(n,C(0.08,0.15,0.6,cs),W,1,[0,0.6,0.5],[2.0,0,0]);
  for(const sx of[-1,1])for(const sz of[-1,1]){
    const front=sz>0,A=sx*sz>0?'A':'B';
    const l=pivot(g,[sx*0.2,front?1.0:1.05,sz*0.5],'x','leg'+A);
    if(d){
      part(l,S(front?0.11:0.15,cs,8),W,3,[0,0,0]);part(l,front?C(0.11,0.08,0.5,cs):C(0.15,0.09,0.55,cs),W,3,[0,front?-0.25:-0.27,0]);
      const k=pivot(l,[0,front?-0.5:-0.55,0],'x','knee'+A);part(k,S(front?0.075:0.085,cs,8),W,3,[0,0,0]);
      part(k,C(0.065,0.055,0.45,cs),W,3,[0,-0.225,0]);part(k,C(0.06,0.075,0.08,cs),D,0,[0,-0.47,0]);
    }else{part(l,C(0.09,0.06,1.0,cs),W,3,[0,-0.5,0]);part(l,C(0.06,0.07,0.08,cs),D,0,[0,-1.0,0])}
  }
  if(d){const t=pivot(g,[0,1.35,-0.85],'z','tail');
    tail(t,0.55,0.03,W,3,D,0.06,0.3)}
  return g;
}

function giraffe(d){
  const g=new THREE.Group(),Y=0xefe2c2,D=0x3a2a20,sw=d?22:8,sh=d?16:6,cs=d?12:5;
  if(d){
    part(g,S(1,sw,sh),Y,2,[0,2.45,0.35],[0,0,0],[0.45,0.6,0.5]);   // shoulders
    part(g,S(1,sw,sh),Y,2,[0,2.3,0],[-0.15,0,0],[0.4,0.5,0.6]);    // middle
    part(g,S(1,sw,sh),Y,2,[0,2.2,-0.45],[0,0,0],[0.38,0.45,0.45]); // rump
  }else part(g,S(1,sw,sh),Y,2,[0,2.3,0],[-0.15,0,0],[0.42,0.55,0.95]);
  const n=pivot(g,[0,2.75,0.6],'x','neck'),na=0.28;
  part(n,C(0.12,0.24,1.9,cs),Y,2,[0,0.9,0.25],[na,0,0]);
  if(d){
    part(n,B(0.04,1.8,0.07),0x8a5a2b,0,[0,0.95,0.09],[na,0,0]); // mane
    const h=pivot(n,[0,1.81,0.51],'x','head'),ha=1.75;
    part(h,S(0.12,14,10),Y,2,[0,0.02,0.02]);
    part(h,C(0.07,0.12,0.5,cs),Y,2,dirAt(ha,0.22),[ha,0,0]);
    part(h,S(0.085,12,8),0xd9b48a,0,dirAt(ha,0.47));
    for(const s of[-1,1]){
      part(h,C(0.02,0.026,0.17,6),D,0,[s*0.06,0.17,-0.02]);part(h,S(0.036,8,6),D,0,[s*0.06,0.26,-0.02]); // ossicones
      part(h,K(0.04,0.15,6),Y,0,[s*0.13,0.08,-0.04],[0,0,-s*1.3]);
      part(h,S(0.025,8,6),D,0,[s*0.1,0.03,0.12]);
    }
  }else part(n,C(0.06,0.12,0.55,cs),Y,2,[0,1.85,0.62],[1.75,0,0]);
  for(const sx of[-1,1])for(const sz of[-1,1]){
    const front=sz>0,A=sx>0?'A':'B'; // giraffes pace: both legs on one side move together
    const l=pivot(g,front?[sx*0.22,2.2,0.45]:[sx*0.2,2.05,-0.5],'x','leg'+A);
    if(d){
      part(l,S(front?0.12:0.16,cs,8),Y,2,[0,0,0]);part(l,front?C(0.12,0.08,1.1,cs):C(0.16,0.09,1.0,cs),Y,2,[0,front?-0.55:-0.5,0]);
      const k=pivot(l,[0,front?-1.1:-1.0,0],'x','knee'+A),len=front?1.05:0.98;part(k,S(front?0.075:0.085,cs,8),Y,2,[0,0,0]);
      part(k,C(0.065,0.055,len,cs),Y,2,[0,-len/2,0]);part(k,C(0.055,0.065,0.07,cs),D,0,[0,-len-0.03,0]);
    }else{const len=front?2.15:2.0;part(l,C(0.09,0.055,len,cs),Y,2,[0,-len/2,0])}
  }
  if(d){const t=pivot(g,[0,2.45,-0.85],'z','tail');
    tail(t,0.9,0.022,Y,0,D,0.05,0.2)}
  return g;
}

function bird(d){ // white stork, origin at the body centre; wings bend at shoulder and wrist
  const g=new THREE.Group(),W=0xefe6ce,D=0x2a2624,O=0xc9794f,H=Math.PI/2;
  part(g,S(1,d?16:6,d?12:4),W,0,[0,0,0],[0,0,0],[0.11,0.11,0.26]);
  if(d){
    part(g,K(0.09,0.22,10),W,0,[0,0,-0.3],[-H,0,0]);                 // tapered rear
    part(g,C(0.035,0.055,0.32,8),W,0,[0,0.03,0.36],[H,0,0]);         // neck
    part(g,S(0.06,12,10),W,0,[0,0.04,0.54]);
    part(g,K(0.024,0.24,8),O,0,[0,0.03,0.69],[H,0,0]);               // beak
    part(g,S(1,10,6),W,0,[0,0.01,-0.42],[0,0,0],[0.1,0.015,0.1]);    // tail fan
    for(const s of[-1,1]){part(g,S(0.012,6,4),D,0,[s*0.045,0.06,0.56]);
      part(g,C(0.012,0.012,0.45,5),O,0,[s*0.035,-0.03,-0.48],[H,0,0])} // trailing legs
  }else{part(g,B(0.16,0.015,0.16),W,0,[0,0,-0.32]);part(g,C(0.035,0.05,0.3,5),W,0,[0,0.03,0.36],[Math.PI/2,0,0]);part(g,S(0.065,6,4),W,0,[0,0.04,0.54]);part(g,K(0.026,0.24,4),O,0,[0,0.03,0.69],[Math.PI/2,0,0])}
  // each wing = flat stork-wing outlines (white front, black flight feathers, finger feathers at the tip), bending at the wrist
  const wing=(pts,s)=>{const sh=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x*s,y)));
    const geo=new THREE.ExtrudeGeometry(sh,{depth:0.018,bevelEnabled:false,curveSegments:2});geo.translate(0,0,-0.009);return geo};
  const IW=[[0,0.1],[0.3,0.1],[0.56,0.07],[0.56,-0.03],[0,-0.03]];
  const IB=[[0,-0.03],[0.56,-0.03],[0.56,-0.14],[0.3,-0.17],[0,-0.13]];
  const OW=[[0,0.07],[0.18,0.06],[0.27,0.0],[0,-0.03]];
  const OB=[[0,-0.03],[0.27,0.0],[0.42,0.02],[0.62,-0.02],[0.54,-0.045],[0.61,-0.07],[0.52,-0.09],[0.57,-0.12],[0.45,-0.125],[0.3,-0.15],[0,-0.14]];
  for(const s of[-1,1]){
    const w=pivot(g,[s*0.08,0.03,0.02],'z',s<0?'wingL':'wingR'),k=pivot(w,[s*0.55,0,0],'z',s<0?'wingL2':'wingR2');
    part(w,wing(IW,s),W,0,[0,0,0],[Math.PI/2,0,0]);part(w,wing(IB,s),D,0,[0,-0.002,0],[Math.PI/2,0,0]);
    part(k,wing(OW,s),W,0,[0,0.002,0],[Math.PI/2,0,0]);part(k,wing(OB,s),D,0,[0,0,0],[Math.PI/2,0,0]);
  }
  return g;
}

function fish(d){ // origin at the body centre
  const g=new THREE.Group(),O=0xd89a64;
  part(g,S(1,d?14:6,d?10:4),O,0,[0,0,0],[0,0,0],[0.06,0.1,0.24]);
  if(d){part(g,K(0.06,0.14,4),O,0,[0,0.11,-0.02],[0,0,0],[0.15,1,1]);
    for(const s of[-1,1])part(g,S(0.018,8,6),0x111111,0,[s*0.045,0.03,0.15])}
  const t=pivot(g,[0,0,-0.2],'y','fin');
  part(t,K(0.09,0.16,d?6:3),O,0,[0,0,-0.08],[Math.PI/2,0,0],[0.2,1,1]);
  return g;
}

function legs4(g,d,col,hoof,pat,fy,hy,x,zf,zh,up,lo,r,cs,pairBySide=false,paw=false){ // paw: cats/dogs get round paws with toes in the hoof colour // four legs with knees (detailed) or one piece (simple)
  for(const sx of[-1,1])for(const sz of[-1,1]){
    const front=sz>0,A=(pairBySide?sx>0:sx*sz>0)?'A':'B';
    const l=pivot(g,[sx*x,front?fy:hy,sz*(front?zf:zh)],'x','leg'+A);
    if(d){part(l,S(r*1.05,cs,8),col,pat,[0,0,0]);part(l,C(r,r*0.78,up,cs),col,pat,[0,-up/2,0]);
      part(l,S(1,cs,8),col,pat,[0,-up*0.1,front?0:-r*0.2],[0,0,0],[r*1.3,up*0.42,r*(front?1.5:1.9)]); 
      const k=pivot(l,[0,-up,0],'x','knee'+A);part(k,S(r*0.78,cs,8),col,pat,[0,0,0]); // (above: shoulder / thigh muscle)
      part(k,C(r*0.78,r*0.64,lo,cs),col,pat,[0,-lo/2,0]); // same width either side of the joint: no step at the knee
      if(paw){part(k,S(1,cs,8),hoof,0,[0,-lo-0.005,r*0.3],[0,0,0],[r*0.95,r*0.6,r*1.25]); // round paw
        for(const tx of[-1,0,1])part(k,S(1,8,6),hoof,0,[tx*r*0.5,-lo-0.01,r*(1.15-Math.abs(tx)*0.15)],[0,0,0],[r*0.32,r*0.36,r*0.36]).userData.noLine=true} // toes
      else part(k,C(r*0.64,r*0.75,0.07,cs),hoof,0,[0,-lo-0.02,0])}
    else{const len=up+lo;part(l,C(r*0.85,r*0.65,len,cs),col,pat,[0,-len/2,0]);part(l,C(r*0.62,r*0.75,0.07,cs),hoof,0,[0,-len-0.02,0])}
  }
}


// Three adult prototypes. Cross-section surfaces supply anatomy without bead joints.
// All existing gait/pivot kinds, exports and species indices stay intact.
function animalLoft(st,rings,sides){
  if(st[0][0]>st.at(-1)[0])st=st.slice().reverse(); // fixed winding for upward necks and tails
  const cap=(e,sg)=>[.65,.92].map(f=>[e[0]+sg*Math.min(e[2],e[3])*.65*f,e[1],e[2]*Math.sqrt(1-f*f),e[3]*Math.sqrt(1-f*f)]);
  st=[...cap(st[0],-1).reverse(),...st,...cap(st.at(-1),1)];
  const pts=[st[0],...st,st.at(-1)],pos=[0,st[0][1],st[0][0]-.005],idx=[];
  const cr=(a,b,c,e,t)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-e)*t*t+(-a+3*b-3*c+e)*t*t*t);
  for(let r=0;r<rings;r++){const f=r/(rings-1)*(st.length-1),i=Math.min(st.length-2,Math.floor(f)),t=f-i;
    const v=[0,1,2,3].map(j=>cr(pts[i][j],pts[i+1][j],pts[i+2][j],pts[i+3][j],t));
    for(let k=0;k<sides;k++){const a=k/sides*Math.PI*2;pos.push(Math.sin(a)*Math.max(.0001,v[2]),v[1]+Math.cos(a)*Math.max(.0001,v[3]),v[0])}}
  const last=pos.length/3;pos.push(0,st.at(-1)[1],st.at(-1)[0]+.005);
  for(let k=0;k<sides;k++)idx.push(0,1+k,1+(k+1)%sides);
  for(let r=0;r<rings-1;r++)for(let k=0;k<sides;k++){const a=1+r*sides+k,b=1+r*sides+(k+1)%sides,c=a+sides,e=b+sides;idx.push(a,c,b,b,c,e)}
  for(let k=0;k<sides;k++)idx.push(last,1+(rings-1)*sides+(k+1)%sides,1+(rings-1)*sides+k);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
const animalLimb=(st,rings,sides)=>animalLoft(st,rings,sides).rotateX(Math.PI/2);
function animalEye(g,d,at,out,r){
  const n=new THREE.Vector3(...out).normalize(),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),n);
  const e=part(g,S(1,d?8:4,d?5:2),0x28221e,0,at,[0,0,0],[r*.85,r,r*.42]);e.quaternion.copy(q);e.userData.noLine=true;
  if(d){const p=new THREE.Vector3(...at).addScaledVector(n,r*.36);p.y+=r*.3;part(g,S(r*.22,5,3),0xfff7df,0,p.toArray()).userData.noLine=true}
}
function animalFoot(parent,d,at,scale,col,cow){
  const geo=S(1,d?8:4,d?4:2),a=geo.attributes.position;
  for(let i=0;i<a.count;i++)a.setY(i,Math.max(cow?-.62:-.7,a.getY(i)));geo.computeVertexNormals();
  part(parent,geo,col,0,at,[0,0,0],scale);
  if(d)for(const x of(cow?[0]:[-.015,.015]))part(parent,B(cow?.008:.004,.025,.018),cow?0x201c19:0xac7955,0,[at[0]+x,at[1]-.018,at[2]+scale[2]*.94]).userData.noLine=true;
}
function trialLegs(g,d,col,foot,cow){
  for(const sx of[-1,1])for(const front of[false,true]){
    const A=sx*(front?1:-1)>0?'A':'B',height=cow?(front?1.20:1.24):(front?.475:.485),z=cow?(front?.59:-.67):(front?.21:-.25);
    const l=pivot(g,[sx*(cow?.25:.078),height,z],'x','leg'+A),up=cow?(front?.59:.65):(front?.255:.24),kz=cow?(front?.02:-.055):(front?-.025:-.045),th=cow?.115:.055;
    const st=front?[[-.12,0,th*1.24,th*1.48],[.04,-.01,th,th*1.20],[up*.43,-th*.36,th*.77,th*.82],[up,kz,th*.52,th*.61]]:
      [[-.10,0,th*1.38,th*1.85],[.08,th*.10,th*1.24,th*1.60],[up*.46,th*1.16,th*.82,th*1.12],[up,kz,th*.53,th*.61]];
    part(l,animalLimb(st,d?(cow?5:6):3,d?6:3),col,0);
    const k=pivot(l,[0,-up,kz],'x','knee'+A),low=height-up-(cow?.095:.055),shin=cow?.047:.026;
    part(k,animalLimb([[-.035,0,shin*1.35,shin*1.42],[low*.18,front?.008:-.035,shin*1.12,shin*1.22],[low*.68,front?-.014:-.012,shin*.82,shin],[low-.005,.026,shin*1.18,shin*1.10]],d?4:3,d?6:3),col,0);
    animalFoot(k,d,[0,-low,cow?.035:.04],cow?[.079,.105,.107]:[.050,.058,.074],foot,cow);
  }
}
function farTrial(kind){
  const g=new THREE.Group();g.userData.animalTrial=true;
  if(kind==='cow'){
    part(g,animalLoft([[-.78,1.2,.31,.35],[-.30,1.16,.45,.48],[.48,1.31,.36,.43]],5,4),0xf1e5c8,5);
    part(g,animalLoft([[.65,1.48,.22,.29],[1.20,1.55,.20,.25],[1.47,1.39,.18,.13]],3,5),0xf1e5c8,5);
    part(g,B(.32,.18,.16),0xd59586,0,[0,1.36,1.48]);
    for(const x of[-.27,.27])for(const z of[-.67,.59])part(g,C(.07,.045,1.01,3),0xe3d7bd,0,[x,.56,z]);
    for(const x of[-.25,.25])part(g,K(.07,.24,3),0x6b4d35,0,[x,1.70,1.07],[0,0,-Math.sign(x)*1.1]);
  }else if(kind==='dog'){
    part(g,animalLoft([[-.27,.43,.095,.105],[0,.45,.125,.17],[.20,.5,.11,.16]],5,5),0xc68b58,0);
    part(g,S(1,5,2),0xd29c69,0,[0,.70,.34],[0,0,0],[.135,.14,.145]);
    part(g,B(.16,.09,.13),0xf2e5c8,0,[0,.65,.46]);
    for(const x of[-.11,.11])part(g,K(.052,.19,3),0x805033,0,[x,.84,.29],[0,0,-Math.sign(x)*.25]);
    for(const x of[-.09,.09])for(const z of[-.25,.21])part(g,C(.032,.023,.41,3),0xd29c69,0,[x,.23,z]);
    part(g,C(.028,.012,.22,3),0xc68b58,0,[0,.63,-.35],[-.6,0,0]);
  }else{
    part(g,animalLoft([[-.24,.20,.075,.07],[-.09,.20,.155,.13],[.13,.24,.12,.13]],5,5),0xd6ceb0,0);
    part(g,C(.048,.071,.18,5),0x397760,0,[0,.39,.15],[-.18,0,0]);
    part(g,S(.088,5,3),0x397760,0,[0,.50,.19]);part(g,B(.10,.026,.115),0xd59b4c,0,[0,.48,.29]);
    for(const x of[-.055,.055]){part(g,C(.012,.014,.1,3),0xd59b4c,0,[x,.065,.04]);part(g,B(.065,.012,.07),0xd59b4c,0,[x,.012,.07])}
  }return g;
}
function cow(d){
  if(d==='far')return farTrial('cow');
  const g=new THREE.Group(),W=0xf1e5c8,D=0x493a30,P=0xd59586;g.userData.animalTrial=true;
  part(g,animalLoft([[-.84,1.25,.25,.30],[-.64,1.22,.40,.43],[-.18,1.18,.45,.49],[.28,1.26,.41,.49],[.60,1.36,.32,.37],[.72,1.40,.22,.27]],d?12:5,d?12:5),W,5);
  const n=pivot(g,[0,1.43,.63],'x','neck');
  part(n,animalLoft([[-.11,-.06,.28,.31],[.05,.04,.255,.30],[.31,.15,.19,.24],[.43,.18,.18,.21]],d?7:3,d?10:5),W,5);
  const h=pivot(n,[0,.20,.41],'x','head');
  part(h,animalLoft([[-.12,.07,.16,.20],[.05,.055,.215,.225],[.20,-.005,.192,.19],[.37,-.14,.175,.13]],d?8:3,d?10:5),W,5);
  part(h,S(1,d?10:4,d?6:2),P,0,[0,-.145,.405],[.12,0,0],[.211,.132,.132]);
  for(const sx of[-1,1]){
    part(h,S(1,d?8:4,d?5:2),W,0,[sx*.285,.12,-.025],[0,-sx*.25,sx*.33],[.145,.052,.087]);
    if(d)part(h,S(1,6,4),0xbc9281,0,[sx*.295,.14,.007],[0,-sx*.25,sx*.33],[.099,.019,.052]).userData.noLine=true;
    part(h,K(.040,.19,d?7:4),0xb99762,0,[sx*.13,.30,-.07],[-.16,0,-sx*.47]);
    animalEye(h,d,[sx*.198,.090,.166],[sx*.8,.06,.6],.048);
    part(h,S(1,d?6:4,d?4:2),0x77534a,0,[sx*.083,-.105,.520],[.12,0,-sx*.18],[.028,.020,.009]).userData.noLine=true;
  }
  trialLegs(g,d,W,D,true);
  if(d)part(g,S(1,8,5),P,0,[0,.69,-.49],[0,0,0],[.145,.11,.18]);
  const t=pivot(g,[0,1.43,-.92],'z','tail');part(t,animalLimb([[0,0,.025,.03],[.35,-.05,.022,.025],[.67,-.065,.018,.023]],d?5:3,d?5:3),W,0);
  part(t,S(1,d?6:4,d?4:2),D,0,[0,-.70,-.07],[.15,0,0],[.045,.10,.047]);return g;
}
function duck(d,baby=false){
  if(baby)return legacyDuck(d,true);if(d==='far')return farTrial('duck');
  const g=new THREE.Group(),W=0xded5b6,O=0xdba14e,G=0x38795d;g.userData.animalTrial=true;
  part(g,animalLoft([[-.245,.22,.055,.046],[-.15,.20,.128,.108],[-.01,.205,.155,.135],[.12,.24,.129,.141],[.19,.29,.075,.09]],d?12:5,d?10:5),W,6);
  part(g,animalLoft([[-.31,.25,.025,.022],[-.22,.245,.080,.033],[-.15,.24,.078,.038]],d?4:3,d?6:4),0x635348,0);
  const n=pivot(g,[0,.29,.13],'x','neck');
  part(n,animalLimb([[-.015,0,.070,.062],[-.10,.024,.053,.049],[-.195,.043,.055,.058]],d?6:3,d?8:5),G,0);
  part(n,S(1,d?10:5,d?7:3),G,0,[0,.217,.057],[0,0,0],[.084,.090,.091]);
  part(n,animalLimb([[-.025,.009,.066,.060],[-.043,.013,.064,.058]],d?3:2,d?8:5),0xf3e8c9,0);
  part(n,S(1,d?8:5,d?4:3),O,0,[0,.192,.169],[.05,0,0],[.055,.019,.079]);
  if(d){part(n,S(1,6,3),0x9c713e,0,[0,.180,.184],[0,0,0],[.049,.008,.059]);for(const sx of[-1,1])part(n,S(.0055,4,3),0x6a573b,0,[sx*.025,.209,.174]).userData.noLine=true}
  for(const sx of[-1,1]){
    animalEye(n,d,[sx*.070,.239,.094],[sx*.85,.1,.5],.018);
    const w=pivot(g,[sx*.124,.26,.028],'z',sx<0?'wingL':'wingR');
    part(w,animalLoft([[-.20,-.033,.025,.020],[-.14,-.015,.057,.049],[-.02,0,.050,.068],[.068,.009,.021,.045]],d?7:3,d?8:4),0xc5b897,0,[sx*.007,0,0]);
    if(d){part(w,animalLoft([[-.165,-.006,.022,.016],[-.091,.005,.032,.026],[-.040,.011,.022,.023]],4,5),0x547591,0,[sx*.050,0,0]);
      for(let i=0;i<2;i++)part(w,animalLoft([[-.185+i*.028,-.027,.012,.012],[-.060+i*.030,-.024,.017,.026]],3,4),0xded5b6,0,[sx*(.036+i*.009),-.033,0])}
    const l=pivot(g,[sx*.059,.114,.026],'x',sx>0?'legA':'legB');
    part(l,animalLimb([[0,0,.017,.019],[.048,-.012,.012,.014],[.093,.006,.014,.013]],d?4:3,d?5:4),O,0);
    const pts=[[-.025,-.022],[-.037,.022],[-.038,.076],[-.011,.064],[.010,.086],[.031,.062],[.037,.021],[.020,-.019]],shape=new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,z)));
    const web=new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:d,bevelThickness:.003,bevelSize:.003,bevelSegments:1,curveSegments:1});web.rotateX(Math.PI/2);part(l,web,O,0,[0,-.09,0]);
  }return g;
}
function dog(d){
  if(d==='far')return farTrial('dog');
  const g=new THREE.Group(),T=0xc98f5a,L=0xf2e5c8,D=0x795136;g.userData.animalTrial=true;
  part(g,animalLoft([[-.30,.46,.065,.09],[-.23,.44,.115,.14],[-.10,.445,.111,.133],[.06,.47,.132,.18],[.21,.51,.112,.168]],d?12:5,d?10:5),T,0);
  const n=pivot(g,[0,.54,.20],'x','neck');part(n,animalLoft([[-.09,.015,.11,.16],[.04,.11,.095,.155],[.16,.145,.083,.11]],d?6:3,d?8:4),T,0);
  part(n,animalLoft([[.005,.19,.08,.10],[.082,.205,.130,.132],[.166,.18,.121,.108],[.231,.130,.072,.056]],d?8:4,d?10:5),T,0);
  part(n,S(1,d?8:4,d?5:2),L,0,[0,.13,.235],[0,0,0],[.079,.058,.088]);part(n,S(1,d?6:4,d?4:2),0x28221e,0,[0,.153,.308],[.2,0,0],[.037,.026,.024]).userData.noLine=true;
  if(d)part(n,S(1,6,4),L,0,[0,.081,.216],[0,0,0],[.069,.022,.062]).userData.noLine=true;
  for(const sx of[-1,1]){
    animalEye(n,d,[sx*.095,.226,.177],[sx*.7,.1,.71],.024);
    part(n,animalLimb([[-.105,-.011,.013,.023],[-.055,-.025,.036,.035],[.035,-.015,.051,.039],[.079,.018,.026,.024]],d?6:3,d?6:4),D,0,[sx*.115,.24,.061],[-.19,0,-sx*.34]);
    if(d)part(n,animalLimb([[-.070,0,.010,.008],[.015,0,.026,.010],[.047,0,.015,.008]],4,4),0xbe8b77,0,[sx*.124,.24,.095],[-.19,0,-sx*.34]).userData.noLine=true;
  }
  if(d)part(n,animalLoft([[-.01,-.02,.050,.102],[.08,.04,.074,.096],[.145,.10,.046,.059]],4,6),L,0,[0,-.012,.056]);
  trialLegs(g,d,T,L,false);
  const t=pivot(g,[0,.51,-.32],'z','tail');part(t,animalLimb([[0,0,.034,.037],[-.10,-.046,.033,.033],[-.23,-.083,.026,.027],[-.33,-.07,.014,.019]],d?7:3,d?6:4),T,0);
  if(d)part(t,S(1,6,4),L,0,[0,.33,-.070],[0,0,0],[.018,.034,.022]);return g;
}

function legacyCow(d){
  const g=new THREE.Group(),W=0xefe6ce,D=0x3a3432,P=0xd9958c,sw=d?22:8,sh=d?16:6,cs=d?12:5;
  if(d){
    part(g,new THREE.CapsuleGeometry(0.47,1.1,8,20),W,4,[0,1.07,0],[Math.PI/2,0,0],[0.9,1,1]); // one smooth body
    part(g,S(0.15,12,8),P,0,[0,0.62,-0.4]); // udder
  }else part(g,S(1,sw,sh),W,4,[0,1.07,0],[0,0,0],[0.42,0.48,1.15]);
  const n=pivot(g,[0,1.2,0.82],'x','neck');
  part(n,C(0.2,0.28,0.45,cs),W,4,[0,0.08,0.15],[1.0,0,0]);
  if(d){
    const h=pivot(n,[0,0.14,0.42],'x','head'),ha=2.3;
    part(h,S(0.17,14,10),W,4,[0,0.03,0.02]);
    part(h,C(0.13,0.17,0.42,cs),W,4,dirAt(ha,0.2),[ha,0,0]);
    part(h,S(1,12,8),P,0,dirAt(ha,0.42),[ha,0,0],[0.15,0.11,0.12]); // pink nose
    for(const s of[-1,1]){part(h,K(0.035,0.14,8),0xeee6cc,0,[s*0.13,0.14,-0.02],[0,0,-s*0.9]); // horns
      part(h,S(1,10,6),W,0,[s*0.21,0.03,-0.03],[0,0,s*0.3],[0.1,0.03,0.06]);part(h,S(0.025,8,6),D,0,[s*0.11,0.06,0.12])}
  }else part(n,C(0.12,0.17,0.5,cs),W,4,[0,-0.05,0.55],[2.3,0,0]);
  legs4(g,d,W,D,4,0.9,0.95,0.25,0.6,0.6,d?0.46:0.46,0.42,0.1,cs);
  if(d){const t=pivot(g,[0,1.25,-1.0],'z','tail');tail(t,0.7,0.025,W,0,D,0.06,0.12)}
  return g;
}

function sheep(d){
  const g=new THREE.Group(),W=0xf6f2e8,D=0x3a3432,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,S(1,sw,sh),W,0,[0,0.68,0],[0,0,0],[0.37,0.36,0.52]);
  if(d)for(let zi=0;zi<5;zi++)for(let k=0;k<7;k++){ // wool curls spread evenly over the back and both sides
    const th=-1.65+k*0.55,zz=-0.4+zi*0.2,f=Math.sqrt(Math.max(0,1-(zz/0.55)**2));
    part(g,S(0.1,10,7),W,0,[Math.sin(th)*0.36*f,0.68+Math.cos(th)*0.34*f,zz]).userData.noLine=true}
  const n=pivot(g,[0,0.78,0.46],'x','neck');
  part(n,S(1,sw,sh),D,0,[0,0.04,0.12],[0.4,0,0],[0.13,0.14,0.17]);
  part(n,S(1,sw,sh),D,0,[0,-0.03,0.25],[0,0,0],[0.085,0.08,0.09]);
  if(d){part(n,S(0.12,12,8),W,0,[0,0.15,0.06]).userData.noLine=true;
    for(const s2 of[-1,1]){part(n,S(1,8,6),D,0,[s2*0.15,0.08,0.07],[0,0,s2*0.5],[0.1,0.03,0.05]);part(n,S(0.022,8,6),0xf6f2e8,0,[s2*0.07,0.08,0.21]);part(n,S(0.012,6,4),0x111111,0,[s2*0.072,0.08,0.228])}}
  legs4(g,d,D,0x1a1816,0,0.44,0.44,0.15,0.3,0.3,0.21,0.21,0.05,cs);
  if(d){const t=pivot(g,[0,0.72,-0.52],'z','tail');part(t,S(0.08,10,8),W,0,[0,-0.06,-0.03])}
  return g;
}

function chicken(d){
  const g=new THREE.Group(),W=0xefe6ce,R=0xb5533f,Y=0xe4c56b,cs=d?8:4;
  part(g,S(1,d?14:6,d?10:4),W,0,[0,0.3,0],[0,0,0],[0.13,0.14,0.18]);
  part(g,K(0.09,0.2,d?8:4),W,0,[0,0.4,-0.15],[-0.7,0,0],[0.6,1,0.4]); // tail
  const n=pivot(g,[0,0.36,0.1],'x','neck');
  part(n,S(0.07,d?12:5,d?8:4),W,0,[0,0.1,0.05]);
  part(n,K(0.025,0.07,6),Y,0,[0,0.09,0.13],[Math.PI/2,0,0]);
  if(d){part(n,S(1,8,6),R,0,[0,0.17,0.04],[0,0,0],[0.02,0.05,0.06]);part(n,S(0.022,8,6),R,0,[0,0.04,0.1]);
    for(const s of[-1,1])part(n,S(0.012,6,4),0x111111,0,[s*0.05,0.12,0.09])}
  for(const s of[-1,1]){const w=pivot(g,[s*0.12,0.33,0.02],'z',s<0?'wingL':'wingR');part(w,S(1,d?10:5,d?8:4),W,0,[s*0.01,-0.03,-0.02],[0,0,0],[0.03,0.09,0.14])}
  for(const s of[-1,1]){const l=pivot(g,[s*0.05,0.18,0],'x',s>0?'legA':'legB');
    part(l,C(0.013,0.013,0.15,cs),Y,0,[0,-0.08,0]);part(l,B(0.06,0.012,0.09),Y,0,[0,-0.165,0.02])}
  return g;
}

function alligator(d){ // long and low: flat tapering snout, rows of low back scales, tall flat tail, splayed legs
  const g=new THREE.Group(),G=0x56603a,Gd=0x434c2c,L=0xd3c7ae,cs=d?10:5,sw=d?20:8,sh=d?10:5;
  part(g,loft([[-0.8,0.23,0.17,0.16],[-0.6,0.25,0.28,0.2],[-0.1,0.26,0.36,0.22],[0.4,0.26,0.33,0.21],[0.72,0.25,0.22,0.16],[0.86,0.24,0.15,0.13]],d),G,0,[0,0,0]); // wide low body, tapering into the tail
  part(g,S(1,sw,sh),L,0,[0,0.13,0],[0,0,0],[0.36,0.07,0.6]);                                          // pale belly at the sides
  if(d)for(let i=0;i<9;i++)for(const x of[-0.12,0,0.12])part(g,S(1,6,4),Gd,0,[x,0.465-Math.abs(x)*0.5,-0.62+i*0.15],[0,0,0],[0.045,0.022,0.06]).userData.noLine=true; // back scales
  const h=pivot(g,[0,0.24,0.72],'x','head');
  part(h,S(1,sw,sh),G,0,[0,0.03,0.18],[0,0,0],[0.2,0.1,0.25]);                                        // skull
  part(h,new THREE.CylinderGeometry(0.07,0.15,0.55,cs),G,0,[0,0.02,0.55],[Math.PI/2,0,0],[1,1,0.45]); // flat tapering snout
  part(h,S(1,sw,sh),G,0,[0,0.02,0.82],[0,0,0],[0.075,0.04,0.06]);                                     // snout tip
  for(const s2 of[-1,1]){part(h,S(0.05,10,8),G,0,[s2*0.08,0.13,0.2]);
    if(d){part(h,S(0.024,8,6),0xd8c040,0,[s2*0.1,0.16,0.23]);part(h,S(0.012,6,4),0x1d1714,0,[s2*0.03,0.06,0.84])}} // eyes, nostrils
  if(d)for(let i=0;i<7;i++)for(const s2 of[-1,1])part(h,K(0.012,0.045,4),0xf4f0e0,0,[s2*(0.13-i*0.008),-0.02,0.3+i*0.075],[Math.PI,0,0]); // teeth
  const j=pivot(h,[0,-0.02,0.08],'x','jaw');part(j,new THREE.CylinderGeometry(0.06,0.13,0.65,cs),L,0,[0,-0.03,0.4],[Math.PI/2,0,0],[1,1,0.3]);
  let t=pivot(g,[0,0.22,-0.68],'y','tail1');part(t,S(1,sw,sh),G,0,[0,0,-0.35],[0,0,0],[0.17,0.15,0.45]);
  if(d)for(let i=0;i<4;i++)for(const x of[-0.05,0.05])part(t,S(1,6,4),Gd,0,[x,0.15,-0.1-i*0.18],[0,0,0],[0.03,0.035,0.05]).userData.noLine=true;
  t=pivot(t,[0,0,-0.72],'y','tail2');part(t,S(1,sw,sh),G,0,[0,0,-0.38],[0,0,0],[0.1,0.13,0.45]);
  if(d)for(let i=0;i<4;i++)part(t,S(1,6,4),Gd,0,[0,0.13,-0.1-i*0.18],[0,0,0],[0.025,0.04,0.05]).userData.noLine=true;
  t=pivot(t,[0,0,-0.78],'y','tail3');part(t,K(0.1,0.75,cs),G,0,[0,0,-0.32],[-Math.PI/2,0,0],[0.55,1,1.1]);
  for(const sx of[-1,1])for(const sz of[-1,1]){ // legs splay out sideways, bend down at the elbow, wide feet with toes
    const l=pivot(g,[sx*0.3,0.2,sz*0.42],'y',sx*sz>0?'legA':'legB');
    part(l,C(0.075,0.06,0.24,cs),G,0,[sx*0.12,0,0],[0,0,sx*Math.PI/2]);
    part(l,S(0.065,cs,6),G,0,[sx*0.24,-0.02,0]);
    part(l,C(0.055,0.05,0.18,cs),G,0,[sx*0.26,-0.1,0.02]);
    part(l,S(1,10,6),G,0,[sx*0.27,-0.19,0.07],[0,0,0],[0.09,0.03,0.11]);
    if(d)for(let tI=-1;tI<=1;tI++)part(l,S(1,6,4),G,0,[sx*0.27+tI*0.05,-0.195,0.17],[0,tI*0.4,0],[0.022,0.016,0.05]).userData.noLine=true;
  }
  return g;
}

function lion(d){ // big head in front of a full mane that runs down the chest, sturdy legs, tufted tail
  const g=new THREE.Group(),T=0xdba67a,M=0xa8654a,L=0xe9c9a0,D=0x3a2a20,sw=d?20:8,sh=d?14:6,cs=d?12:5;
  part(g,loft([[-0.82,0.9,0.15,0.18],[-0.7,0.92,0.26,0.3],[-0.4,0.9,0.3,0.32],[0,0.86,0.29,0.33],[0.42,0.9,0.31,0.38],[0.65,0.92,0.25,0.32],[0.75,0.93,0.15,0.2]],d),T,0,[0,0,0]); // one smooth body, deep chest
  const n=pivot(g,[0,1.0,0.55],'x','neck');
  part(n,S(1,sw,sh),M,0,[0,0.05,0],[0,0,0],[0.4,0.42,0.3]);        // mane round the head
  part(n,S(1,sw,sh),M,0,[0,-0.2,-0.02],[0.3,0,0],[0.3,0.3,0.26]);  // mane down the chest
  if(d)for(let i=0;i<14;i++){const a=i/14*Math.PI*2;part(n,S(0.1,10,7),M,0,[Math.cos(a)*0.34,0.05+Math.sin(a)*0.36,-0.06]).userData.noLine=true}
  const h=pivot(n,[0,0.04,0.24],'x','head');
  part(h,S(1,sw,sh),T,0,[0,0.02,0.04],[0,0,0],[0.2,0.19,0.21]);                 // skull
  part(h,S(1,sw,sh),T,0,[0,0.08,0.16],[0,0,0],[0.15,0.05,0.07]);                // brow ridge
  part(h,S(1,sw,sh),T,0,[0,-0.05,0.2],[0.25,0,0],[0.12,0.11,0.16]);             // long cat muzzle
  for(const s2 of[-1,1])part(h,S(1,10,8),L,0,[s2*0.05,-0.1,0.3],[0,0,0],[0.06,0.05,0.055]); // whisker pads
  part(h,S(1,10,8),L,0,[0,-0.15,0.25],[0,0,0],[0.05,0.035,0.05]);               // chin
  part(h,S(1,10,8),D,0,[0,-0.045,0.345],[0.3,0,0],[0.05,0.032,0.03]);           // nose
  for(const s2 of[-1,1]){part(h,S(1,10,8),T,0,[s2*0.14,0.17,0],[0,0,0],[0.05,0.05,0.025]);    // small ears in the mane
    if(d){part(h,S(0.026,8,6),0xd8a040,0,[s2*0.08,0.04,0.2]);part(h,S(0.014,6,4),0x1d1714,0,[s2*0.08,0.04,0.222])}}
  legs4(g,d,T,T,0,0.72,0.74,0.18,0.45,0.5,0.37,0.33,0.1,cs,false,true);
  if(d){const t=pivot(g,[0,0.98,-0.82],'z','tail');tail(t,0.75,0.025,T,0,M,0.065,0.55)}
  return g;
}

function capybara(d){ // chubby, blunt head, small ears, short legs
  const g=new THREE.Group(),Bn=0xa8654a,Dk=0x6b4436,sw=d?20:8,sh=d?14:6,cs=d?10:5;
  part(g,S(1,sw,sh),Bn,0,[0,0.44,0],[0,0,0],[0.3,0.3,0.5]);
  const n=pivot(g,[0,0.5,0.42],'x','neck');
  part(n,S(1,sw,sh),Bn,0,[0,0.04,0.14],[0.15,0,0],[0.16,0.17,0.25]);
  part(n,S(1,sw,sh),0x95583f,0,[0,-0.01,0.32],[0,0,0],[0.13,0.12,0.09]).userData.noLine=true; // broad blunt snout
  part(n,S(1,10,8),Dk,0,[0,0.03,0.405],[0,0,0],[0.06,0.03,0.015]); // small dark nose pad
  if(d)for(const s2 of[-1,1]){part(n,S(1,10,8),0x1d1714,0,[s2*0.104,0.14,0.24],[0,s2*0.5,0],[0.012,0.02,0.024]);part(n,S(1,8,6),Dk,0,[s2*0.11,0.19,0.03],[0,0,0],[0.045,0.04,0.025])} // small eyes high on the head, flat to the face
  legs4(g,d,Bn,Dk,0,0.28,0.3,0.15,0.28,0.3,0.15,0.12,0.055,cs);
  return g;
}

function legacyDuck(d,baby=false){ // white farm duck with orange bill and webbed feet; baby = yellow duckling
  const g=new THREE.Group(),W=baby?0xe4c56b:0xefe6ce,O=0xc9794f,cs=d?8:4;
  part(g,S(1,d?14:6,d?10:4),W,0,[0,0.17,0],[0,0,0],[0.13,0.11,0.2]);
  if(!baby)part(g,K(0.07,0.12,d?8:4),W,0,[0,0.22,-0.2],[-1.0,0,0],[1,1,0.5]); // tail
  const n=pivot(g,[0,0.22,0.12],'x','neck');
  part(n,C(0.035,0.045,0.12,cs),W,0,[0,0.05,0.01]);
  part(n,S(baby?0.08:0.07,d?12:5,d?8:4),W,0,[0,0.13,0.03]);
  part(n,S(1,d?10:5,d?6:3),O,0,[0,0.11,baby?0.1:0.11],[0,0,0],[0.035,0.014,0.06]); // bill
  if(d)for(const s2 of[-1,1])part(n,S(0.012,6,4),0x111111,0,[s2*0.045,0.15,0.07]);
  for(const s2 of[-1,1]){const w=pivot(g,[s2*0.11,0.2,0],'z',s2<0?'wingL':'wingR');part(w,S(1,d?10:5,d?8:4),W,0,[s2*0.01,0,-0.03],[0,0,0],[0.03,0.07,0.14])}
  for(const s2 of[-1,1]){const l=pivot(g,[s2*0.05,0.08,0.02],'x',s2>0?'legA':'legB');
    part(l,C(0.012,0.012,0.07,cs),O,0,[0,-0.035,0]);part(l,S(1,8,4),O,0,[0,-0.072,0.03],[0,0,0],[0.04,0.008,0.05])}
  return g;
}

// shared stork-style wing outlines (also used by parrots and toucans, smaller)
const W_IW=[[0,0.1],[0.3,0.1],[0.56,0.07],[0.56,-0.03],[0,-0.03]],W_IB=[[0,-0.03],[0.56,-0.03],[0.56,-0.14],[0.3,-0.17],[0,-0.13]];
const W_OW=[[0,0.07],[0.18,0.06],[0.27,0.0],[0,-0.03]],W_OB=[[0,-0.03],[0.27,0.0],[0.42,0.02],[0.62,-0.02],[0.54,-0.045],[0.61,-0.07],[0.52,-0.09],[0.57,-0.12],[0.45,-0.125],[0.3,-0.15],[0,-0.14]];
function wingGeo(pts,s){const sh=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x*s,y)));const geo=new THREE.ExtrudeGeometry(sh,{depth:0.018,bevelEnabled:false,curveSegments:2});geo.translate(0,0,-0.009);return geo}

function elephant(d){ // big grey body with a sloping back, fan ears, curling three-piece trunk, tusks, round feet with toenails
  const g=new THREE.Group(),G=0x8c8a86,In=0xa8968f,T=0xefe6ce,sw=d?22:9,sh=d?16:7,cs=d?14:6;
  part(g,loft([[-1.22,1.9,0.2,0.25],[-1.05,1.95,0.5,0.58],[-0.62,2.0,0.7,0.76],[-0.1,1.97,0.7,0.74],[0.45,2.03,0.72,0.78],[0.85,2.05,0.62,0.7],[1.05,2.05,0.35,0.45]],d),G,0,[0,0,0]); // one smooth barrel body
  const n=pivot(g,[0,2.15,1.0],'x','neck');
  part(n,S(1,sw,sh),G,0,[0,0.05,0.3],[0,0,0],[0.5,0.56,0.5]);                                   // head
  part(n,S(1,sw,sh),G,0,[0,0.3,0.34],[0,0,0],[0.4,0.3,0.36]);                                   // forehead dome
  for(const s of[-1,1]){                                                                        // fan ears turned forward, lighter inside
    part(n,S(1,sw,sh),G,0,[s*0.55,0.0,0.12],[0,-s*0.75,0],[0.05,0.66,0.55]);
    if(d)part(n,S(1,sw,sh),In,0,[s*0.55+s*0.035,-0.02,0.15],[0,-s*0.75,0],[0.02,0.52,0.42]).userData.noLine=true;
    {part(n,S(0.045,10,8),0x1d1714,0,[s*0.27,0.1,0.71]).userData.noLine=true;if(d){part(n,S(0.012,6,4),0xffffff,0,[s*0.27+s*0.012,0.115,0.75]).userData.noLine=true;part(n,S(1,8,6),G,0,[s*0.27,0.16,0.71],[0,0,s*0.2],[0.08,0.025,0.04])}} // eyes sit on the face surface (were buried in the head) + highlight + brow
    if(d)part(n,K(0.07,0.62,8),T,0,[s*0.2,-0.38,0.8],[2.3,0,0]);                                 // tusks
  }
  if(d)part(n,S(1,10,8),In,0,[0,-0.32,0.58],[0,0,0],[0.12,0.06,0.1]);                           // lower lip
  const t=pivot(n,[0,-0.12,0.72],'x','trunk');part(t,S(0.19,cs,8),G,0,[0,0,0]);part(t,C(0.19,0.15,0.5,cs),G,0,[0,-0.25,0]);
  const t2=pivot(t,[0,-0.5,0],'x','trunk2');part(t2,S(0.15,cs,8),G,0,[0,0,0]);part(t2,C(0.15,0.11,0.5,cs),G,0,[0,-0.25,0]);
  const t3=pivot(t2,[0,-0.5,0],'x','trunk3');part(t3,S(0.11,cs,8),G,0,[0,0,0]);part(t3,C(0.11,0.08,0.38,cs),G,0,[0,-0.19,0]);
  part(t3,S(1,cs,6),G,0,[0,-0.4,0.02],[0,0,0],[0.1,0.05,0.1]);
  for(const sx of[-1,1])for(const sz of[-1,1]){ // thick column legs with knees and round feet with toenails
    const front=sz>0,A=sx*sz>0?'A':'B',l=pivot(g,[sx*0.42,1.5,sz*(front?0.75:0.72)],'x','leg'+A);
    part(l,S(0.27,cs,8),G,0,[0,0,0]);part(l,C(0.25,0.22,0.75,cs),G,0,[0,-0.375,0]);
    const k=pivot(l,[0,-0.75,0],'x','knee'+A);part(k,S(0.22,cs,8),G,0,[0,0,0]);part(k,C(0.22,0.2,0.68,cs),G,0,[0,-0.34,0]);
    part(k,S(1,cs,6),G,0,[0,-0.7,0.02],[0,0,0],[0.22,0.07,0.24]);
    if(d)for(let i=-1;i<=1;i++)part(k,S(1,6,4),T,0,[i*0.11,-0.72,0.22],[0,0,0],[0.05,0.035,0.03]).userData.noLine=true;
  }
  if(d){const tl=pivot(g,[0,2.15,-1.25],'z','tail');tail(tl,0.8,0.03,G,0,0x3a3432,0.045,0.15)}
  return g;
}

function rhino(d){ // heavy body with shoulders that blend in, long face sloping down to a broad muzzle, two horns
  const g=new THREE.Group(),G=0x8a8580,H=0xd3c7ae,sw=d?20:8,sh=d?14:6,cs=d?12:5;
  part(g,loft([[-1.1,1.12,0.25,0.3],[-0.9,1.15,0.45,0.5],[-0.5,1.15,0.55,0.58],[0,1.12,0.55,0.58],[0.5,1.17,0.55,0.62],[0.9,1.15,0.45,0.52],[1.08,1.14,0.3,0.38]],d),G,0,[0,0,0]); // one smooth heavy body
  const n=pivot(g,[0,1.15,1.0],'x','neck');
  part(n,S(1,sw,sh),G,0,[0,0,0.1],[0,0,0],[0.32,0.32,0.32]);                                     // back of the head
  part(n,new THREE.CylinderGeometry(0.17,0.27,0.6,cs),G,0,[0,-0.12,0.42],[1.85,0,0],[1,1,0.8]);  // long face sloping down
  part(n,S(1,sw,sh),G,0,[0,-0.24,0.7],[0,0,0],[0.19,0.15,0.14]);                                // broad square muzzle
  part(n,K(0.12,0.45,cs),H,0,[0,0.1,0.66],[-0.35,0,0]);part(n,K(0.08,0.2,cs),H,0,[0,0.12,0.42],[-0.2,0,0]); // horns
  for(const s2 of[-1,1]){part(n,K(0.06,0.17,6),G,0,[s2*0.16,0.3,0.0],[0,0,-s2*0.25]);if(d)part(n,S(0.028,8,6),0x1d1714,0,[s2*0.2,0.02,0.38])}
  legs4(g,d,G,0x5a5550,0,0.86,0.89,0.3,0.6,0.62,0.42,0.38,0.15,cs);
  if(d){const tl=pivot(g,[0,1.3,-1.12],'z','tail');tail(tl,0.45,0.025,G,0,0x3a3432,0.04,0.15)}
  return g;
}

function warthog(d){ // high shoulders, bristly mane of tufts, wide flat head, long snout with a disc, upturned tusks, face warts
  const g=new THREE.Group(),G=0x8a6a58,D=0x4a3a30,P=0xb08068,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,S(1,sw,sh),G,0,[0,0.58,0],[-0.08,0,0],[0.28,0.3,0.55]);
  if(d)for(let i=0;i<10;i++){const z=0.42-i*0.085,y=0.86-Math.abs(z-0.25)*0.18;part(g,K(0.04,0.14,5),D,0,[0,y,z],[-0.5,0,0]).userData.noLine=true} // bristly mane
  const n=pivot(g,[0,0.62,0.48],'x','neck');
  part(n,S(1,sw,sh),G,0,[0,0,0.1],[0,0,0],[0.2,0.15,0.2]);                                          // wide flat head
  part(n,new THREE.CylinderGeometry(0.09,0.15,0.3,cs),G,0,[0,-0.06,0.28],[1.75,0,0],[1,1,0.75]);   // long snout
  part(n,new THREE.CylinderGeometry(0.085,0.085,0.05,cs),P,0,[0,-0.09,0.44],[1.75,0,0],[1,1,0.75]); // snout disc
  for(const s2 of[-1,1]){
    part(n,K(0.022,0.16,6),0xefe6ce,0,[s2*0.1,-0.02,0.36],[-0.3,0,-s2*0.5]);                       // tusks curving up and out
    part(n,S(0.035,8,6),G,0,[s2*0.13,-0.03,0.24]);                                                  // face warts
    part(n,K(0.04,0.1,5),G,0,[s2*0.13,0.13,0.0],[0,0,-s2*0.4]);                                     // small pointed ears
    if(d)part(n,S(0.02,8,6),0x1d1714,0,[s2*0.1,0.08,0.18])}
  legs4(g,d,G,D,0,0.43,0.45,0.16,0.35,0.38,0.2,0.18,0.055,cs);
  const tl=pivot(g,[0,0.7,-0.53],'z','tail');tail(tl,0.35,0.015,G,0,D,0.035,0.25,true);
  return g;
}

function ostrich(d){ // black feathered body, white plumes, long bare neck and legs
  const g=new THREE.Group(),Bk=0x2a2624,W=0xefe6ce,P=0xd9a090,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,S(1,sw,sh),Bk,0,[0,1.25,0],[0.15,0,0],[0.36,0.3,0.48]);
  part(g,S(1,sw,sh),W,0,[0,1.33,-0.45],[0,0,0],[0.22,0.16,0.14]);
  for(const s of[-1,1])part(g,S(1,sw,sh),W,0,[s*0.3,1.25,-0.08],[0,0,0],[0.07,0.14,0.28]);
  const n=pivot(g,[0,1.42,0.35],'x','neck');
  part(n,C(0.035,0.06,0.85,cs),P,0,[0,0.42,0.06],[0.12,0,0]);
  part(n,S(0.075,cs,8),P,0,[0,0.88,0.12]);part(n,S(1,8,6),0xc4906e,0,[0,0.86,0.22],[0,0,0],[0.035,0.02,0.07]);
  if(d)for(const s of[-1,1])part(n,S(0.018,6,4),0x1d1714,0,[s*0.05,0.9,0.17]);
  for(const s of[-1,1]){const A=s>0?'A':'B',l=pivot(g,[s*0.12,1.05,0],'x','leg'+A);
    part(l,C(0.075,0.05,0.5,cs),P,0,[0,-0.25,0]);const k=pivot(l,[0,-0.5,0],'x','knee'+A);part(k,S(0.045,cs,6),P,0,[0,0,0]);
    part(k,C(0.035,0.03,0.52,cs),P,0,[0,-0.26,0]);part(k,S(1,8,4),P,0,[0,-0.53,0.06],[0,0,0],[0.05,0.025,0.1])}
  return g;
}

function antelope(d){ // light tan gazelle, white belly, dark side stripe, long horns
  const g=new THREE.Group(),T=0xc9a070,W=0xefe6ce,D=0x5a4030,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,new THREE.CapsuleGeometry(0.24,0.65,6,d?16:8),T,0,[0,0.92,0],[Math.PI/2,0,0],[0.85,1,1]);
  part(g,S(1,sw,sh),W,0,[0,0.8,0],[0,0,0],[0.18,0.12,0.42]);
  if(d)for(const s of[-1,1])part(g,S(1,10,6),D,0,[s*0.195,0.86,0],[0,0,0],[0.02,0.04,0.38]).userData.noLine=true;
  const n=pivot(g,[0,0.99,0.42],'x','neck');
  part(n,C(0.06,0.09,0.45,cs),T,0,[0,0.2,0.08],[0.35,0,0]);
  const h=pivot(n,[0,0.42,0.17],'x','head');
  part(h,S(1,sw,sh),T,0,[0,0,0.06],[0.5,0,0],[0.075,0.085,0.15]);
  if(d)part(h,S(1,8,6),D,0,[0,-0.06,0.19],[0,0,0],[0.035,0.03,0.03]);
  for(const s of[-1,1]){part(h,C(0.012,0.02,0.32,6),D,0,[s*0.035,0.2,-0.02],[-0.35,0,s*0.12]);
    part(h,S(1,8,6),T,0,[s*0.07,0.08,-0.02],[0,0,-s*0.6],[0.02,0.06,0.03]);if(d)part(h,S(0.016,6,4),0x1d1714,0,[s*0.055,0.03,0.1])}
  legs4(g,d,T,D,0,0.76,0.78,0.12,0.36,0.38,0.37,0.35,0.045,cs);
  if(d){const tl=pivot(g,[0,0.99,-0.55],'z','tail');tail(tl,0.18,0.015,D,0,null,0,0.2)}
  return g;
}

function monkey(d){ // vervet-style: slim body sloping up to the shoulders, longer arms than legs, round head with a pale
  // heart-shaped face and muzzle, ears out to the side, pale hands and feet, a long smooth tail that curls at the tip
  const g=new THREE.Group(),Bn=0x7a5a40,F=0xe9c9a0,Dk=0x5a4030,sw=d?16:8,sh=d?12:6,cs=d?10:5;
  part(g,loft([[-0.24,0.37,0.05,0.06],[-0.18,0.38,0.11,0.12],[-0.04,0.4,0.12,0.13],[0.1,0.43,0.12,0.13],[0.18,0.46,0.09,0.1],[0.23,0.48,0.05,0.06]],d),Bn,0,[0,0,0]);
  const n=pivot(g,[0,0.52,0.23],'x','neck');
  part(n,S(0.11,sw,sh),Bn,0,[0,0.05,0.03]);                                         // round head
  part(n,S(1,sw,sh),F,0,[0,0.035,0.1],[0,0,0],[0.08,0.075,0.045]);                  // pale face
  part(n,S(1,sw,sh),F,0,[0,-0.01,0.135],[0,0,0],[0.05,0.037,0.035]);                // muzzle
  if(d){part(n,S(1,8,6),Dk,0,[0,0.0,0.168],[0,0,0],[0.018,0.01,0.008]);              // nose
    part(n,S(1,8,6),Bn,0,[0,0.095,0.11],[0,0,0],[0.07,0.018,0.03])}                  // brow
  for(const s of[-1,1]){part(n,S(1,10,8),F,0,[s*0.11,0.06,0.02],[0,0,s*0.2],[0.022,0.042,0.036]);  // ears out to the side
    part(n,S(0.015,8,6),0x1d1714,0,[s*0.032,0.06,0.142])}                           // eyes
  for(const sx of[-1,1])for(const sz of[-1,1]){ // arms longer than legs; hands and feet pale
    const front=sz>0,A=sx*sz>0?'A':'B',up=front?0.21:0.17,lo=front?0.2:0.17,r=front?0.032:0.036;
    const l=pivot(g,[sx*0.08,front?0.43:0.36,front?0.16:-0.16],'x','leg'+A);
    part(l,S(r*1.15,cs,8),Bn,0,[0,0,0]);part(l,C(r,r*0.8,up,cs),Bn,0,[0,-up/2,0]);
    const k=pivot(l,[0,-up,0],'x','knee'+A);part(k,S(r*0.8,cs,8),Bn,0,[0,0,0]);part(k,C(r*0.8,r*0.65,lo,cs),Bn,0,[0,-lo/2,0]);
    part(k,S(1,cs,8),F,0,[0,-lo-0.005,0.02],[0,0,0],[r*0.85,r*0.5,r*1.5])}
  curveTail(g,[0,0.39,-0.23],'tail1','x',[[0.1,-1.35],[0.1,-1.1],[0.1,-0.8],[0.09,-0.5],[0.08,-0.15],[0.07,0.3],[0.06,0.8],[0.05,1.35]],0.02,Bn,cs); // long tail rising, curling at the tip
  return g;
}

function smallBird(d,o){ // parrot / toucan: compact body, short neck, long tail, bright colours; origin at the body centre
  const g=new THREE.Group(),sw=d?14:6,sh=d?10:4,k=0.6;
  part(g,S(1,sw,sh),o.body,0,[0,0,0],[0,0,0],[0.09,0.09,0.2]);
  if(o.chest)part(g,S(1,sw,sh),o.chest,0,[0,-0.015,0.09],[0,0,0],[0.075,0.07,0.1]);
  part(g,S(0.075,sw,sh),o.head||o.body,0,[0,0.04,0.2]);
  part(g,S(1,10,6),o.beak,0,[0,0.025,0.22+o.beakLen*0.7],[0.15,0,0],[o.beakW,o.beakW*0.9,o.beakLen]);
  if(d)for(const s of[-1,1])part(g,S(0.014,6,4),0x1d1714,0,[s*0.045,0.07,0.24]);
  part(g,B(0.08,0.015,0.32),o.tail,0,[0,0,-0.32]);
  for(const s of[-1,1]){const w=pivot(g,[s*0.07,0.02,0.02],'z',s<0?'wingL':'wingR'),kk=pivot(w,[s*0.55*k,0,0],'z',s<0?'wingL2':'wingR2');
    part(w,wingGeo(W_IW,s),o.wingA,0,[0,0,0],[Math.PI/2,0,0],[k,k,1]);part(w,wingGeo(W_IB,s),o.wingB,0,[0,-0.002,0],[Math.PI/2,0,0],[k,k,1]);
    part(kk,wingGeo(W_OW,s),o.wingA,0,[0,0.002,0],[Math.PI/2,0,0],[k,k,1]);part(kk,wingGeo(W_OB,s),o.wingB,0,[0,0,0],[Math.PI/2,0,0],[k,k,1])}
  return g;
}

function goat(d){ // cream goat, horns curving back, upright little tail
  const g=new THREE.Group(),W=0xefe6ce,D=0x9c6a50,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,new THREE.CapsuleGeometry(0.21,0.5,6,d?16:8),W,0,[0,0.68,0],[Math.PI/2,0,0],[0.9,1,1]);
  const n=pivot(g,[0,0.76,0.36],'x','neck');
  part(n,C(0.06,0.085,0.3,cs),W,0,[0,0.13,0.05],[0.4,0,0]);
  const h=pivot(n,[0,0.28,0.12],'x','head');
  part(h,S(1,sw,sh),W,0,[0,0,0.06],[0.7,0,0],[0.075,0.085,0.15]);
  for(const s of[-1,1]){part(h,K(0.022,0.2,6),D,0,[s*0.04,0.13,-0.04],[-0.7,0,s*0.15]);
    part(h,S(1,8,6),W,0,[s*0.09,0.02,0],[0,0,-s*1.2],[0.02,0.06,0.035]);if(d)part(h,S(0.015,6,4),0x1d1714,0,[s*0.05,0.04,0.11])}
  legs4(g,d,W,0x3a3432,0,0.52,0.54,0.11,0.3,0.32,0.24,0.22,0.045,cs);
  if(d){const tl=pivot(g,[0,0.8,-0.45],'z','tail');part(tl,K(0.03,0.1,6),W,0,[0,0.04,-0.02],[-0.4,0,0])}
  return g;
}

function pig(d){ // pink, round, snout disc with nostrils, floppy ears, curly tail
  const g=new THREE.Group(),P=0xe8b0a0,Pd=0xc98a80,sw=d?18:8,sh=d?12:6,cs=d?10:5;
  part(g,S(1,sw,sh),P,0,[0,0.52,0],[0,0,0],[0.3,0.28,0.5]);
  const n=pivot(g,[0,0.55,0.42],'x','neck');
  part(n,S(1,sw,sh),P,0,[0,0,0.08],[0,0,0],[0.18,0.17,0.17]);
  part(n,C(0.075,0.08,0.08,cs),Pd,0,[0,-0.03,0.24],[Math.PI/2,0,0]);
  if(d)for(const s of[-1,1])part(n,S(0.014,6,4),0x5a3a34,0,[s*0.025,-0.03,0.285]);
  for(const s of[-1,1]){part(n,K(0.06,0.12,4),P,0,[s*0.1,0.15,0.1],[0.9,0,s*0.3]);if(d)part(n,S(0.018,6,4),0x1d1714,0,[s*0.08,0.06,0.2])}
  legs4(g,d,P,0x8a5a50,0,0.37,0.38,0.15,0.3,0.32,0.16,0.15,0.055,cs);
  if(d){const tl=pivot(g,[0,0.62,-0.5],'z','tail');part(tl,new THREE.TorusGeometry(0.03,0.01,5,8,Math.PI*1.6),P,0,[0,0,-0.02],[0,Math.PI/2,0])}
  return g;
}

function donkey(d){ // grey-brown, pale muzzle and belly, dark mane, long ears
  const g=new THREE.Group(),G=0x8a8278,L=0xd3c7ae,D=0x3a3432,sw=d?20:8,sh=d?14:6,cs=d?12:5;
  part(g,new THREE.CapsuleGeometry(0.32,0.7,6,d?18:8),G,0,[0,1.02,0],[Math.PI/2,0,0],[0.88,1,1]);
  part(g,S(1,sw,sh),L,0,[0,0.86,0],[0,0,0],[0.22,0.14,0.45]);
  const n=pivot(g,[0,1.12,0.5],'x','neck'),na=0.55;
  part(n,C(0.12,0.18,0.6,cs),G,0,[0,0.25,0.12],[na,0,0]);
  if(d)part(n,B(0.04,0.6,0.08),D,0,[0,0.31,0.0],[na,0,0]);
  const h=pivot(n,[0,0.5,0.28],'x','head'),ha=2.0;
  part(h,S(0.13,14,10),G,0,[0,0.02,0.02]);part(h,C(0.08,0.12,0.42,cs),G,0,dirAt(ha,0.2),[ha,0,0]);
  part(h,S(1,12,8),L,0,dirAt(ha,0.42),[ha,0,0],[0.085,0.075,0.09]);
  for(const s of[-1,1]){part(h,K(0.045,0.3,8),G,0,[s*0.07,0.22,-0.03],[-0.2,0,-s*0.25]);if(d)part(h,S(0.022,8,6),0x1d1714,0,[s*0.1,0.04,0.1])}
  legs4(g,d,G,D,0,0.82,0.85,0.16,0.42,0.45,0.4,0.36,0.065,cs);
  if(d){const tl=pivot(g,[0,1.14,-0.68],'z','tail');tail(tl,0.5,0.02,G,0,D,0.045,0.2)}
  return g;
}

function legacyDog(d){ // friendly tan dog, lighter muzzle, floppy ears, wagging tail
  const g=new THREE.Group(),T=0xc4906e,L=0xefe2c2,D=0x6b4436,sw=d?16:8,sh=d?12:6,cs=d?8:5;
  part(g,new THREE.CapsuleGeometry(0.13,0.34,6,d?14:8),T,0,[0,0.44,0],[Math.PI/2,0,0],[0.85,1,1]);
  const n=pivot(g,[0,0.5,0.26],'x','neck');
  part(n,S(1,sw,sh),T,0,[0,0.1,0.06],[0,0,0],[0.11,0.11,0.12]);
  part(n,S(1,sw,sh),L,0,[0,0.06,0.17],[0,0,0],[0.06,0.055,0.08]);
  part(n,S(0.025,8,6),0x1d1714,0,[0,0.08,0.25]);
  for(const s of[-1,1]){part(n,S(1,8,6),D,0,[s*0.1,0.12,0.03],[0,0,s*0.3],[0.03,0.08,0.05]);if(d)part(n,S(0.016,6,4),0x1d1714,0,[s*0.045,0.13,0.15])}
  legs4(g,d,T,L,0,0.36,0.37,0.08,0.2,0.22,0.17,0.15,0.045,cs,false,true);
  curveTail(g,[0,0.5,-0.29],'tail','z',[[0.07,-1.0],[0.07,-0.7],[0.06,-0.4],[0.05,-0.1],[0.04,0.25]],0.025,T,cs); // happy tail curving up
  return g;
}

function cat(d){ // orange cat, pointed ears, tail held up
  const g=new THREE.Group(),O=0xd89a64,L=0xefe2c2,sw=d?16:8,sh=d?12:6,cs=d?8:5;
  part(g,new THREE.CapsuleGeometry(0.085,0.22,6,d?14:8),O,0,[0,0.24,0],[Math.PI/2,0,0],[0.9,1,1]);
  const n=pivot(g,[0,0.3,0.17],'x','neck');
  part(n,S(1,sw,sh),O,0,[0,0.06,0.04],[0,0,0],[0.08,0.075,0.075]);part(n,S(1,10,6),L,0,[0,0.03,0.1],[0,0,0],[0.04,0.03,0.03]);
  for(const s of[-1,1]){part(n,K(0.03,0.07,4),O,0,[s*0.045,0.14,0.02],[0,0,-s*0.2]);if(d)part(n,S(0.012,6,4),0x2f4a30,0,[s*0.03,0.08,0.105])}
  legs4(g,d,O,L,0,0.2,0.21,0.05,0.12,0.13,0.09,0.09,0.027,cs,false,true);
  curveTail(g,[0,0.28,-0.17],'tail','x',[[0.08,-0.5],[0.08,-0.35],[0.07,-0.2],[0.06,0.05],[0.05,0.5],[0.04,1.0]],0.018,O,cs); // tail up with a hooked tip
  return g;
}

function hippo(d){ // round grey-purple body, wide muzzle, little ears; the pink jaw can open wide
  const g=new THREE.Group(),G=0x8c7284,P=0xd9958c,sw=d?20:9,sh=d?14:7,cs=d?12:6;
  part(g,loft([[-1.05,0.85,0.2,0.25],[-0.85,0.87,0.52,0.55],[-0.3,0.86,0.66,0.6],[0.3,0.86,0.66,0.6],[0.8,0.9,0.56,0.55],[1.0,0.95,0.3,0.35]],d),G,0,[0,0,0]); // round barrel body
  const n=pivot(g,[0,0.95,0.95],'x','neck');
  part(n,S(1,sw,sh),G,0,[0,0.02,0.2],[0,0,0],[0.42,0.34,0.42]);
  part(n,S(1,sw,sh),G,0,[0,-0.02,0.55],[0,0,0],[0.4,0.22,0.24]);
  for(const s of[-1,1]){part(n,S(0.07,10,8),G,0,[s*0.2,0.3,0.35]);if(d){part(n,S(0.03,8,6),0x1d1714,0,[s*0.21,0.34,0.4]);part(n,S(0.035,8,6),G,0,[s*0.12,0.18,0.72]);part(n,S(1,8,6),G,0,[s*0.25,0.33,0.15],[0,0,0],[0.05,0.06,0.03])}}
  const j=pivot(n,[0,-0.14,0.32],'x','jaw');part(j,S(1,sw,sh),P,0,[0,-0.04,0.24],[0,0,0],[0.36,0.1,0.32]);
  if(d)for(const s of[-1,1])part(j,K(0.03,0.12,6),0xefe6ce,0,[s*0.22,0.06,0.42]);
  legs4(g,d,G,0x6a5a64,0,0.47,0.48,0.38,0.55,0.6,0.22,0.2,0.16,cs);
  return g;
}

function flamingo(d){ // pink, S-shaped neck, bent black-tipped beak, long thin legs
  const g=new THREE.Group(),P=0xd9958c,Pd=0xc4706a,sw=d?16:8,sh=d?12:6,cs=d?8:5;
  part(g,S(1,sw,sh),P,0,[0,1.0,0],[0.15,0,0],[0.14,0.13,0.26]);
  for(const s of[-1,1])part(g,S(1,sw,sh),Pd,0,[s*0.11,1.02,-0.04],[0,0,0],[0.04,0.08,0.2]);
  part(g,K(0.07,0.14,6),0x2a2624,0,[0,1.02,-0.27],[-Math.PI/2,0,0],[1,1,0.4]);
  const n=pivot(g,[0,1.08,0.2],'x','neck');
  part(n,C(0.022,0.03,0.3,cs),P,0,[0,0.14,0.05],[0.4,0,0]);part(n,C(0.022,0.022,0.3,cs),P,0,[0,0.4,0.08],[-0.3,0,0]);
  part(n,S(0.055,cs,8),P,0,[0,0.56,0.04]);
  part(n,C(0.012,0.025,0.12,6),0xefe2c2,0,[0,0.54,0.12],[2.0,0,0]);part(n,K(0.013,0.06,6),0x2a2624,0,[0,0.5,0.17],[2.6,0,0]);
  if(d)for(const s of[-1,1])part(n,S(0.01,6,4),0x1d1714,0,[s*0.03,0.58,0.07]);
  for(const s of[-1,1]){const A=s>0?'A':'B',l=pivot(g,[s*0.04,0.92,0],'x','leg'+A);
    part(l,C(0.012,0.012,0.45,5),Pd,0,[0,-0.22,0]);const k=pivot(l,[0,-0.45,0],'x','knee'+A);part(k,S(0.02,6,4),Pd,0,[0,0,0]);
    part(k,C(0.011,0.011,0.45,5),Pd,0,[0,-0.225,0]);part(k,S(1,6,4),Pd,0,[0,-0.46,0.04],[0,0,0],[0.035,0.01,0.06])}
  return g;
}

// size multiplies the whole animal when drawn (birds/fish read better a bit larger than life)
// speed m/s, gait = leg cycles per metre, swing = leg swing, neck/head = how far they bend when grazing or pecking
export const SPECIES=[
  {name:'Zebra',build:zebra,size:1,speed:1.3,gait:4.5,swing:0.45,neck:1.9,head:-1.2},
  {name:'Giraffe',build:giraffe,size:1,speed:1.0,gait:2.6,swing:0.25,neck:0.3,head:-0.25},
  {name:'Bird',build:bird,size:1.8},{name:'Fish',build:fish,size:1.4},
  {name:'Cow',build:cow,size:1,speed:0.9,gait:4.2,swing:0.35,neck:0.75,head:0.25},
  {name:'Sheep',build:sheep,size:1,speed:0.9,gait:7,swing:0.4,neck:0.85,head:0},
  {name:'Chicken',build:chicken,size:1.3,speed:0.6,gait:14,swing:0.55,neck:0.9,head:0},
  {name:'Alligator',build:alligator,size:1,speed:0.5,gait:3,swing:0.5,neck:0,head:0},
  {name:'Lion',build:lion,size:1,speed:1.0,gait:3.6,swing:0.4,neck:0.3,head:-0.1},
  {name:'Capybara',build:capybara,size:1,speed:0.5,gait:7,swing:0.35,neck:0.35,head:0},
  {name:'Duck',build:d=>duck(d),size:1.3,speed:0.4,gait:10,swing:0.5,neck:0.7,head:0},
  {name:'Duckling',build:d=>duck(d,true),size:0.6,speed:0.4,gait:14,swing:0.6,neck:0.5,head:0},
  {name:'Elephant',build:elephant,size:1,speed:0.8,gait:2,swing:0.28,neck:0.2,head:0},
  {name:'Rhino',build:rhino,size:1,speed:0.9,gait:3,swing:0.3,neck:0.45,head:0},
  {name:'Warthog',build:warthog,size:1,speed:1.0,gait:7,swing:0.45,neck:0.6,head:0},
  {name:'Ostrich',build:ostrich,size:1,speed:1.4,gait:2.5,swing:0.55,neck:1.1,head:0},
  {name:'Antelope',build:antelope,size:1,speed:1.6,gait:4,swing:0.45,neck:1.7,head:-0.9},
  {name:'Monkey',build:monkey,size:1,speed:0.9,gait:6,swing:0.5,neck:0.3,head:0},
  {name:'Parrot',build:d=>smallBird(d,{body:0xb5533f,head:0xb5533f,beak:0xefe2c2,beakLen:0.05,beakW:0.035,wingA:0xb5533f,wingB:0x4f6b78,tail:0x62818b}),size:1.2,fly:true,hue:0.5},
  {name:'Toucan',build:d=>smallBird(d,{body:0x2a2624,chest:0xefe2c2,head:0x2a2624,beak:0xd89a64,beakLen:0.14,beakW:0.045,wingA:0x2a2624,wingB:0x2a2624,tail:0x2a2624}),size:1.2,fly:true,hue:0.06},
  {name:'Goat',build:goat,size:1,speed:0.8,gait:6,swing:0.4,neck:0.9,head:-0.3},
  {name:'Pig',build:pig,size:1,speed:0.6,gait:7,swing:0.35,neck:0.5,head:0},
  {name:'Donkey',build:donkey,size:1,speed:0.9,gait:5,swing:0.4,neck:1.4,head:-0.9},
  {name:'Dog',build:dog,size:1,speed:1.2,gait:7,swing:0.5,neck:0.5,head:0},
  {name:'Cat',build:cat,size:1,speed:0.7,gait:9,swing:0.45,neck:0.4,head:0},
  {name:'Hippo',build:hippo,size:1,speed:0.5,gait:3,swing:0.3,neck:0.2,head:0},
  {name:'Flamingo',build:flamingo,size:1,speed:0.5,gait:3,swing:0.4,neck:1.3,head:0}];

// babies: one rule for every animal - half the size, a head 1.35x bigger, quicker little steps. parent = grown-up's index
function babyOf(root,opt={}){
  let hp=null;root.traverse(o=>{if(!hp&&o.userData.kind==='head')hp=o});
  if(!hp)hp=root.children.find(o=>o.userData.kind==='neck');if(!hp)return root;
  const body=root.children.find(o=>o.isMesh)?.userData.col,ax=new THREE.Vector3();
  // horns, tusks, ossicones (cones / thin rods not in the body colour) shrink to small nubs, kept on their base
  hp.traverse(c=>{const t=c.geometry?.type,P=c.geometry?.parameters;if(!(t==='ConeGeometry'||t==='CylinderGeometry')||c.userData.col===body||!P)return;
    if(t==='CylinderGeometry'&&Math.max(P.radiusTop,P.radiusBottom)>P.height*0.4)return; // a disc (snout, hoof), not a horn
    ax.set(0,P.height*c.scale.y,0).applyEuler(c.rotation);c.position.addScaledVector(ax,-0.5*(1-0.4));c.scale.multiplyScalar(0.4)});
  if(opt.drop)for(const holder of[hp,hp.parent])if(holder!==root)for(const m of[...holder.children])if(m.isMesh&&opt.drop.includes(m.userData.col)){
    if(m.geometry.parameters.radius*Math.max(m.scale.x,m.scale.y,m.scale.z)<0.12)holder.remove(m);else{m.userData.col=body;m.scale.multiplyScalar(0.62)}} // a cub: mane tufts go, the mane becomes a small neck in the body colour
  const grow=(node,k)=>{for(const c of node.children){c.position.multiplyScalar(k);if(c.isMesh)c.scale.multiplyScalar(k);else grow(c,k)}};
  grow(hp,1.35);return root;
}
for(const name of['Zebra','Giraffe','Cow','Sheep','Lion','Capybara','Elephant','Rhino','Warthog','Antelope','Monkey','Goat','Pig','Donkey','Dog','Cat','Hippo']){
  const i=SPECIES.findIndex(s=>s.name===name),s=SPECIES[i],babyBuild=name==='Cow'?legacyCow:name==='Dog'?legacyDog:s.build;
  SPECIES.push({...s,name:'Baby '+name.toLowerCase(),build:d=>babyOf(babyBuild(d),name==='Lion'?{drop:[0xa8654a]}:{}),size:s.size*0.5,gait:(s.gait||5)*1.3,speed:(s.speed||1)*0.85,parent:i});
}
SPECIES[2].fly=true;SPECIES[2].hue=0.04; // storks: slight shade changes only

// eyes must sit on the face, not inside it: every small dark eye ball that is mostly hidden inside a head sphere is
// pushed straight out from that sphere's centre until about half of it shows (one rule for every animal)
const EYE=new Set([0x1d1714,0x241a16,0x1a1410]),DIRS=Array.from({length:48},(_,i)=>{const y=1-2*(i+0.5)/48,r=Math.sqrt(1-y*y),a=i*2.39996;return new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)});
function seatEyes(root){
  root.updateMatrixWorld(true);const sph=[];root.traverse(o=>{if(o.isMesh&&o.geometry.type==='SphereGeometry')sph.push(o)});
  const eyes=sph.filter(m=>EYE.has(m.userData.col)&&m.geometry.parameters.radius*Math.max(m.scale.x,m.scale.y,m.scale.z)<0.06);
  const inv=new Map(sph.map(m=>[m,m.matrixWorld.clone().invert()])),w=new THREE.Vector3(),l=new THREE.Vector3();
  const small=sph.filter(m=>m.geometry.parameters.radius*Math.max(m.scale.x,m.scale.y,m.scale.z)<0.06);
  for(const e of eyes){const r=e.geometry.parameters.radius,c=e.getWorldPosition(new THREE.Vector3());
    const group=small.filter(m=>m.parent===e.parent&&m.getWorldPosition(w).distanceTo(c)<0.05); // eye ball, pupil, highlight move together
    const hidden=p=>sph.find(m=>!group.includes(m)&&!eyes.includes(m)&&l.copy(p).applyMatrix4(inv.get(m)).length()<m.geometry.parameters.radius);
    const shown=()=>{e.updateMatrixWorld(true);let n=0;for(const d of DIRS){w.copy(d).multiplyScalar(r*1.02).applyMatrix4(e.matrixWorld);if(!hidden(w))n++}return n/DIRS.length};
    const head=hidden(c);if(!head||shown()>=0.35)continue;
    const out=c.clone().sub(head.getWorldPosition(new THREE.Vector3())).normalize(),step=r*Math.max(e.scale.x,e.scale.y,e.scale.z)*0.15;
    const toLocal=e.parent.matrixWorld.clone().invert(),p0=group.map(m=>m.position.clone()),off=new THREE.Vector3();
    for(let i=1;i<=20&&shown()<0.42;i++){off.copy(c).addScaledVector(out,step*i).applyMatrix4(toLocal).sub(e===group[0]?p0[0]:p0[group.indexOf(e)]);group.forEach((m,k)=>m.position.copy(p0[k]).add(off))}
    if(shown()<0.25)group.forEach((m,k)=>m.position.copy(p0[k]))}
}

// -> {parts:[body, ...pivot shapes], pivots:[{pos, axis, kind, parent}], tris}
export function bake(root,outline=false){
  seatEyes(root);root.updateMatrixWorld(true);
  const pivots=[];root.traverse(o=>{if(o!==root&&o.userData.kind)pivots.push(o)});
  const collect=node=>{const gs=[],inv=node.matrixWorld.clone().invert();
    node.traverse(o=>{if(!o.isMesh)return;for(let a=o.parent;a&&a!==node;a=a.parent)if(pivots.includes(a))return;
      let g=o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));g.clearGroups();if(g.index)g=g.toNonIndexed();
      const c=new THREE.Color(o.userData.col),n=g.attributes.position.count,col=new Float32Array(n*3),pat=new Float32Array(n).fill(o.userData.pat);
      for(let i=0;i<n;i++){col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}
      g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('aPat',new THREE.BufferAttribute(pat,1));gs.push(g)});
    return mergeGeometries(gs)};
  const shell=node=>{const gs=[],inv=node.matrixWorld.clone().invert();
    node.traverse(o=>{if(!o.isMesh)return;for(let a=o.parent;a&&a!==node;a=a.parent)if(pivots.includes(a))return;
      let g=o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));g.computeBoundingSphere();
      if(g.boundingSphere.radius<0.045||o.userData.noLine)return;
      for(const k of Object.keys(g.attributes))if(k!=='position')g.deleteAttribute(k);
      g=mergeVertices(g,1e-4);g.computeVertexNormals();const P=g.attributes.position,N=g.attributes.normal,w=Math.min(0.02,0.006+g.boundingSphere.radius*0.03);
      for(let i=0;i<P.count;i++)P.setXYZ(i,P.getX(i)+N.getX(i)*w,P.getY(i)+N.getY(i)*w,P.getZ(i)+N.getZ(i)*w);
      g.deleteAttribute('normal');g=g.toNonIndexed();g.computeVertexNormals();gs.push(g)});
    return gs.length?mergeGeometries(gs):null};
  const parts=[collect(root),...pivots.map(collect)],lines=outline?[shell(root),...pivots.map(shell)]:null;
  return {parts,lines,pivots:pivots.map(p=>({pos:p.position.clone(),axis:p.userData.axis,kind:p.userData.kind,parent:pivots.indexOf(p.parent)})),
    tris:parts.reduce((s,g)=>s+g.attributes.position.count/3,0)};
}

// One shared material: vertex colours plus stripes/patches painted from each part's own coordinates
// every animal mesh needs an iTint (hue shift, brightness) per instance: addTint(geometry, capacity)
export function addTint(geo,n){const a=new Float32Array(n*2);for(let i=0;i<n;i++)a[i*2+1]=1;geo.setAttribute('iTint',new THREE.InstancedBufferAttribute(a,2))}
export function animalMaterial(){
  const m=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:toonGradient()});
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 iTint;varying vec2 vTint;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTint=iTint;');
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aPat;varying float vPat;varying vec3 vLoc;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPat=aPat;vLoc=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying float vPat;varying vec3 vLoc;varying vec2 vTint;
      vec3 aHue(vec3 c,float h){const vec3 k=vec3(0.57735);float ca=cos(h*6.2832);return c*ca+cross(k,c)*sin(h*6.2832)+k*dot(k,c)*(1.0-ca);}
      vec3 aHash(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
      float aEdge(vec3 x){vec3 i=floor(x),f=fract(x);float d1=8.0,d2=8.0;
        for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 o=vec3(a,b,c),q=o+aHash(i+o)*0.8+0.1-f;float d=dot(q,q);
          if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
        return sqrt(d2)-sqrt(d1);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(vPat>0.5&&vPat<1.5){ if(sin(vLoc.z*22.0+sin(vLoc.y*6.0)*1.4)>0.2) diffuseColor.rgb=vec3(0.045,0.04,0.038); }
        else if(vPat>2.5&&vPat<3.5){ if(sin(vLoc.y*26.0+sin(vLoc.z*7.0)*0.8)>0.2) diffuseColor.rgb=vec3(0.045,0.04,0.038); }
        else if(vPat>5.5){ if(vLoc.z>0.075 && vLoc.y>0.19) diffuseColor.rgb=vec3(0.24,0.105,0.05); }
        else if(vPat>4.5){ float n=sin(vLoc.z*3.2+sin(vLoc.y*4.8))*cos(vLoc.x*4.5+vLoc.y*2.3);if(n>0.28) diffuseColor.rgb=vec3(0.058,0.044,0.034); }
        else if(vPat>3.5){ vec3 p=vLoc*2.6; float n=sin(p.x*1.3+sin(p.z*0.9))*sin(p.y*1.1+1.7)*sin(p.z*1.2+sin(p.x));
          if(n>0.1) diffuseColor.rgb=vec3(0.07,0.06,0.055); }
        else if(vPat>1.5){ if(aEdge(vLoc*3.6)>0.1) diffuseColor.rgb=vec3(0.39,0.14,0.07); }
        diffuseColor.rgb=max(aHue(diffuseColor.rgb,vTint.x)*vTint.y,0.0);`);
  };
  return m;
}
