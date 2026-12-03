// Cheaper surfaces inside exactly the retained parts of the checked Very Low replay.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {buildCompact,compactPrimitive} from './compact-version.js';
import {compactParts,surface} from './compact-parts.js';
import {describe} from './low-detail-shapes.js';
import {hiddenFaceTest} from './hidden-faces.js';
import {mergeLow} from './low-version.js';
import {lowMaterial} from './low-material.js';
const proto=g=>{const f=g.index?g.toNonIndexed():g,q={p:f.attributes.position.array.slice(),n:f.attributes.normal.array.slice()};f.dispose();if(f!==g)g.dispose();return q;};
function triangles(faces){const p=[],n=[];for(const v of faces){const normal=new THREE.Vector3(...v[1]).sub(new THREE.Vector3(...v[0])).cross(new THREE.Vector3(...v[2]).sub(new THREE.Vector3(...v[0]))).normalize();for(const q of v){p.push(...q);n.push(...normal.toArray());}}return {p,n};}
const tile=triangles([[[-.475,0,-.5],[-.5,.018,.5],[.475,0,-.5]],[[.475,0,-.5],[-.5,.018,.5],[.5,.018,.5]]]);
const dome=proto(new THREE.SphereGeometry(.5,8,3,0,Math.PI*2,0,Math.PI/2)),halfDome=proto(new THREE.SphereGeometry(.5,8,3,-Math.PI/2,Math.PI,0,Math.PI/2));
const torus=proto(new THREE.TorusGeometry(.5,.05,3,8));
const pole=proto(new THREE.CylinderGeometry(.5,.5,1,4,1,false).rotateY(Math.PI/4).translate(0,.5,0));
const beamCache=new Map();
function triangularBeam(a){
 if(beamCache.has(a))return beamCache.get(a);const axes=[0,1,2].filter(k=>k!==a),cross=[[-.5,-.5],[.5,-.5],[0,.5]],point=(end,k)=>{const p=[0,0,0];p[a]=end;p[axes[0]]=cross[k][0];p[axes[1]]=cross[k][1];return p;},faces=[];
 for(let k=0;k<3;k++){const next=(k+1)%3,A=point(-.5,k),B=point(-.5,next),C=point(.5,next),D=point(.5,k);faces.push([A,B,C],[A,C,D]);}
 faces.push([point(-.5,2),point(-.5,1),point(-.5,0)],[point(.5,0),point(.5,1),point(.5,2)]);
 // Correct the winding for each extrusion axis.
 for(const f of faces){const center=new THREE.Vector3();for(const p of f)center.add(new THREE.Vector3(...p));center.multiplyScalar(1/3);const normal=new THREE.Vector3(...f[1]).sub(new THREE.Vector3(...f[0])).cross(new THREE.Vector3(...f[2]).sub(new THREE.Vector3(...f[0])));if(normal.dot(center)<0)f.reverse();}
 const out=triangles(faces);beamCache.set(a,out);return out;
}
function cheaper(d,level){
 const e=d.e,pr=compactPrimitive(d,level);
 if(e.pr===K.TILE)return tile;
 if(e.pr===P.dome)return dome;if(e.pr===P.halfDome)return halfDome;
 if(e.pr===P.torus)return torus;
 if([P.cyl6,P.cyl8,P.cyl12,P.cyl16].includes(e.pr)&&Math.max(d.dims[0],d.dims[2])<=.15)return pole.p.length<pr.p.length?pole:pr;
 if(d.matrix&&['wood','metal'].includes(e.bucket)&&!e.role&&e.surface!==3&&e.surface!==4&&[P.box,K.ROUND].includes(e.pr)){
  const dims=d.dims.slice().sort((a,b)=>a-b),a=d.dims.indexOf(Math.max(...d.dims));
  if(dims[1]<=.15&&dims[2]>dims[1]*8&&pr.p.length>72)return triangularBeam(a);
 }
 // A free broad door/panel keeps its outline and both visible sides with one sheet.
 if(d.matrix&&e.bucket==='wood'&&!['windowFrameRelief','shutterRelief'].includes(e.role)&&d.dims[0]>.14&&d.dims[1]>.5&&d.dims[2]<.28&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize().y)<.14){
  const p=[],n=[];for(let j=0;j<pr.p.length;j+=9)if(pr.n[j+2]>.9){p.push(...pr.p.slice(j,j+9));n.push(...pr.n.slice(j,j+9));}if(p.length)return {p,n};
 }
 return pr;
}
export function buildSurfaceCompact(high,materials,options={}){
 const start=performance.now(),base=buildCompact(high,materials,options),level=base.stats.detailLevel,baseStats=base.stats;
 const parts=high.log.filter(e=>!e.loose||!['leaf','flower'].includes(e.bucket)).map(describe),selected=compactParts(parts,level),visibility=hiddenFaceTest(selected.parts.map(d=>d.e.pr===K.ROUND?{...d.e,pr:P.box}:d.e));
 if(selected.parts.length!==baseStats.retainedParts)throw Error('Retained part selection changed');
 const faces=new Map(),normalMatrix=new THREE.Matrix3(),center=high.bounds.getCenter(new THREE.Vector3()),detailTriangles={},changes={tileRows:0,smallRoundParts:0,slenderBeams:0,opposedFaces:0};
 for(let index=0;index<selected.parts.length;index++){
  const d=selected.parts[index],e=d.e,original=compactPrimitive(d,level),pr=cheaper(d,level);if(pr!==original){if(e.pr===K.TILE)changes.tileRows++;else if([P.cyl6,P.cyl8,P.cyl12,P.cyl16].includes(e.pr))changes.smallRoundParts++;else if(pr===beamCache.get(d.dims.indexOf(Math.max(...d.dims))))changes.slenderBeams++;}
  if(d.matrix)normalMatrix.getNormalMatrix(d.matrix);
  for(let j=0;j<pr.p.length;j+=9){const v=[],n=[];for(let k=0;k<3;k++){const p=new THREE.Vector3().fromArray(pr.p,j+k*3),normal=new THREE.Vector3().fromArray(pr.n,j+k*3);if(d.matrix){p.applyMatrix4(d.matrix);normal.applyMatrix3(normalMatrix).normalize();}v.push(p);n.push(normal);}
   const geometric=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));if(geometric.lengthSq()<1e-12)continue;geometric.normalize();
   if(geometric.y<-.98||visibility.hidden(index,...v)||(e.loose&&['tile','slate','wood','metal'].includes(e.bucket)&&geometric.y<-.15))continue;
   const rgb=[e.r,e.g,e.b],surfaceId=surface(e),signature=v.map(p=>p.toArray().map(x=>x.toFixed(5)).join('/')).sort().join('|')+'/'+rgb.map(x=>x.toFixed(4)).join('/')+'/'+surfaceId;
   const midpoint=v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1/3),score=geometric.y>.15?10+geometric.y:geometric.dot(midpoint.sub(center).normalize()),record={v,n,rgb,surfaceId,key:e.bucket+'/'+(d.compactRole||e.role||'body'),score,geometric,twoSided:e.bucket==='cloth'||(e.bucket==='wood'&&pr!==original&&pr.p.length===18)?1:0};
   const previous=faces.get(signature);if(previous){if(previous.geometric.dot(geometric)<-.99){changes.opposedFaces++;record.twoSided=previous.twoSided=1;}if(score>previous.score)faces.set(signature,record);}else faces.set(signature,record);
  }
 }
 const p=[],n=[],c=[],s=[],sides=[],ix=[],weld=new Map();for(const f of faces.values()){detailTriangles[f.key]=(detailTriangles[f.key]||0)+1;for(let k=0;k<3;k++){const v=f.v[k],normal=f.n[k],key=[...v.toArray(),...normal.toArray(),...f.rgb,f.surfaceId,f.twoSided].map(x=>x.toFixed(5)).join('/');let id=weld.get(key);if(id===undefined){id=p.length/3;weld.set(key,id);p.push(...v.toArray());n.push(...normal.toArray());c.push(...f.rgb);s.push(f.surfaceId);sides.push(f.twoSided);}ix.push(id);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('surfaceId',new THREE.Float32BufferAttribute(s,1));g.setAttribute('surfaceSides',new THREE.Float32BufferAttribute(sides,1));g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();
 const material=lowMaterial(materials,'surface-'+baseStats.family);material.side=THREE.DoubleSide;material.shadowSide=THREE.BackSide;material.forceSinglePass=true;
 if(!material.userData.surfaceSides){const compile=material.onBeforeCompile;material.onBeforeCompile=shader=>{compile(shader);shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float surfaceSides; varying float vSurfaceSides;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSurfaceSides=surfaceSides;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vSurfaceSides;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(!gl_FrontFacing && vSurfaceSides<0.5)discard;');};material.customProgramCacheKey=()=> 'surface-compact-palette-toon-v2';material.userData.surfaceSides=true;}
 const mesh=new THREE.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;mesh.name='surface-compact-'+baseStats.family;const group=new THREE.Group();group.add(mesh);group.name=high.group.name+'-surface-compact';
 const geometryKB=(Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+g.index.array.byteLength)/1024,stats={...baseStats,triangles:ix.length/3,geometryKB,baseTriangles:base.triangles,budget:baseStats.landmark?8000:1500,retainedParts:selected.parts.length,detailTriangles,hidden:visibility.stats,surfaceChanges:changes,elapsedMs:performance.now()-start};base.dispose();
 return {...high,log:undefined,group,triangles:stats.triangles,vertices:g.attributes.position.count,stats,bounds:new THREE.Box3().setFromObject(group),dispose(){g.dispose();}};
}

// Keep the per-surface visibility attribute while batching a family into one mesh.
export function mergeSurface(buildings,transforms=[]){
 const mesh=mergeLow(buildings,transforms),sides=[];for(const b of buildings)sides.push(...b.group.children[0].geometry.attributes.surfaceSides.array);mesh.geometry.setAttribute('surfaceSides',new THREE.Float32BufferAttribute(sides,1));return mesh;
}
