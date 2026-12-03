// Primitive replay, without mesh decimation. Every component, colour and
// transform comes from the high build's log. Foliage cards own their atlas.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {makeFoliageCards} from './foliage-cards.js';
import {bakeSurfaces} from './surface-baking.js';
import {RELIEF_BLOCK,sharedReliefTexture} from './rounded-relief.js';
import {mergedMaterial,mergedShadowMaterial,bucketRow,usesPalette,TWO_SIDED} from './merged-material.js';
import {hiddenFaceTest} from './hidden-faces.js';

const proto=g=>{const n=g.index?g.toNonIndexed():g;return {p:n.attributes.position.array,n:n.attributes.normal.array};};
function frontBevel(){
  const p=[],n=[],a=.425,b=.5,z=.5,back=-.5;
  const front=[[-a,-b,z],[a,-b,z],[b,-a,z],[b,a,z],[a,b,z],[-a,b,z],[-b,a,z],[-b,-a,z]];
  function face(v){const A=new THREE.Vector3(...v[0]),normal=new THREE.Vector3(...v[1]).sub(A).cross(new THREE.Vector3(...v[2]).sub(A)).normalize();
    for(let i=1;i<v.length-1;i++)for(const q of [v[0],v[i],v[i+1]]){p.push(...q);n.push(...normal.toArray());}}
  face(front);face([[-b,-b,back],[-b,b,back],[b,b,back],[b,-b,back]]);
  face([front[0],[-b,-b,back],[b,-b,back],front[1]]);
  face([front[2],[b,-b,back],[b,b,back],front[3]]);
  face([front[4],[b,b,back],[-b,b,back],front[5]]);
  face([front[6],[-b,b,back],[-b,-b,back],front[7]]);
  for(const [i,j,q] of [[1,2,[b,-b,back]],[3,4,[b,b,back]],[5,6,[-b,b,back]],[7,0,[-b,-b,back]]])face([front[i],q,front[j]]);
  return {p:new Float32Array(p),n:new Float32Array(n)};
}
const BEVEL=frontBevel();
const tileCache=new Map();
function tile(edge){
  if(tileCache.has(edge))return tileCache.get(edge);
  const p=[],n=[],cols=3,rows=1;
  const point=(x,t)=>[(x/cols-.5)*(.95+.05*t),.07*Math.sin(x/cols*Math.PI)+.018*t*t,t-.5];
  function tri(a,b,c){const normal=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    for(const q of [a,b,c]){p.push(...q);n.push(...normal.toArray());}}
  for(let x=0;x<cols;x++){const a=point(x,0),b=point(x+1,0),c=point(x,1),d=point(x+1,1);tri(a,c,b);tri(b,c,d);}
  if(edge)for(const t of [0,1])for(let x=0;x<cols;x++){
    const a=point(x,t),b=point(x+1,t),c=[b[0],-.024,b[2]],d=[a[0],-.024,a[2]];
    if(t){tri(b,a,d);tri(b,d,c);}else{tri(a,b,c);tri(a,c,d);}
  }
  // Perimeter tiles retain closed ends and sides; interior sides overlap.
  if(edge)for(const sd of [-1,1]){const a=point(sd<0?0:cols,0),b=point(sd<0?0:cols,1),c=[b[0],-.024,b[2]],d=[a[0],-.024,a[2]];tri(a,b,c);tri(a,c,d);}
  const out={p:new Float32Array(p),n:new Float32Array(n)};tileCache.set(edge,out);return out;
}
const cylinders={};
for(const [from,to] of [[12,8],[16,12]])cylinders[from]=proto(new THREE.CylinderGeometry(.5,.5,1,to).translate(0,.5,0));
const torus=proto(new THREE.TorusGeometry(.5,.05,4,12));
const ridgeCap=proto(new THREE.CylinderGeometry(.15,.15,1,6,1,false).rotateZ(Math.PI/2));
const boundsCache=new WeakMap();
function smallTile(pr){
  if(!boundsCache.has(pr)){let lowY=Infinity,highY=-Infinity,spanZ=0;for(let i=0;i<pr.p.length;i+=3){lowY=Math.min(lowY,pr.p[i+1]);highY=Math.max(highY,pr.p[i+1]);spanZ=Math.max(spanZ,Math.abs(pr.p[i+2]));}boundsCache.set(pr,lowY>=-.001&&highY<.15&&spanZ>.49);}
  return boundsCache.get(pr);
}
function reduction(e){
  if(['glass','glassLit'].includes(e.bucket))return e.pr;
  if(e.pr===K.TILE)return tile(e.role==='edgeTile');
  if(e.pr===K.CAP)return ridgeCap;
  if(e.pr===K.ROUND)return e.bucket==='wood'?P.box:RELIEF_BLOCK;
  if(e.pr===P.sph1&&e.bucket==='metal'&&e.m&&Math.max(Math.hypot(...e.m.slice(0,3)),Math.hypot(...e.m.slice(4,7)),Math.hypot(...e.m.slice(8,11)))<.07)return P.sph0;
  if(e.pr===P.sph2)return P.sph1;
  if(e.pr===P.torus)return torus;
  if(e.pr===P.cyl12)return cylinders[12];
  if(e.pr===P.cyl16)return cylinders[16];
  if(['tile','slate'].includes(e.bucket)&&smallTile(e.pr))return tile(true);
  return e.pr;
}
const fallback={stone:1,wood:3,plaster:5,render:5,tile:6,slate:6};
export function measuredTriangles(group){let n=0;group.traverse(m=>{if(m.isMesh)n+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});return n;}
export function optimizeMatched(high,materials){
  if(!high.log)throw Error('Matched optimization requires record:true.');
  const start=performance.now(),cards=makeFoliageCards(high.log,materials),surfaces=bakeSurfaces(high.log,materials),merged=mergedMaterial(materials,sharedReliefTexture()),visibility=hiddenFaceTest(high.log),buckets={},group=new THREE.Group();
  const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),v=new THREE.Vector3(),normal=new THREE.Vector3();
  for(let i=0;i<high.log.length;i++){
    if(cards.consumedEntries.has(i)||surfaces.consumedEntries.has(i))continue;
    // All solid parts share one mesh and one material; only the see-through glow stays apart.
    const e=high.log[i],name=e.bucket||'solid',own=name==='glow',key=own?name:'main',b=buckets[key]??= {p:[],n:[],c:[],s:[],uv:[],id:[],bucket:name,own};
    const row=own?0:bucketRow(merged,name,e.pr===K.ROUND),surfaceId=own||usesPalette(name)?e.surface||fallback[name]||0:0,both=!own&&TWO_SIDED.has(name);
    const pr=e.loose?{p:e.loose,n:[...e.n,...e.n,...e.n]}:reduction(e);
    if(!e.loose){matrix.fromArray(e.m);normalMatrix.getNormalMatrix(matrix);}
    for(let j=0;j<pr.p.length;j+=9){
      const vertices=[],normals=[];
      for(let k=0;k<3;k++){
        v.fromArray(pr.p,j+k*3);normal.fromArray(pr.n,j+k*3);
        if(!e.loose){v.applyMatrix4(matrix);normal.applyMatrix3(normalMatrix).normalize();}
        vertices.push(v.clone());normals.push(normal.clone());
      }
      // Glass is replayed byte-for-byte, including concealed box faces.
      if(!['glass','glassLit'].includes(name)&&visibility.hidden(i,...vertices))continue;
      for(let k=0;k<3;k++){
        const v=vertices[k],normal=normals[k],offset=(j/3+k)*2;
        b.p.push(v.x,v.y,v.z);b.n.push(normal.x,normal.y,normal.z);b.c.push(e.r,e.g,e.b);b.s.push(surfaceId);b.id.push(row);
        b.uv.push(pr.uv?.[offset]||0,pr.uv?.[offset+1]||0);
      }
      // Cloth is seen from both sides: add the back as its own face.
      if(both)for(const k of [0,2,1]){
        const v=vertices[k],normal=normals[k],offset=(j/3+k)*2;
        b.p.push(v.x,v.y,v.z);b.n.push(-normal.x,-normal.y,-normal.z);b.c.push(e.r,e.g,e.b);b.s.push(surfaceId);b.id.push(row);
        b.uv.push(pr.uv?.[offset]||0,pr.uv?.[offset+1]||0);
      }
    }
  }
  for(const [name,b] of Object.entries(buckets)){
    const g=new THREE.BufferGeometry(),count=b.p.length/3;
    g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));g.setAttribute('surfaceId',new THREE.Float32BufferAttribute(b.s,1));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));g.setAttribute(b.own?'texId':'bucketId',new THREE.Float32BufferAttribute(b.own?new Float32Array(count):b.id,1));
    g.computeBoundingBox();g.computeBoundingSphere();const mesh=new THREE.Mesh(g,b.own?materials[b.bucket]||materials.solid:merged);mesh.name=name;
    mesh.castShadow=name!=='glow';if(!b.own)mesh.customDepthMaterial=mergedShadowMaterial(materials,sharedReliefTexture());mesh.receiveShadow=true;group.add(mesh);
  }
  cards.group.visible=cards.group.children[0].geometry.attributes.position.count>0;group.add(cards.group,surfaces.group);group.name=high.group.name+'-optimized';
  const triangles=measuredTriangles(group),stats={highTriangles:measuredTriangles(high.group),triangles,
    reduction:1-triangles/high.triangles,elapsedMs:performance.now()-start,foliage:cards.stats,surfaces:surfaces.stats,visibility:visibility.stats,
    buckets:group.children.filter(m=>m.isMesh).map(m=>({name:m.name,triangles:measuredTriangles(m)}))};
  return {...high,group,triangles,stats,cards,dispose(){for(const mesh of group.children)if(mesh.isMesh)mesh.geometry.dispose();cards.dispose();surfaces.dispose();},bounds:new THREE.Box3().setFromObject(group)};
}
