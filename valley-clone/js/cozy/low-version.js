// Replay recorded architecture with visible roof/facade relief and vertex colours.
// No source recipes, High meshes, Optimized geometry or textures are changed.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {hiddenFaceTest} from './hidden-faces.js';
import {CATALOG,familyForSource} from './catalog.js';
import {describe,reduced,shapeInfo} from './low-detail-shapes.js';
import {lowMaterial} from './low-material.js';
import {coarseParts} from './low-detail-groups.js';
import {makeFoliageCards} from './foliage-cards.js';
import {sharedReliefTexture} from './rounded-relief.js';
import {mergedMaterial,mergedShadowMaterial,bucketRow,usesPalette} from './merged-material.js';
const browser=typeof document!=='undefined',relief=()=>browser?sharedReliefTexture():null;
export {lowMaterial,setLowStyle} from './low-material.js';
const fallback={stone:1,wood:3,plaster:5,render:5,rough:5,tile:6,slate:6};
const familyOf=kind=>familyForSource(CATALOG.find(r=>r[0]===kind)?.[3]||'core');
function keep(d){
 const e=d.e,b=e.bucket,[x,y,z]=d.dims,max=Math.max(x,y,z),mid=[x,y,z].sort((a,b)=>a-b)[1];
 if(['leaf','flower','glow'].includes(b))return false;
 if(e.surface===-1)return (['wood','stone','metal','cloth'].includes(b)&&max>1.25&&mid>.06)||(b==='solid'&&max>.18&&mid>.15)||(b==='ground'&&max>.25&&mid>.2);
 if(e.role==='shutterHardware')return false;
 if(e.role||['glass','glassLit'].includes(b))return !(max<.06||mid<.018);
 if(e.loose){const a=new THREE.Vector3().fromArray(e.loose,3).sub(new THREE.Vector3().fromArray(e.loose));const c=new THREE.Vector3().fromArray(e.loose,6).sub(new THREE.Vector3().fromArray(e.loose));return a.cross(c).length()>.002;}
 if([K.TILE,K.CAP].includes(e.pr))return true;
 // Main thin rails, lattice, frames, posts and tile ribs are architectural detail.
 if(['wood','metal','tile','slate','cloth'].includes(b)||(['render','plaster','rough'].includes(b)&&max>mid*4))return max>=.18&&mid>=.018;
 if(b==='solid')return (max>.45&&mid>.025)||(x>.3&&y>.35&&z<.08);
 if(b==='ground')return max>1.5;
 return max>=.16&&mid>=.04;
}
function foliage(parts,level){
 const cells=new Map(),cell=level>=3?.7:.46;
 for(const d of parts){if(!['leaf','flower'].includes(d.e.bucket)||d.e.loose)continue;
  const key=d.center.toArray().map(v=>Math.floor(v/cell)).join('/')+'/'+d.e.bucket;
  let g=cells.get(key);if(!g)cells.set(key,g={center:new THREE.Vector3(),color:[0,0,0],count:0,bucket:d.e.bucket,largeRadius:0});
  g.largeRadius=Math.max(g.largeRadius,Math.max(...d.dims)/2);g.center.add(d.center);for(let k=0;k<3;k++)g.color[k]+=[d.e.r,d.e.g,d.e.b][k];g.count++;
 }
 return [...cells.values()].filter(g=>g.count>=3||g.largeRadius>.4).map(g=>({center:g.center.multiplyScalar(1/g.count),color:g.color.map(c=>c/g.count),radius:Math.max(g.largeRadius>.4?g.largeRadius:0,g.bucket==='flower'?.09:Math.min(.21,cell*.43)),bucket:g.bucket}));
}
function geometry(parts,level,mid=false,merged=null,cards=false){
 const selected=coarseParts(parts.filter(keep),level,mid),visibility=hiddenFaceTest(selected.map(d=>d.e.pr===K.ROUND?{...d.e,pr:P.box}:d.e));
 const detailTriangles={};
 const p=[],n=[],c=[],s=[],rows=[],ix=[],weld=new Map(),matrix=new THREE.Matrix3();let row=0,counting=false,plantTriangles=0;
 // Each vertex carries the row of its source material, so the shared painted material can be used.
 const rowOf=bucket=>merged?bucketRow(merged,bucket||'solid'):0;
 const put=(v,normal,color,surface)=>{
  const key=[v.x,v.y,v.z,normal.x,normal.y,normal.z,...color,surface,row].map(x=>x.toFixed(5)).join('/');let i=weld.get(key);
  if(i===undefined){i=p.length/3;weld.set(key,i);p.push(v.x,v.y,v.z);n.push(normal.x,normal.y,normal.z);c.push(...color);s.push(surface);rows.push(row);}ix.push(i);
 };
 const tri=(vertices,normals,color,surface,index=-1)=>{
  const normal=vertices[1].clone().sub(vertices[0]).cross(vertices[2].clone().sub(vertices[0]));if(normal.lengthSq()<1e-12)return;
  if(normal.normalize().y<-.98)return;
  if(index>=0&&visibility.hidden(index,...vertices))return;
  if(counting){plantTriangles++;return;}
  for(let k=0;k<3;k++)put(vertices[k],normals[k],color,surface);
 };
 for(let index=0;index<selected.length;index++){
  const d=selected[index],e=d.e,pr=reduced(d,level,mid),before=ix.length;if(d.matrix)matrix.getNormalMatrix(d.matrix);row=rowOf(e.bucket);const paletted=!merged||usesPalette(e.bucket);
  for(let j=0;j<pr.p.length;j+=9){
   const vertices=[],normals=[];for(let k=0;k<3;k++){const v=new THREE.Vector3().fromArray(pr.p,j+k*3),normal=new THREE.Vector3().fromArray(pr.n,j+k*3);if(d.matrix){v.applyMatrix4(d.matrix);normal.applyMatrix3(matrix).normalize();}vertices.push(v);normals.push(normal);}
   tri(vertices,normals,[e.r,e.g,e.b],!paletted||e.surface===-1?0:e.surface||fallback[e.bucket]||0,index);
  }
  const key=e.bucket+'/'+(e.role||'body');detailTriangles[key]=(detailTriangles[key]||0)+(ix.length-before)/3;
 }
 // With plant cards the simple plant shapes are only counted (the Very Low budget still uses that number).
 counting=cards;const plants=foliage(parts,level);const foliageGeo=new THREE.OctahedronGeometry(.5,0),foliagePr={p:foliageGeo.attributes.position.array,n:foliageGeo.attributes.normal.array};for(const plant of plants){const pr=foliagePr;row=rowOf(plant.bucket);for(let j=0;j<pr.p.length;j+=9){const v=[],normal=[];for(let k=0;k<3;k++){v.push(new THREE.Vector3().fromArray(pr.p,j+k*3).multiplyScalar(plant.radius*2).add(plant.center));normal.push(new THREE.Vector3().fromArray(pr.n,j+k*3));}tri(v,normal,plant.color,0);}}
 foliageGeo.dispose();
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('surfaceId',new THREE.Float32BufferAttribute(s,1));if(merged)g.setAttribute('bucketId',new THREE.Float32BufferAttribute(rows,1));g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();
 return {geometry:g,triangles:ix.length/3,legacyTriangles:ix.length/3+plantTriangles,retainedParts:selected.length,plantClusters:plants.length,hidden:visibility.stats,detailTriangles};
}
export function buildLow(high,materials,options={}){
 if(!high.log)throw Error('Low requires record:true.');
 const start=performance.now(),parts=high.log.filter(e=>!e.loose||!['leaf','flower'].includes(e.bucket)).map(describe),size=high.bounds.getSize(new THREE.Vector3());
 const label=CATALOG.find(r=>r[0]===high.kind)?.[1]||'',landmark=/castle|church|cathedral|temple|pagoda|mosque|tower|fortified|chapel|gate/i.test(label),reference=options.optimizedTriangles;
 const budget=Math.min(landmark?Infinity:10000,reference?Math.floor(reference*.9):landmark?24000:10000);
 // Plants: the same picture cards as Optimized (pass options.cards to share them). Outside a browser the old simple shapes are used.
 const merged=mergedMaterial(materials,relief()),ownCards=options.cards===undefined&&browser,cards=options.cards===undefined?(browser?makeFoliageCards(high.log,materials):null):options.cards,useCards=!!cards;
 const mid=!!options.mid;let level=mid?4:options.level??0,result=geometry(parts,level,mid,merged,useCards);
 // Simplify every tile/panel consistently before considering any detail removal.
 while(!mid&&options.level===undefined&&result.legacyTriangles>budget&&level<4){result.geometry.dispose();result=geometry(parts,++level,mid,merged,useCards);}
 const group=new THREE.Group(),family=familyOf(high.kind),mesh=new THREE.Mesh(result.geometry,merged);if(browser)mesh.customDepthMaterial=mergedShadowMaterial(materials,relief());let cardTriangles=0;const source=cards?.group.children[0];mesh.name=`${mid?'mid':'low'}-${family}`;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);group.name=high.group.name+(mid?'-mid':'-low');
 if(source?.geometry.attributes.position.count){const plant=new THREE.Mesh(source.geometry,source.material);plant.name=source.name;plant.castShadow=plant.receiveShadow=true;plant.customDepthMaterial=source.customDepthMaterial;plant.customDistanceMaterial=source.customDistanceMaterial;group.add(plant);cardTriangles=(source.geometry.index?source.geometry.index.count:source.geometry.attributes.position.count)/3;}
 const g=result.geometry,geometryKB=(Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+g.index.array.byteLength)/1024;
 const stats={triangles:result.triangles+cardTriangles,meshTriangles:result.triangles,legacyTriangles:result.legacyTriangles,cardTriangles,drawCalls:cardTriangles?2:1,geometryKB,textureMB:0,family,sourceParts:high.log.length,retainedParts:result.retainedParts,plantClusters:result.plantClusters,detailTriangles:result.detailTriangles,hidden:result.hidden,detailLevel:level,budget,referenceTriangles:reference??null,landmark,elapsedMs:performance.now()-start};
 return {...high,log:undefined,group,triangles:stats.triangles,vertices:g.attributes.position.count,stats,bounds:new THREE.Box3().setFromObject(group),dispose(){g.dispose();if(ownCards)cards.dispose();}};
}
// Medium level: Low's parts with cheaper shapes, for the 25-50 m range.
export const buildMid=(high,materials,options={})=>buildLow(high,materials,{...options,mid:true});
export function mergeLow(buildings,transforms=[]){
 if(!buildings.length)throw Error('No Low buildings to merge.');const family=buildings[0].stats.family;
 if(buildings.some(b=>b.stats.family!==family))throw Error('A row must use one family.');
 const p=[],n=[],c=[],s=[],rows=[],ix=[];let offset=0;
 buildings.forEach((b,i)=>{const g=b.group.children[0].geometry,M=transforms[i]||new THREE.Matrix4(),N=new THREE.Matrix3().getNormalMatrix(M);
  for(let j=0;j<g.attributes.position.count;j++){p.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.position,j).applyMatrix4(M).toArray());n.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.normal,j).applyMatrix3(N).normalize().toArray());c.push(g.attributes.color.getX(j),g.attributes.color.getY(j),g.attributes.color.getZ(j));s.push(g.attributes.surfaceId.getX(j));if(g.attributes.bucketId)rows.push(g.attributes.bucketId.getX(j));}
  for(const index of g.index.array)ix.push(index+offset);offset+=g.attributes.position.count;
 });
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('surfaceId',new THREE.Float32BufferAttribute(s,1));if(rows.length)g.setAttribute('bucketId',new THREE.Float32BufferAttribute(rows,1));g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();
 const mesh=new THREE.Mesh(g,buildings[0].group.children[0].material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
