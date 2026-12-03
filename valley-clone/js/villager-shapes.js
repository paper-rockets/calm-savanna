// Ghibli-style villagers: soft hair, small eyes, pink cheeks, rounded shoulders, elbows and knees, cel shading + outline.
// Variety without many draws: a set of body SHAPES (hair, hat, clothes cut, build, carried item) and, per person,
// eight colour slots (skin, hair, shirt, lower, shoes, hat, accent, item) picked from the game palette and fed to
// the shader per instance. Two levels: detailed (close) and simple (further away).
// Moving parts are pivot Groups tagged {axis, kind}, nested where needed (elbow in arm, knee in leg).
import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {toonGradient} from './toon.js';
import {isVillagerPilot,buildVillagerPilot} from './villager-pilot.js';
import {bakeRig} from './villager-rig.js';
export {isVillagerPilot} from './villager-pilot.js';

const S=(r,w,h,ps=0,pl=Math.PI*2,ts=0,tl=Math.PI)=>new THREE.SphereGeometry(r,w,h,ps,pl,ts,tl);
const C=(rt,rb,h,s)=>new THREE.CylinderGeometry(rt,rb,h,s);
const B=(x,y,z)=>new THREE.BoxGeometry(x,y,z);
// col = a fixed colour (number) or a slot name below
const SLOT={skin:1,hair:2,shirt:3,lower:4,shoes:5,hat:6,accent:7,item:8};
function part(parent,geo,col,p=[0,0,0],r=[0,0,0],s=[1,1,1],line=true){
  const m=new THREE.Mesh(geo);m.userData={col,line};m.position.fromArray(p);m.rotation.set(r[0],r[1],r[2]);m.scale.fromArray(s);parent.add(m);return m}
function pivot(parent,p,axis,kind){const g=new THREE.Group();g.position.fromArray(p);g.userData={axis,kind};parent.add(g);return g}

// ---- colours: all from the game's palette families (js/cozy-palette.js) plus natural skin/hair ----
const LIST={
  skin:[0xf6d2b0,0xeec09a,0xd9a07a,0xb57d58,0x9a6446,0x6e4630],
  hair:[0x2a1d18,0x3b2a20,0x5a3622,0x8a5a32,0xb07a3a,0x1c1c24],
  grey:[0xd3c7ae,0xc4b79d,0xe9dcc0],
  shirt:[0xefe6ce,0xefe2c2,0xe9dcc0,0xb5533f,0xc9794f,0xd89a64,0x5f7a68,0x62818b,0x7d8f95,0xa894b3,0xd9958c,0xe4c56b,0x8c7284,0xb9c8c5],
  lower:[0x62818b,0x4f6b78,0x5f7a68,0x6a6f8c,0x9c6a50,0xa8654a,0x7a6b66,0x8a8f94,0xb5533f,0xc4906e],
  shoes:[0x4a3a30,0x3a3432,0x7a6b66,0x4f6b78,0x9c6a50],
  hat:[0xd89a64,0xdba67a,0xc4906e,0xe4c56b,0xb5533f,0x62818b,0x5f7a68,0xefe6ce,0xa894b3],
  accent:[0xb5533f,0x9c6a50,0xefe6ce,0x62818b,0xe4c56b,0xd9958c,0x6b5440],
  item:[0xc4906e,0xb87858,0xdba67a,0x9c6a50],
};
export const PALETTE=[...new Set(Object.values(LIST).flat())];
const IDX=new Map(PALETTE.map((c,i)=>[c,i]));
const pick=(rnd,list)=>IDX.get(list[Math.floor(rnd()*list.length)]);
// one person's eight colour slots -> palette indices
export function randomColours(rnd,shape){
  return [pick(rnd,LIST.skin),pick(rnd,shape.grey?LIST.grey:LIST.hair),pick(rnd,LIST.shirt),pick(rnd,LIST.lower),
    pick(rnd,LIST.shoes),pick(rnd,LIST.hat),pick(rnd,LIST.accent),pick(rnd,LIST.item)];
}

// ---- body shapes (our own designs): hair, hat, lower cut, top cut, build, carried item ----
export const SHAPES=[
  {name:'Farmer',hair:'short',hat:'straw',lower:'trousers',top:'tee',build:'adult',item:'basket'},
  {name:'Woman, long hair',hair:'long',hat:null,lower:'dress',top:'long',build:'adult',item:null},
  {name:'Worker',hair:'short',hat:'cap',lower:'trousers',top:'long',build:'stout',item:'sack'},
  {name:'Grandma',hair:'bun',hat:'scarf',lower:'skirt',top:'long',build:'short',item:'basket',grey:true},
  {name:'Boy',hair:'short',hat:'cap',lower:'trousers',top:'tee',build:'kid',item:null},
  {name:'Girl',hair:'ponytail',hat:null,lower:'dress',top:'tee',build:'kid',item:null},
  {name:'Baker',hair:'bob',hat:'beret',lower:'skirt',top:'apron',build:'adult',item:'basket'},
  {name:'Grandpa',hair:'bald',hat:null,lower:'trousers',top:'vest',build:'stout',item:null,grey:true},
  {name:'Tall farmer',hair:'short',hat:'straw',lower:'trousers',top:'vest',build:'tall',item:'bucket'},
  {name:'Milkmaid',hair:'ponytail',hat:'scarf',lower:'trousers',top:'apron',build:'adult',item:'bucket'},
  {name:'Teen',hair:'bob',hat:null,lower:'trousers',top:'long',build:'teen',item:null},
  {name:'Lady in straw hat',hair:'long',hat:'straw',lower:'dress',top:'tee',build:'adult',item:null},
  {name:'Farmer with shovel',hair:'short',hat:'straw',lower:'trousers',top:'overalls',build:'adult',item:'shovel'},
  {name:'Farmer with hoe',hair:'short',hat:'straw',lower:'trousers',top:'overalls',build:'adult',item:'hoe'},
  {name:'Farmer with pitchfork',hair:'short',hat:'cap',lower:'trousers',top:'overalls',build:'stout',item:'pitchfork'},
  {name:'Fisherman',hair:'short',hat:'souwester',lower:'trousers',top:'tunic',build:'stout',item:'rod'},
  {name:'Fisherwoman',hair:'ponytail',hat:'cap',lower:'trousers',top:'long',build:'adult',item:'net'},
  {name:'Fisher boy',hair:'short',hat:'souwester',lower:'trousers',top:'tee',build:'kid',item:'rod'},
  {name:'Farm woman',hair:'bun',hat:'scarf',lower:'skirt',top:'apron',build:'adult',item:'basket'},
  // warm-climate clothes for savanna villages (same faces and bodies as everyone else; only the clothes change)
  {name:'Head wrap, wrap skirt',hair:'short',hat:'wrap',lower:'skirt',top:'tee',build:'adult',item:'basket',warm:true},
  {name:'Long tunic',hair:'short',hat:null,lower:'trousers',top:'tunic',build:'tall',item:null,warm:true},
  {name:'Herder with sash',hair:'short',hat:null,lower:'trousers',top:'sash',build:'adult',item:null,warm:true},
  {name:'Wrap dress',hair:'bun',hat:'wrap',lower:'dress',top:'long',build:'adult',item:'bucket',warm:true},
  {name:'Farmer with shovel (warm)',hair:'short',hat:'wrap',lower:'trousers',top:'tunic',build:'adult',item:'shovel',warm:true},
  {name:'Child, wrap skirt',hair:'ponytail',hat:null,lower:'skirt',top:'tee',build:'kid',item:null,warm:true},
];
const BUILD={adult:{k:1,w:1,head:0.82},stout:{k:1,w:1.18,head:0.82},tall:{k:1.07,w:0.97,head:0.8},short:{k:0.93,w:1.05,head:0.84},kid:{k:0.75,w:1,head:1},teen:{k:0.9,w:0.95,head:0.9}};

// d = detailed
// work = the 'working' build: both hands come in to grip a shovel/hoe/pitchfork held in the middle (used only while
// digging or hoeing); otherwise the tool hangs at the side in one hand (standing, walking)
export function buildVillager(d,shape,work=false){
  if(isVillagerPilot(shape))return buildVillagerPilot(d,shape,work);
  const O=shape,b=BUILD[O.build],g=new THREE.Group(),root=g,seg=d?14:7,cs=d?12:6,W=b.w;g.userData.scale=b.k;
  const skirt=O.lower==='skirt'||O.lower==='dress',bareArm=O.top==='tee',top=O.lower==='dress'?'lower':'shirt';
  // hips + legs (knee in each leg)
  part(root,C(0.15*W,0.17*W,0.16,cs),O.lower==='dress'?'lower':'lower',[0,0.84,0],[0,0,0],[1,1,0.8]);
  for(const s of[-1,1]){
    const A=s>0?'A':'B',l=pivot(root,[s*0.085*W,0.8,0],'x','leg'+A);
    part(l,C(0.07*W,0.06,0.4,cs),skirt?'skin':'lower',[0,-0.2,0]);
    part(l,S(0.07*W,cs,8),skirt?'skin':'lower',[0,0,0]);
    const kn=pivot(l,[0,-0.4,0],'x','knee'+A);part(kn,S(0.06,cs,8),skirt?'skin':'lower',[0,0,0]);
    part(kn,C(0.055,0.045,0.34,cs),skirt?'skin':'lower',[0,-0.17,0]);
    part(kn,S(1,seg,6),'shoes',[0,-0.36,0.035],[0,0,0],[0.065,0.05,0.11]);
  }
  if(skirt)part(root,C(0.16*W,0.28*W,O.lower==='dress'?0.38:0.34,cs),'lower',[0,0.72,0]);
  // torso with shoulders (wider at the top, flatter front to back)
  part(root,C(0.2*W,0.16*W,0.42,cs),top,[0,1.07,0],[0,0,0],[1,1,0.72]);
  part(root,S(1,seg,8,0,Math.PI*2,0,Math.PI/2),top,[0,1.27,0],[0,0,0],[0.2*W,0.07,0.145*W]);
  for(const s of[-1,1])part(root,S(0.085,seg,8),top,[s*0.19*W,1.23,0]);
  if(O.lower!=='dress')part(root,C(0.168*W,0.168*W,0.045,cs),'accent',[0,0.885,0],[0,0,0],[1,1,0.73]); // belt
  if(O.top==='apron')part(root,new THREE.CylinderGeometry(0.178*W,0.25*W,0.52,cs,1,true,-0.95,1.9),'accent',[0,0.86,0],[0,0,0],[1,1,0.8]);
  if(O.top==='overalls'){part(root,new THREE.CylinderGeometry(0.203*W,0.172*W,0.24,cs,1,true,-0.75,1.5),'lower',[0,1.0,0],[0,0,0],[1,1,0.74]); // bib
    for(const s of[-1,1])part(root,B(0.035,0.2,0.32*W),'lower',[s*0.1*W,1.2,0],[0,0,0],[1,1,0.74])} // straps
  if(O.top==='tunic')part(root,C(0.2*W,0.25*W,0.62,cs),'shirt',[0,0.86,0],[0,0,0],[1,1,0.78]); // long loose tunic to the knee
  if(O.top==='sash')part(root,new THREE.CylinderGeometry(0.205*W,0.205*W,0.08,cs,1,true),'accent',[0,1.08,0],[0,0,0.75],[1,1.05,0.76]); // cloth band wrapping diagonally
  if(O.top==='vest'){part(root,C(0.205*W,0.165*W,0.4,cs,),'accent',[0,1.07,0],[0,0,0],[1.02,1,0.74]);}
  // arms: shoulder -> elbow -> hand
  for(const s of[-1,1]){
    const A=s>0?'A':'B',arm=pivot(root,[s*0.21*W,1.22,0],'x','arm'+A);
    const twoH=work&&(O.item==='shovel'||O.item==='hoe'||O.item==='pitchfork'); // two-handed grip: both hands come in to the handle
    const sp=twoH?-0.13:skirt||O.top==='tunic'?0.07:0.025; // arms hang further out over wide skirts so the hands stay outside them
    part(arm,C(0.058,0.052,0.27,cs),bareArm?'skin':top,[s*sp/2,-0.13,0],[0,0,s*Math.atan2(sp,0.27)]);
    const el=pivot(arm,[s*sp,-0.27,0],'x','elbow'+A);part(el,S(0.051,cs,8),bareArm?'skin':top,[0,0,0]);
    part(el,C(0.048,0.042,0.23,cs),O.top==='long'||O.top==='apron'?top:'skin',[0,-0.115,0]);
    part(el,S(0.055,seg,8),'skin',[0,-0.255,0.01]);
    if(s>0&&O.item==='basket'){part(el,C(0.09,0.07,0.09,cs),'item',[0,-0.33,0.05]);if(d)part(el,new THREE.TorusGeometry(0.065,0.01,6,cs,Math.PI),'item',[0,-0.285,0.05],[0,Math.PI/2,0],[1,1,1],false)}
    if(s>0&&O.item==='bucket'){part(el,C(0.085,0.07,0.13,cs),0x8a8f94,[0,-0.36,0.03]);if(d)part(el,new THREE.TorusGeometry(0.075,0.008,6,cs,Math.PI),0x6a6f73,[0,-0.3,0.03],[0,Math.PI/2,0],[1,1,1],false)}
    if(s>0&&O.item==='shovel'){{const X=twoH?-(0.21*W-0.13):0,Y=twoH?0.259:0,Z=twoH?0.009:0; // working: shovel centred between both hands, first hand low on the shaft
      part(el,C(0.017,0.017,1.2,6),0x9c6a50,[X,-0.32+Y,0.05+Z],[0.25,0,0]);
      if(d)part(el,B(0.1,0.02,0.02),0x9c6a50,[X,0.27+Y,0.2+Z],[0.25,0,0]);part(el,B(0.17,0.24,0.02),0x8a8f94,[X,-0.98+Y,-0.12+Z],[0.25,0,0])}}
    if(s>0&&O.item==='rod'){ // carried pointing forward and a little down; seated, the arm lifts it out over the water
      part(el,C(0.006,0.014,2.0,6),0x9c6a50,[0,-0.671,0.929],[2.0,0,0],[1,1,1],false);
      part(el,C(0.003,0.003,0.6,3),0xe9dcc0,[0,-1.087,1.838],[2.0-Math.PI/2+0.5,0,0],[1,1,1],false)}
    if(s<0&&O.item==='net')part(el,S(1,seg,8),'accent',[0.02,0.1,-0.17],[0.3,0,0],[0.13,0.18,0.1]);
    if(s>0&&(O.item==='hoe'||O.item==='pitchfork')){const X=twoH?-(0.21*W-0.13):0,Y=twoH?0.193:0,Z=twoH?0.029:0; // handle held at a slant (working: centred between both hands)
      part(el,C(0.017,0.017,1.4,6),0x9c6a50,[X,-0.26+Y,0.05+Z],[0.35,0,0]);
      if(O.item==='hoe')part(el,B(0.16,0.012,0.09),0x8a8f94,[X,-0.9+Y,-0.18+Z],[0.35,0,0]);
      else for(let i=-1;i<=1;i++)part(el,C(0.007,0.004,0.18,4),0x8a8f94,[X+i*0.04,-0.99+Y,-0.22+Z],[0.35,0,0],[1,1,1],false)}
    if(s<0&&O.item==='sack')part(el,S(1,seg,8),'item',[0,-0.15,-0.16],[0,0,0],[0.15,0.2,0.12]);
  }
  // head on a neck
  part(root,C(0.045,0.05,0.1,cs),'skin',[0,1.33,0]);
  const h=pivot(root,[0,1.36,0],'x','head'),hg=new THREE.Group();h.add(hg);hg.scale.setScalar(b.head);
  part(hg,S(1,d?20:9,d?16:7),'skin',[0,0.2,0],[0,0,0],[0.215,0.23,0.205]);
  for(const s of[-1,1])part(hg,S(0.045,8,6),'skin',[s*0.205,0.18,0]); // ears
  // Ghibli face: small dark oval eyes, soft brows, pink cheeks, small mouth
  for(const s of[-1,1]){
    part(hg,S(1,d?10:6,d?8:4),0x241a16,[s*0.072,0.19,0.188],[0,s*0.35,0],[0.022,0.032,0.012],false);
    if(d){part(hg,S(0.007,6,4),0xffffff,[s*0.066,0.2,0.2],[0,0,0],[1,1,1],false);
      part(hg,B(0.045,0.01,0.01),'hair',[s*0.075,0.243,0.19],[0,s*0.3,s*-0.08],[1,1,1],false);
      part(hg,S(1,8,6),0xf0a0a0,[s*0.12,0.13,0.165],[0,s*0.6,0],[0.035,0.018,0.01],false)} // cheeks
  }
  if(d){part(hg,B(0.035,0.009,0.01),0x8a3a30,[0,0.105,0.195],[0,0,0],[1,1,1],false);part(hg,S(0.013,6,4),0xe8a890,[0,0.15,0.207],[0,0,0],[1,1,1],false)}
  // Ghibli hair hugs the head: a cap over the top and back with a high front hairline, a few soft locks on the forehead,
  // thin locks in front of the ears. Scarves and head wraps hide the hair underneath.
  const covered=O.hat==='scarf'||O.hat==='wrap';
  if(!covered){
    if(O.hair!=='bald'){
      part(hg,S(1,d?22:10,d?10:5,0,Math.PI*2,0,Math.PI*0.42),'hair',[0,0.2,0],[0,0,0],[0.228,0.243,0.218]); // cap over the whole top, hairline above the brows
      part(hg,S(1,d?16:8,d?8:4,-Math.PI/2-1.45,2.9,Math.PI*0.3,Math.PI*0.44),'hair',[0,0.2,0],[0,0,0],[0.229,0.244,0.219]); // back of the head down to the nape
      if(d)for(let i=0;i<4;i++){const x=(i-1.5)*0.065;part(hg,S(1,8,6),'hair',[x,0.315-Math.abs(x)*0.25,0.165-Math.abs(x)*0.2],[0.6,0,-x*2],[0.055,0.035,0.045])} // forehead locks
      for(const s2 of[-1,1])part(hg,S(1,d?8:5,d?8:4),'hair',[s2*0.198,0.2,0.07],[0,0,0],[0.03,0.08,0.045]); // locks in front of the ears
    }else part(hg,S(1,d?12:6,d?8:4),'hair',[0,0.17,-0.12],[0,0,0],[0.2,0.09,0.11]); // hair left round the back
    if(O.hair==='long')part(hg,C(0.19,0.23,0.4,cs),'hair',[0,0.06,-0.08],[0,0,0],[1,1,0.55]);
    if(O.hair==='bob')part(hg,S(1,d?18:8,d?12:6),'hair',[0,0.15,-0.06],[0,0,0],[0.245,0.17,0.2]);
    if(O.hair==='bun')part(hg,S(0.09,seg,8),'hair',[0,0.43,-0.1]);
    if(O.hair==='ponytail'){part(hg,S(0.05,seg,6),'accent',[0,0.3,-0.21]);part(hg,S(1,seg,8),'hair',[0,0.18,-0.27],[0.3,0,0],[0.07,0.17,0.07])}
  }
  // hats
  if(O.hat==='straw'){ // rounded crown sitting down over the hair + wide brim drooping at the edge
    const brim=new THREE.LatheGeometry([new THREE.Vector2(0.2,0.012),new THREE.Vector2(0.33,-0.005),new THREE.Vector2(0.43,-0.05),new THREE.Vector2(0.435,-0.065),new THREE.Vector2(0.33,-0.022),new THREE.Vector2(0.2,-0.008)],d?28:12);
    part(hg,brim,'hat',[0,0.335,0],[-0.06,0,0]);
    part(hg,S(0.215,d?20:9,d?10:5,0,Math.PI*2,0,Math.PI/2),'hat',[0,0.33,-0.005],[-0.06,0,0],[1,0.8,1]);
    if(d)part(hg,C(0.214,0.216,0.04,20),'accent',[0,0.35,-0.005],[-0.06,0,0],[1,1,1],false);
  }
  if(O.hat==='cap'){part(hg,S(0.235,d?18:8,8,0,Math.PI*2,0,Math.PI/2),'hat',[0,0.27,0]);part(hg,C(0.13,0.13,0.02,d?16:8),'hat',[0,0.28,0.19],[0,0,0],[1,1,1.3])}
  if(O.hat==='wrap'){part(hg,S(0.24,d?18:8,d?10:6,0,Math.PI*2,0,Math.PI*0.6),'hat',[0,0.24,-0.02],[-0.3,0,0],[1,1.05,1]);part(hg,S(1,d?14:7,d?10:5),'hat',[0,0.43,-0.04],[-0.3,0,0],[0.2,0.13,0.18])} // head wrap
  if(O.hat==='souwester'){part(hg,S(0.225,d?18:8,d?10:5,0,Math.PI*2,0,Math.PI/2),'hat',[0,0.33,-0.01],[0,0,0],[1,0.85,1]);
    part(hg,new THREE.LatheGeometry([new THREE.Vector2(0.21,0.01),new THREE.Vector2(0.3,-0.05),new THREE.Vector2(0.34,-0.1),new THREE.Vector2(0.335,-0.115),new THREE.Vector2(0.28,-0.07),new THREE.Vector2(0.2,-0.01)],d?24:10),'hat',[0,0.355,-0.04],[-0.3,0,0])} // brim tipped up at the front, down at the back
  if(O.hat==='beret')part(hg,S(1,d?18:8,8),'hat',[0.02,0.37,-0.02],[-0.15,0,0.15],[0.21,0.06,0.2]);
  if(O.hat==='scarf'){part(hg,S(1,d?22:10,d?12:6,0,Math.PI*2,0,Math.PI*0.6),'hat',[0,0.2,-0.005],[-0.5,0,0],[0.24,0.255,0.232]); // headscarf hugging the head
    part(hg,S(1,8,6),'hat',[0,0.08,-0.21],[0,0,0],[0.06,0.05,0.04]);if(d)part(hg,S(1,8,6),'hat',[0,0.0,-0.2],[0.3,0,0],[0.04,0.08,0.025])} // knot + tail at the back
  // waist joint: torso, arms and head ride on a 'spine' pivot at the hips so people can bend forward
  const spine=pivot(root,[0,0.85,0],'x','spine');g.updateMatrixWorld(true);
  part(spine,S(1,cs,8),top,[0,0.06,0],[0,0,0],[0.172*W,0.12,0.13*W]); // rounded waist: no gap opens when bending
  for(const o of [...root.children])if(o!==spine&&o.position.y>=0.95&&!(o.userData.kind||'').startsWith('leg'))spine.attach(o);
  return g;
}

// -> {parts, lines, pivots:[{pos,axis,kind,parent}], tris, scale}; parts[0] = body, parts[i+1] = pivot i's shapes
export function bake(root,outline=false){
  if(root.userData.pilot)return bakeRig(root,outline);
  root.updateMatrixWorld(true);
  const pivots=[];root.traverse(o=>{if(o.userData.kind)pivots.push(o)});
  const collect=(node,lines)=>{const gs=[],inv=node.matrixWorld.clone().invert();
    node.traverse(o=>{if(!o.isMesh)return;for(let a=o.parent;a&&a!==node;a=a.parent)if(pivots.includes(a))return;
      if(lines&&!o.userData.line)return;
      let g=o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));
      if(lines){ // outline shell: pushed out along the normals, drawn inside out
        g.deleteAttribute('uv');g.deleteAttribute('normal');g=mergeVertices(g,1e-4);g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal;
        for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*0.009,p.getY(i)+n.getY(i)*0.009,p.getZ(i)+n.getZ(i)*0.009);
        g=g.toNonIndexed();g.computeVertexNormals();
      }else{
        const fixed=typeof o.userData.col==='number',c=new THREE.Color(fixed?o.userData.col:0xffffff),n=g.attributes.position.count;
        const col=new Float32Array(n*3),slot=new Float32Array(n).fill(fixed?0:SLOT[o.userData.col]);
        for(let i=0;i<n;i++){col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}
        g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('aSlot',new THREE.BufferAttribute(slot,1));g=g.index?g.toNonIndexed():g;
      }
      gs.push(g)});
    return gs.length?mergeGeometries(gs):new THREE.BufferGeometry()};
  const nodes=[root,...pivots],parts=nodes.map(n=>collect(n,false)),lines=outline?nodes.map(n=>collect(n,true)):null;
  const triCount=g=>(g.attributes.position?g.attributes.position.count:0)/3;
  return {parts,lines,pivots:pivots.map(p=>({pos:p.position.clone(),axis:p.userData.axis,kind:p.userData.kind,parent:pivots.indexOf(p.parent)})),
    tris:parts.reduce((s,g)=>s+triCount(g),0),scale:root.userData.scale||1};
}
// per-person colours live in two instanced attributes (slots 1-4, 5-8); call before drawing with capacity n
export function addColourSlots(geo,n){geo.setAttribute('iColA',new THREE.InstancedBufferAttribute(new Float32Array(n*4),4));geo.setAttribute('iColB',new THREE.InstancedBufferAttribute(new Float32Array(n*4),4))}
export function setColours(geo,i,c){const a=geo.attributes.iColA.array,b=geo.attributes.iColB.array;a.set([c[0],c[1],c[2],c[3]],i*4);b.set([c[4],c[5],c[6],c[7]],i*4)}

// cel shading with the app's own toon steps; slot colours looked up from the palette per person
export function villagerMaterials(){
  const data=new Float32Array(PALETTE.length*4);PALETTE.forEach((h,i)=>{const c=new THREE.Color(h);data.set([c.r,c.g,c.b,1],i*4)});
  const pal=new THREE.DataTexture(data,PALETTE.length,1,THREE.RGBAFormat,THREE.FloatType);pal.needsUpdate=true;
  const body=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:toonGradient()});
  body.onBeforeCompile=s=>{s.uniforms.uPal={value:pal};s.uniforms.uPalN={value:PALETTE.length};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aSlot;attribute vec4 iColA;attribute vec4 iColB;uniform sampler2D uPal;uniform float uPalN;')
      .replace('#include <color_vertex>',`#include <color_vertex>
        if(aSlot>0.5){float id=aSlot<1.5?iColA.x:aSlot<2.5?iColA.y:aSlot<3.5?iColA.z:aSlot<4.5?iColA.w:aSlot<5.5?iColB.x:aSlot<6.5?iColB.y:aSlot<7.5?iColB.z:iColB.w;
          vColor.rgb*=texture2D(uPal,vec2((id+0.5)/uPalN,0.5)).rgb;}`)};
  return {body,line:new THREE.MeshBasicMaterial({color:0x1a1410,side:THREE.BackSide})};
}

// ---- actions: angle for each joint while doing something (null = joint keeps its walking/standing value) ----
const smooth=(a,b,u)=>a+(b-a)*(u*u*(3-2*u));
function keys(u,list){for(let i=0;i<list.length-1;i++){const[t0,v0]=list[i],[t1,v1]=list[i+1];if(u<=t1)return smooth(v0,v1,(u-t0)/(t1-t0))}return list[list.length-1][1]}
export const SIT={legA:-1.45,legB:-1.45,kneeA:1.45,kneeB:1.45};
// two-handed tool: the second hand grips the handle 0.3 m above the first (tool tilted by tilt in the elbow frame);
// two-link reach in the y-z plane from the shoulder gives the second arm and elbow angles
function twoHand(k,aA,eA,tilt){
  const L1=0.27,L2=0.255,c=Math.cos(tilt),n=Math.sin(tilt),rot=(y,z,f)=>[y*Math.cos(f)-z*Math.sin(f),y*Math.sin(f)+z*Math.cos(f)];
  const [py,pz]=rot(-0.255+0.3*c,0.01+0.3*n,aA+eA),Ty=-L1*Math.cos(aA)+py,Tz=-L1*Math.sin(aA)+pz,d=Math.hypot(Ty,Tz);
  const eB=-Math.acos(Math.max(-1,Math.min(1,(d*d-L1*L1-L2*L2)/(2*L1*L2))));
  return k==='elbowB'?eB:Math.atan2(-Tz,-Ty)-Math.atan2(L2*Math.sin(eB),L1+L2*Math.cos(eB));
}
export const WORK_ITEMS=['shovel','hoe','pitchfork'],WORK_ACTS=['dig','hoe']; // these use the working build
export const ACTIONS=['dig','hoe','cast','reel','pull','talk','listen','buy','sell','walk','run','drive','pilot','boat','row'];
export function actionAngle(act,k,t,ph){
  const u=x=>((t+ph)/x)%1,aA=kk=>actionAngle(act,kk,t,ph);
  switch(act){
    case'walk':case'run':{const run=act==='run',w=t*(run?9:5)+ph,s=Math.sin(w),c=Math.cos(w),amp=run?.85:.48;
      if(k==='legA')return s*amp;if(k==='legB')return -s*amp;
      if(k==='kneeA')return Math.max(0,-c)*(run?1.3:.72);if(k==='kneeB')return Math.max(0,c)*(run?1.3:.72);
      if(k==='armA')return -s*(run?.7:.4);if(k==='armB')return s*(run?.7:.4);
      if(k==='elbowA'||k==='elbowB')return run?-1.15:-.25;
      if(k==='spine')return (run?.12:.025)+.025*Math.sin(w*2);if(k==='head')return -.035;return 0}
    case'drive':case'pilot':case'boat':case'row':{if(SIT[k]!=null)return SIT[k];const w=t+ph,side=k.endsWith('A')?1:-1;
      if(k==='armA'||k==='armB')return act==='row'?-.6-.48*Math.sin(w*2):act==='boat'?-.15:-(act==='pilot'?1.05:1.2)+side*.035*Math.sin(w*.7);
      if(k==='elbowA'||k==='elbowB')return act==='row'?-.8+.42*Math.sin(w*2+.6):act==='boat'?-.75:-.35+side*.04*Math.sin(w*.7);
      if(k==='spine')return act==='row'?.12*Math.sin(w*2):.025*Math.sin(w*(act==='boat'?1.4:.7));
      if(k==='head')return .045*Math.sin(w*.65);return 0}

    case'hoe':{const v=u(1.7); // lift the hoe over the head, swing it down while bending, pull back
      if(k==='armA')return keys(v,[[0,-0.7],[0.45,-2.5],[0.6,-0.45],[0.8,-0.6],[1,-0.7]]);
      if(k==='armB'||k==='elbowB')return twoHand(k,aA('armA'),aA('elbowA'),0.35);
      if(k==='elbowA')return keys(v,[[0,-0.6],[0.45,-0.3],[0.6,-0.2],[1,-0.6]]);
      if(k==='spine')return keys(v,[[0,0.1],[0.45,-0.03],[0.6,0.3],[0.8,0.22],[1,0.1]]);
      if(k==='head')return keys(v,[[0,0.2],[0.45,-0.1],[0.6,0.35],[1,0.2]]);
      if(k==='legA')return -0.25;if(k==='kneeA')return 0.3;if(k==='kneeB')return 0.15;return null}
    case'dig':{const v=u(3.2); // push the blade in, lever the handle back, lift the soil low in front, flick it forward, back down
      // (the blade always stays below the hands: tool angle = arm + elbow + 0.25 never goes past about -1.1)
      if(k==='armA')return keys(v,[[0,-0.45],[0.22,-0.35],[0.42,-0.55],[0.62,-0.75],[0.74,-0.95],[0.84,-0.8],[1,-0.45]]);
      if(k==='elbowA')return keys(v,[[0,-0.35],[0.22,-0.3],[0.42,-0.6],[0.62,-0.5],[0.74,-0.25],[0.84,-0.4],[1,-0.35]]);
      if(k==='armB'||k==='elbowB')return twoHand(k,aA('armA'),aA('elbowA'),0.25);
      if(k==='spine')return keys(v,[[0,0.25],[0.22,0.38],[0.42,0.3],[0.62,0.12],[0.74,0.08],[0.84,0.12],[1,0.25]]);
      if(k==='legA')return keys(v,[[0,-0.25],[0.12,-0.45],[0.22,-0.4],[0.42,-0.2],[1,-0.25]]);   // foot up onto the blade, then back
      if(k==='kneeA')return keys(v,[[0,0.35],[0.12,0.75],[0.22,0.55],[0.42,0.3],[1,0.35]]);
      if(k==='kneeB')return keys(v,[[0,0.2],[0.22,0.35],[0.62,0.15],[1,0.2]]);
      if(k==='head')return keys(v,[[0,0.35],[0.42,0.4],[0.74,0.15],[1,0.35]]);return null}
    case'cast':{const v=u(14),w=(t+ph)*0.9; // rod back over the shoulder, whip it forward, then wait calmly (a throw every ~14 s)
      if(k==='armA')return keys(v,[[0,-0.95],[0.08,-2.9],[0.12,-1.1],[0.2,-1.0],[0.97,-1.0],[1,-0.95]])+(v>0.2?0.04*Math.sin(w*3):0);
      if(k==='elbowA')return keys(v,[[0,-0.4],[0.08,-1.4],[0.12,-0.2],[0.2,-0.4],[1,-0.4]]);
      if(k==='armB')return -0.5;if(k==='elbowB')return -0.9;
      if(k==='spine')return keys(v,[[0,0.05],[0.08,-0.15],[0.12,0.2],[0.25,0.05],[1,0.05]]);
      if(k==='head')return v>0.2?0.08*Math.sin(w):null;return null}
    case'reel':{ // sitting: rod held out, the other hand winds the reel
      if(SIT[k]!=null)return SIT[k];const w=(t+ph)*7;
      if(k==='armA')return -0.75;if(k==='elbowA')return -0.45;
      if(k==='armB')return -0.6+0.12*Math.sin(w);if(k==='elbowB')return -1.1+0.25*Math.cos(w);
      if(k==='head')return 0.12;return null}
    case'pull':{const v=u(2.2); // sitting: a fish bites, the rod is pulled up and back, then let forward again
      if(SIT[k]!=null)return SIT[k];
      if(k==='armA'||k==='armB')return keys(v,[[0,-0.9],[0.35,-0.25],[0.55,-0.3],[1,-0.9]]);
      if(k==='elbowA'||k==='elbowB')return keys(v,[[0,-0.3],[0.35,-1.3],[1,-0.3]]);
      if(k==='spine')return keys(v,[[0,0.06],[0.35,-0.15],[1,0.06]]);return null}
    case'talk':{const v=u(2.6),w=(t+ph)*3; // hand gestures while speaking, nodding
      if(k==='armA')return -0.5-0.35*Math.max(0,Math.sin(w));if(k==='elbowA')return -1.0-0.35*Math.sin(w*1.3);
      if(k==='armB')return keys(v,[[0,-0.1],[0.5,-0.45],[1,-0.1]]);if(k==='elbowB')return keys(v,[[0,-0.3],[0.5,-0.9],[1,-0.3]]);
      if(k==='head')return 0.08*Math.sin(w*1.7);if(k==='spine')return 0.03*Math.sin(w*0.7);return null}
    case'listen':{const w=(t+ph)*1.4; // arms folded-ish, slow nods
      if(k==='armA'||k==='armB')return -0.35;if(k==='elbowA'||k==='elbowB')return -1.5;
      if(k==='head')return 0.1+0.1*Math.max(0,Math.sin(w*2));return null}
    case'buy':{const v=u(5); // reach out with a coin, take the goods back
      if(k==='armA')return keys(v,[[0,-0.2],[0.25,-1.25],[0.5,-1.25],[0.7,-0.6],[1,-0.2]]);
      if(k==='elbowA')return keys(v,[[0,-0.3],[0.25,-0.15],[0.5,-0.15],[0.7,-1.0],[1,-0.3]]);
      if(k==='head')return 0.15;if(k==='spine')return keys(v,[[0,0.02],[0.3,0.12],[1,0.02]]);return null}
    case'sell':{const v=u(5); // behind the stall: hand the goods over, take the coin
      if(k==='armB')return keys(v,[[0,-0.4],[0.3,-1.2],[0.55,-1.2],[0.75,-0.4],[1,-0.4]]);
      if(k==='elbowB')return keys(v,[[0,-1.0],[0.3,-0.2],[0.55,-0.2],[1,-1.0]]);
      if(k==='armA')return -0.3;if(k==='elbowA')return -1.2;if(k==='head')return 0.2;if(k==='spine')return 0.1;return null}
  }
  return null;
}
