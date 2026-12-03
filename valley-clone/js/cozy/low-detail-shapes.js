// Geometry reductions shared by every recipe. All detail remains real geometry.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {roundShape} from './low-shapes.js';
const cache=new WeakMap(),tiles=new Map(),cloths=new WeakMap();
const proto=g=>{const n=g.index?g.toNonIndexed():g,out={p:n.attributes.position.array.slice(),n:n.attributes.normal.array.slice()};n.dispose();if(n!==g)g.dispose();return out;};
const dome=proto(new THREE.SphereGeometry(.5,12,6,0,Math.PI*2,0,Math.PI/2));
const halfDome=proto(new THREE.SphereGeometry(.5,12,6,-Math.PI/2,Math.PI,0,Math.PI/2));
const torus=proto(new THREE.TorusGeometry(.5,.05,3,12));
const capSource=proto(new THREE.CylinderGeometry(.15,.15,1,6,1,false).rotateZ(Math.PI/2)),cap={p:[],n:[]};
for(let i=0;i<capSource.p.length;i+=9)if(capSource.n[i+1]>-.05){cap.p.push(...capSource.p.slice(i,i+9));cap.n.push(...capSource.n.slice(i,i+9));}
export function shapeInfo(pr){
 if(cache.has(pr))return cache.get(pr);
 const box=new THREE.Box3(),v=new THREE.Vector3();for(let i=0;i<pr.p.length;i+=3)box.expandByPoint(v.fromArray(pr.p,i));
 const size=box.getSize(new THREE.Vector3());let radius=Infinity;for(let i=0;i<pr.p.length;i+=3)radius=Math.min(radius,Math.hypot(pr.p[i],pr.p[i+1]));
 const info={box,size,ring:Math.abs(size.x-size.y)<.06&&size.z<size.x*.25&&radius>size.x*.35};cache.set(pr,info);return info;
}
function tile(cols,lip){
 const key=cols+'/'+lip;if(tiles.has(key))return tiles.get(key);
 const p=[],n=[],q=(x,t)=>[(x/cols-.5)*(.95+.05*t),.07*Math.sin(x/cols*Math.PI)+.018*t*t,t-.5];
 const tri=(a,b,c)=>{const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();for(const x of [a,b,c]){p.push(...x);n.push(...v.toArray());}};
 for(let x=0;x<cols;x++){const a=q(x,0),b=q(x+1,0),c=q(x,1),d=q(x+1,1);tri(a,c,b);tri(b,c,d);}
 if(lip)for(let x=0;x<cols;x++){const a=q(x,1),b=q(x+1,1),c=[b[0],-.024,b[2]],d=[a[0],-.024,a[2]];tri(b,a,d);tri(b,d,c);}
 const out={p:new Float32Array(p),n:new Float32Array(n)};tiles.set(key,out);return out;
}
const front={p:[],n:[]};
for(let i=0;i<P.box.p.length;i+=9)if(P.box.n[i+2]>.9){front.p.push(...P.box.p.slice(i,i+9));front.n.push(...P.box.n.slice(i,i+9));}
const panel={p:[],n:[]};
for(let i=0;i<P.box.p.length;i+=9)if(P.box.n[i+2]>.9||P.box.n[i+1]>.9){panel.p.push(...P.box.p.slice(i,i+9));panel.n.push(...P.box.n.slice(i,i+9));}
const woodPanel={p:[],n:[]};for(let i=0;i<P.box.p.length;i+=9)if(Math.abs(P.box.n[i+2])>.9||P.box.n[i+1]>.9){woodPanel.p.push(...P.box.p.slice(i,i+9));woodPanel.n.push(...P.box.n.slice(i,i+9));}
const top={p:[],n:[]},side={p:[],n:[]},panelTop={p:[],n:[]};
for(let i=0;i<P.box.p.length;i+=9){if(P.box.n[i]>.9){side.p.push(...P.box.p.slice(i,i+9));side.n.push(...P.box.n.slice(i,i+9));}if(P.box.n[i+1]>.9){top.p.push(...P.box.p.slice(i,i+9));top.n.push(...P.box.n.slice(i,i+9));}if(P.box.n[i+1]>.9||P.box.n[i+2]>.9){panelTop.p.push(...P.box.p.slice(i,i+9));panelTop.n.push(...P.box.n.slice(i,i+9));}}
export function describe(e,index){
 if(e.loose){const b=new THREE.Box3(),v=new THREE.Vector3();for(let i=0;i<9;i+=3)b.expandByPoint(v.fromArray(e.loose,i));return {e,index,box:b,dims:b.getSize(new THREE.Vector3()).toArray(),center:b.getCenter(new THREE.Vector3())};}
 const matrix=new THREE.Matrix4().fromArray(e.m),s=shapeInfo(e.pr),sc=[0,1,2].map(i=>new THREE.Vector3().setFromMatrixColumn(matrix,i).length());
 return {e,index,matrix,dims:s.size.toArray().map((v,i)=>v*sc[i]),center:s.box.getCenter(new THREE.Vector3()).applyMatrix4(matrix)};
}
// Medium level: one flat sheet per roof tile (own colour kept) and a plain face per wall stone.
const flatTile=(()=>{const p=[],n=[],q=[[-.475,.03,-.5],[-.5,.048,.5],[.475,.03,-.5],[.475,.03,-.5],[-.5,.048,.5],[.5,.048,.5]],v=new THREE.Vector3(0,1,-.018).normalize();for(const x of q){p.push(...x);n.push(...v.toArray());}return {p:new Float32Array(p),n:new Float32Array(n)};})();
const stoneFace=(()=>{const a=.455,p=[],n=[];for(const x of [[-a,-a,.5],[a,-a,.5],[a,a,.5],[-a,-a,.5],[a,a,.5],[-a,a,.5]]){p.push(...x);n.push(0,0,1);}return {p,n};})();
const bevels=new Map();
function masonryPanel(sides){
 if(bevels.has(sides))return bevels.get(sides);const p=[],n=[];
 const quad=q=>{const normal=new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0]))).normalize();for(const i of [0,1,2,0,2,3]){p.push(...q[i]);n.push(...normal.toArray());}};
 const a=.425,b=.5,z=.5,back=.425;
 quad([[-a,-a,z],[a,-a,z],[a,a,z],[-a,a,z]]);
 quad([[-a,a,z],[a,a,z],[b,b,back],[-b,b,back]]);
 if(sides){quad([[a,-a,z],[b,-b,back],[b,b,back],[a,a,z]]);quad([[-a,a,z],[-b,b,back],[-b,-b,back],[-a,-a,z]]);}
 const out={p,n};bevels.set(sides,out);return out;
}
export function reduced(d,level=0,mid=false){
 const e=d.e,pr=e.pr;if(e.loose)return {p:e.loose,n:[...e.n,...e.n,...e.n]};
 if(e.bucket==='cloth'&&Math.min(...shapeInfo(pr).size.toArray())<.0001){
  if(!cloths.has(pr)){const p=[],n=[];for(let j=0;j<pr.p.length;j+=9){p.push(...pr.p.slice(j,j+9));n.push(...pr.n.slice(j,j+9));for(const k of [0,2,1]){p.push(...pr.p.slice(j+k*3,j+k*3+3));n.push(...Array.from(pr.n.slice(j+k*3,j+k*3+3),v=>-v));}}cloths.set(pr,{p,n});}return cloths.get(pr);
 }
 if(pr===K.TILE)return mid?flatTile:tile(2,e.role==='edgeTile'&&level===0);
 if(pr===K.CAP)return cap;
 if(['glass','glassLit'].includes(e.bucket)&&pr===P.box){const axis=d.dims.indexOf(Math.min(...d.dims));return axis===1?top:axis===0?side:front;}
 if(pr===K.ROUND){
  if(e.bucket==='stone'&&d.dims[2]<.22&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize().y)<.12)return mid?stoneFace:masonryPanel(level<3);
  if(e.role==='pavingInterior')return {p:top.p,n:top.n};
  if(e.role==='pavingEdge')return panelTop;
  if(level>=1&&d.dims[2]<(level>=3?.46:.21)&&d.dims[0]>.035&&d.dims[1]>.035&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize().y)<.12)return e.bucket==='wood'&&e.role!=='windowFrameRelief'&&e.role!=='shutterRelief'&&d.dims[0]>.14&&d.dims[1]>.5?woodPanel:panel;
  return P.box;
 }
 if(pr===P.box&&level>=1&&d.dims[2]<.16&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize().y)<.12&&['wood','stone'].includes(e.bucket))return e.bucket==='wood'&&e.role!=='windowFrameRelief'&&e.role!=='shutterRelief'&&d.dims[0]>.14&&d.dims[1]>.5?woodPanel:panel;
 if(pr===P.dome)return dome;if(pr===P.halfDome)return halfDome;
 if([P.sph1,P.sph2,...P.lump].includes(pr))return P.sph0;
 if(pr===P.torus)return torus;
 if([P.cyl12,P.cyl16].includes(pr))return e.bucket==='metal'&&Math.max(d.dims[0],d.dims[2])<.12?P.cyl6:P.cyl8;
 if(pr===P.cone12)return P.cone8;
 const info=shapeInfo(pr),ys=new Set();for(let i=1;i<pr.p.length;i+=3)ys.add(pr.p[i].toFixed(4));
 if(ys.size===2&&info.box.min.y>=-.001&&info.box.max.y<=1.001&&info.size.x>.8&&info.size.z>.8&&pr.p.length>200){
  if(!info.taper){let bottom=0,top=0;for(let i=0;i<pr.p.length;i+=3){const r=Math.hypot(pr.p[i],pr.p[i+2]);if(pr.p[i+1]<.1)bottom=Math.max(bottom,r);else top=Math.max(top,r);}info.taper=proto(new THREE.CylinderGeometry(top,bottom,1,10,1,false).translate(0,.5,0));}return info.taper;
 }
 return roundShape(pr)?.pr||pr;
}



