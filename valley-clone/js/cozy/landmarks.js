// Landmark families for the isolated art-quality sandbox. Geometry is seeded,
// merged by material, and uses the same construction kit as the cottages.
import * as THREE from 'three';
import { Builder, P, shade } from './builder.js';
import { makeRng, hash } from './rng.js';
import {architecturePlan} from './architecture-variation.js';
import { architectureKit as K } from './building-proof.js';
import { lantern, barrel, crate, bench, planter } from './details.js';

const { C, proto, rounded, beam, wallFaces, stoneCourses, quoins, plasterWear,
  paneWindow, archedDoor, gableRoof, chimney, timberFrame, balcony, patio } = K;
const TAU = Math.PI * 2;
const KINDS = new Set(['church','chapel','belltower','windmill','watermill','lighthouse',
  'roundtower','squaretower','guardpost','gatehouse','castle','fortifiedmanor','towershed']);

function recipe(rng, options) {
  return { wall:rng.pick(C.wall), shutter:rng.pick(C.shutter),
    door:rng.pick(['#a77543','#91613b','#b17d45']),
    blue:options.roof==='blue'||(options.roof!=='clay'&&rng()<.35), awning:'#658e89' };
}
function stone(rng) { return rng.pick(C.stone); }

function base(B,w,d,rng) {
  rounded(B,0,-.15,.1,w+1.8,.24,d+1.8,'#d5c7ad','ground');
  for(let row=0;row<3;row++)for(let i=0;i<Math.ceil(w/.65);i++)
    B.box(-w/2+(i+.5)*w/Math.ceil(w/.65),.018,d/2+.15+row*.44,
      w/Math.ceil(w/.65)-.025,.045,.40,stone(rng),{bucket:'stone'});
}
function room(B,w,d,h,s,rng,{timber=false,door=true,windows=true}={}) {
  B.boxB(0,-.06,0,w,.30,d,C.mortar,{bucket:'stone'});
  B.boxB(0,.22,0,w,h-.22,d,s.wall,{bucket:'plaster'});
  quoins(B,w,d,h,rng);
  for(const F of wallFaces(w,d)) {
    B.push(F.x,0,F.z,F.ry);
    stoneCourses(B,F.len,.03,.61,rng);
    plasterWear(B,F.len,h,rng);
    if(windows)for(const yy of h>5?[1.12,3.9]:[1.12]) {
      const n=F.len>5?2:1;
      for(let i=0;i<n;i++) {
        const x=-F.len/2+(i+.5)*F.len/n;
        if(F.id==='front'&&yy<2&&door&&Math.abs(x)<1.25)continue;
        paneWindow(B,x,yy,.80,1.12,s,rng,{shutters:true,flowers:false});
      }
    }
    if(F.id==='front'&&door)archedDoor(B,0,.23,1.18,2.27,s,rng);
    B.pop();
  }
  if(timber)timberFrame(B,w,d,2.9,h-2.9,rng);
}

// This wall has an actual extruded arch opening through its full depth.
// No dark plane or solid box occupies the opening.
function archWall(B,w,h,depth,openingW,openingH,rng,{baseY=0,col='#c7bda7'}={}) {
  const r=openingW/2,spring=openingH-r;
  const outer=new THREE.Shape();
  // The opening is a notch in the wall contour rather than a hole touching an
  // outer edge, so triangulation retains a clean, completely open threshold.
  outer.moveTo(-w/2,0);outer.lineTo(-r,0);outer.lineTo(-r,spring);
  outer.absarc(0,spring,r,Math.PI,0,true);outer.lineTo(r,0);
  outer.lineTo(w/2,0);outer.lineTo(w/2,h);outer.lineTo(-w/2,h);outer.closePath();
  const geo=new THREE.ExtrudeGeometry(outer,{depth,steps:1,bevelEnabled:false,curveSegments:12});
  geo.translate(0,baseY,-depth/2);
  B.add(proto(geo),0,0,0,1,1,1,col,0,0,0,'stone');geo.dispose();
  const n=11;
  for(const side of [-1,1]) {
    const z=side*(depth/2+.065);
    for(let i=0;i<n;i++){
      const a=i*Math.PI/n+.013,b=(i+1)*Math.PI/n-.013,R=r+.27;
      const vs=[[r*Math.cos(a),baseY+spring+r*Math.sin(a),z],
        [R*Math.cos(a),baseY+spring+R*Math.sin(a),z],
        [R*Math.cos(b),baseY+spring+R*Math.sin(b),z],
        [r*Math.cos(b),baseY+spring+r*Math.sin(b),z]];
      B.quad(...vs,stone(rng),'stone');
    }
    const rows=Math.max(2,Math.ceil(spring/.4));
    for(const sd of [-1,1])for(let row=0;row<rows;row++)
      rounded(B,sd*(r+.145),baseY+(row+.5)*spring/rows,z,.27,spring/rows-.025,.12,stone(rng),'stone');
  }
}

function archWindow(B,x,y,w,h,s,rng,{rose=false}={}) {
  B.push(x,y,.09);
  const oldSurface=B.surface;B.surface=2;
  if(rose) {
    B.add(P.torus,0,h/2,.04,w,w,.38,'#d5c7ac',0,0,0,'stone');
    B.cyl(0,h/2,-.008,w*.43,.04,'#416979',16,{rx:Math.PI/2,bucket:'glass'});
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      beam(B,[0,h/2,.065],[Math.cos(a)*w*.41,h/2+Math.sin(a)*w*.41,.065],.035,.025,'#d7c6a2','stone');
    }
    B.add(P.torus,0,h/2,.07,w*.3,w*.3,.15,'#d7c6a2',0,0,0,'stone');
  } else {
    const r=w/2,spring=h-r;
    const sh=new THREE.Shape();sh.moveTo(-r,0);sh.lineTo(r,0);sh.lineTo(r,spring);
    sh.absarc(0,spring,r,0,Math.PI,false);sh.lineTo(-r,0);sh.closePath();
    const geo=new THREE.ShapeGeometry(sh,10),glass=proto(geo);
    // Curved/tapered towers seat each glazed vertex against the wall. Seating
    // only the shape origin made its upper glass conceal the timber mullions.
    for(let i=0;i<glass.p.length;i+=9)B.tri(
      [glass.p[i],glass.p[i+1],.055],[glass.p[i+3],glass.p[i+4],.055],
      [glass.p[i+6],glass.p[i+7],.055],'#426877','glass');
    geo.dispose();
    for(const side of [-1,1])for(let i=0;i<4;i++)rounded(B,side*(r+.12),(i+.5)*spring/4,.083,.20,spring/4-.023,.14,stone(rng),'stone');
    for(let i=0;i<9;i++) {
      const a=(i+.5)*Math.PI/9;
      rounded(B,Math.cos(a)*(r+.1),spring+Math.sin(a)*(r+.1),.082,.20,.24,.14,stone(rng),'stone',a-Math.PI/2);
    }
    B.surface=3;
    B.box(0,h*.42,.075,.055,h*.84,.045,C.frame,{bucket:'wood'});
    for(const yy of [h*.30,h*.65])B.box(0,yy,.075,w,.045,.045,C.frame,{bucket:'wood'});
    B.surface=2;
    rounded(B,0,-.1,.07,w+.42,.17,.28,'#d9cbb1','stone');
  }
  B.surface=oldSurface;B.pop();
}

function tiledCone(B,r,y,height,s,rng,segments=20,rows=9) {
  const palette=s.blue?C.slate:C.roof,bucket=s.blue?'slate':'tile';
  // Use the requested circular resolution; Builder's primitive fallback would
  // otherwise substitute an eight-sided cone for a twenty-sided tiled cap.
  const core=new THREE.ConeGeometry(.5,1,segments).translate(0,.5,0);
  B.add(proto(core),0,y,0,r*2,height,r*2,shade(palette[0],.88),0,0,0,bucket);core.dispose();
  for(let row=0;row<rows;row++){
    const t0=row/rows,t1=(row+1)/rows;
    const ra=r*(1-t0)+.045,rb=r*(1-t1)+.024;
    for(let i=0;i<segments;i++){
      const shift=(row%2)*Math.PI/segments,a=i*TAU/segments+shift+.005,b=(i+1)*TAU/segments+shift-.005;
      const p=(rr,t,ang)=>[Math.cos(ang)*rr,y+height*t+.025,Math.sin(ang)*rr];
      B.quad(p(ra,t0,a),p(ra,t0,b),p(rb,t1,b),p(rb,t1,a),rng.pick(palette),bucket);
    }
  }
  B.sphere(0,y+height+.035,0,.075,.07,.075,'#b69a5d',{bucket:'metal',proto:P.sph0});
}

function pyramid(B,w,y,h,s,rng) {
  const palette=s.blue?C.slate:C.roof,bucket=s.blue?'slate':'tile',rows=9;
  for(const face of wallFaces(w,w)) {
    B.push(face.x,y,face.z,face.ry);
    for(let row=0;row<rows;row++){
      const t0=row/rows,t1=(row+1)/rows,a=w/2*(1-t0),b=w/2*(1-t1),n=Math.max(1,Math.ceil((a*2)/.40));
      for(let i=0;i<n;i++){
        const x0=-a+i*a*2/n,x1=-a+(i+1)*a*2/n;
        const top0=a>0?x0*b/a:0,top1=a>0?x1*b/a:0;
        B.quad([x0,h*t0,-w/2*t0+.028],[x1,h*t0,-w/2*t0+.028],
          [top1,h*t1,-w/2*t1+.028],[top0,h*t1,-w/2*t1+.028],rng.pick(palette),bucket);
      }
    }
    beam(B,[-w/2,0,.035],[0,h,-w/2],.075,.075,C.timber);
    B.pop();
  }
}

function flag(B,x,y,z,rng,{cross=false}={}) {
  beam(B,[x,y,z],[x,y+.87,z],.043,.043,'#967348','wood');
  if(cross){beam(B,[x-.23,y+.58,z],[x+.23,y+.58,z],.06,.06,'#b59957','metal');return;}
  const color=rng.pick(['#b65c46','#527f9a','#ba814e']);
  B.quad([x,y+.83,z],[x+.87,y+.71,z+.04],[x+.74,y+.42,z+.11],[x,y+.53,z],color,'cloth');
}
function clock(B,y,z,r=.57) {
  B.cyl(0,y,z,r,.08,'#f4e2ba',16,{rx:Math.PI/2,bucket:'solid'});
  B.add(P.torus,0,y,z+.041,r*2,r*2,.65,'#b29b6b',0,0,0,'metal');
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    B.box(Math.sin(a)*r*.79,y+Math.cos(a)*r*.79,z+.072,.027,.086,.024,'#645744',{rz:-a,bucket:'metal'});
  }
  beam(B,[0,y,z+.089],[-r*.34,y+r*.37,z+.089],.043,.024,'#65533e','metal');
  beam(B,[0,y,z+.091],[r*.44,y+r*.20,z+.091],.028,.024,'#65533e','metal');
}
function bellTower(B,x,z,w,h,s,rng,{clockFace=true,spire=true}={}) {
  w*=B.plan.width;h*=B.plan.towerHeight;
  B.push(x,0,z);B.boxB(0,.18,0,w,h-2.25,w,'#d4c6aa',{bucket:'stone'});
  quoins(B,w,w,h-2.05,rng);
  for(const F of wallFaces(w,w)) {
    B.push(F.x,0,F.z,F.ry);
    stoneCourses(B,w,.05,.73,rng);
    if(h>7.5)archWindow(B,0,2.1,.55,1.25,s,rng);
    B.pop();
  }
  const top=h-2.1;
  for(const F of wallFaces(w,w)) {
    B.push(F.x,top,F.z,F.ry);archWall(B,w,1.91,.19,w*.56,1.49,rng);B.pop();
  }
  rounded(B,0,top-.03,0,w+.27,.23,w+.27,'#b9ad93','stone');
  beam(B,[-(w/2-.1),top+1.36,0],[w/2-.1,top+1.36,0],.15,.15,C.timber);
  B.taper(0,top+.55,0,.35,.15,.62,'#b28b48',12,{bucket:'metal'});
  B.cyl(0,top+.51,0,.39,.12,'#b79758',12,{bucket:'metal'});
  B.sphere(0,top+.51,0,.06,.10,.06,'#6f6445',{bucket:'metal'});
  beam(B,[0,top+1.17,0],[0,top+1.36,0],.06,.06,'#655b46','metal');
  if(clockFace)clock(B,top-.92,w/2+.09,.49);
  pyramid(B,w+.58,h-.22,spire?3.1:1.55,s,rng);
  flag(B,0,h+(spire?2.89:1.33),0,rng,{cross:true});B.pop();
}

function roundTower(B,x,z,r,h,s,rng,{cap=false,battlements=true,door=true}={}) {
  r*=B.plan.width;h*=B.plan.towerHeight;
  B.push(x,0,z);B.cyl(0,-.055,0,r,h+.055,'#bfb69f',16,{bucket:'stone'});
  const rows=Math.ceil(h/.47),rh=h/rows,segments=18;
  // Narrow raised blocks establish the contour and masonry rhythm, while the
  // painted stone material fills broad faces. Boxes keep this shell affordable.
  for(let row=0;row<rows;row++)for(let i=0;i<segments;i++){
    const a=(i+(row%2)*.5)*TAU/segments;
    B.box(Math.sin(a)*(r+.025),(row+.5)*rh,Math.cos(a)*(r+.025),
      TAU*r/segments-.025,rh-.025,.10,stone(rng),{ry:a,bucket:'stone'});
  }
  B.cyl(0,h-.39,0,r+.22,.30,'#cdbfa3',16,{bucket:'stone'});
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    B.box(Math.sin(a)*(r+.09),h-.59,Math.cos(a)*(r+.09),.25,.45,.25,stone(rng),{ry:a,bucket:'stone'});
    if(battlements)rounded(B,Math.sin(a)*r,h+.25,Math.cos(a)*r,.48,.68,.39,stone(rng),'stone');
  }
  if(door){B.push(0,0,r+.07);B.curvedFace(()=>r,r,()=>archedDoor(B,0,.13,1.05,2.12,s,rng));B.pop();}
  for(const yy of [h*.43,h*.70])for(const a of [0,Math.PI/2,-Math.PI/2]) {
    B.push(Math.sin(a)*(r-.03),0,Math.cos(a)*(r-.03),a);B.curvedFace(()=>r,r,()=>archWindow(B,0,yy,.47,.98,s,rng));B.pop();
  }
  if(cap){
    // A solid cornice closes the clearance between tower masonry and tile cap.
    B.cyl(0,h-.045,0,r+.30,.13,'#cdbfa3',16,{bucket:'stone'});
    tiledCone(B,r+.34,h+.05,2.1,s,rng);
  }
  if(battlements)flag(B,0,h+.06,0,rng);
  B.pop();
}
function squareTower(B,x,z,w,h,s,rng,{cap=false,door=true}={}) {
  w*=B.plan.width;h*=B.plan.towerHeight;
  B.push(x,0,z);B.boxB(0,-.055,0,w,h+.055,w,'#d1c3a7',{bucket:'stone'});quoins(B,w,w,h,rng);
  for(const F of wallFaces(w,w)){
    B.push(F.x,0,F.z,F.ry);stoneCourses(B,w,.03,.85,rng);
    for(const yy of [h*.40,h*.68])archWindow(B,0,yy,.48,1.08,s,rng);
    if(F.id==='front'&&door)archedDoor(B,0,.17,1.05,2.13,s,rng);B.pop();
  }
  rounded(B,0,h-.15,0,w+.30,.25,w+.30,'#b8ac94','stone');
  for(const F of wallFaces(w,w)){B.push(F.x,0,F.z,F.ry);for(let i=0;i<4;i++){
    rounded(B,-w/2+(i+.5)*w/4,h+.34,.015,w/4*.55,.69,.38,stone(rng),'stone');
    rounded(B,-w/2+(i+.5)*w/4,h-.49,.06,.20,.44,.31,stone(rng),'stone');}B.pop();}
  if(cap){
    rounded(B,0,h+.685,0,w+.38,.12,w+.38,'#b8ac94','stone');
    pyramid(B,w+.60,h+.72,2.30,s,rng);
  }else flag(B,0,h+.08,0,rng);B.pop();
}

function wallSegment(B,length,height,rng,{gate=false}={}) {
  const thickness=.58;
  if(gate)archWall(B,length,height,thickness,2.2,2.93,rng);
  else B.boxB(0,0,0,length,height,thickness,'#c8bca3',{bucket:'stone'});
  for(const side of [-1,1]) {
    B.push(0,0,side*thickness/2,side===1?0:Math.PI);
    if(!gate)stoneCourses(B,length,.03,.63,rng);
    for(let y=.97;y<height-.25;y+=.52) {
      const n=Math.ceil(length/.67);
      for(let i=0;i<n;i++){
        const x=-length/2+(i+.5)*length/n;
        if(gate&&Math.abs(x)<1.48&&y<3.08)continue;
        B.box(x,y,.032,length/n-.033,.23,.065,stone(rng),{bucket:'stone'});
      }
    }
    B.pop();
  }
  rounded(B,0,height-.05,0,length+.08,.23,.72,'#b7aa8e','stone');
  const count=Math.max(3,Math.round(length/.85));
  for(let i=0;i<count;i++)rounded(B,-length/2+(i+.5)*length/count,height+.3,0,.43,.58,.68,stone(rng),'stone');
}

function church(B,s,rng,small=false) {
  const w=(small?4.7:6.5)*B.plan.width,d=(small?5.3:8.5)*B.plan.depth,h=(small?3.55:4.50)*B.plan.height;
  base(B,w+3,d,rng);room(B,w,d,h,s,rng,{windows:false});
  for(const F of wallFaces(w,d)){
    B.push(F.x,0,F.z,F.ry);
    if(F.id==='front'){
      archedDoor(B,0,.24,small?1.26:1.48,small?2.50:2.83,s,rng);
      if(!small)archWindow(B,0,3.33,1.05,1.05,s,rng,{rose:true});
    } else if(F.id==='right'||F.id==='left') {
      const n=small?2:3;
      for(let i=0;i<n;i++){
        const x=-F.len/2+(i+.5)*F.len/n;
        archWindow(B,x,1.27,.68,1.84,s,rng);
        if(!small){rounded(B,x-.85,1.52,.13,.26,2.6,.31,'#c7b99d','stone');}
      }
    }B.pop();
  }
  gableRoof(B,w,d,h,.75,s,rng,{frontGable:true,timber:false,attic:false,ov:.31});
  if(small)bellTower(B,-w*.26,-d*.30,1.5,6.1,s,rng,{clockFace:false,spire:false});
  else bellTower(B,-w/2-1.1,d*.18,2.3,8.95,s,rng);
  bench(B,w/2+.35,.05,d/2+.7,1.70);lantern(B,-1.5,2.2,d/2+.08,.8);
  if(small)flag(B,0,h+w*.375+.10,d/2+.02,rng,{cross:true});
  return {width:w+3,depth:d,role:small?'Small vaulted chapel':'Village church with open belfry'};
}

function windmill(B,s,rng) {
  const r=2.20*B.plan.width,h=6.75*B.plan.towerHeight;base(B,7.9,6.0,rng);
  B.taper(0,.16,0,r,1.64,h,s.wall,16,{bucket:'plaster'});
  B.cyl(0,-.06,0,r,.24,C.mortar,16,{bucket:'stone'});
  for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    B.push(Math.sin(a)*(r+.055),0,Math.cos(a)*(r+.055),a);
    stoneCourses(B,1.58,.05,.72,rng);B.pop();
  }
  B.push(0,0,r+.05);B.curvedFace(y=>r-(r-1.64)*Math.max(0,y-.16)/h,r,()=>archedDoor(B,0,.22,1.13,2.27,s,rng));B.pop();
  for(const a of [0,Math.PI/2,-Math.PI/2]){
    B.push(Math.sin(a)*1.83,0,Math.cos(a)*1.83,a);
    B.curvedFace(y=>r-(r-1.64)*Math.max(0,y-.16)/h,1.83,()=>archWindow(B,0,4.28,.63,1.06,s,rng));B.pop();
  }
  const capHeight=2.09*(.75+(B.plan.pitch-.78)/.42*.55);
  tiledCone(B,2.05,h+.19,capHeight,s,rng);
  const span=4.33*(.80+(B.plan.depth-.86)/.30*.36),sailWidth=.72+(B.plan.width-.90)/.24*.50;
  const hubY=h*(.80+(B.plan.height-.93)/.16*.06),hubZ=r-.07,angle=.17+rng()*.12;
  B.push(0,hubY,hubZ,0,0,angle);
  B.cyl(0,0,-.06,.35,.26,'#756046',12,{rx:Math.PI/2,bucket:'wood'});
  B.add(P.torus,0,0,.09,.43,.43,.44,'#a79873',0,0,0,'metal');
  for(let arm=0;arm<4;arm++){
    B.push(0,0,0,0,0,arm*Math.PI/2);
    beam(B,[0,.25,.10],[0,span,.10],.15,.16,'#8a643f');
    for(const x of [.11,sailWidth+.14])beam(B,[x,span*.235,.13],[x,span-.10,.13],.061,.062,'#9c7548');
    B.quad([.12,span*.247,.144],[sailWidth+.11,span*.268,.144],[sailWidth,span-.13,.144],[.12,span-.13,.144],'#eadcb9','cloth');
    for(let i=0;i<7;i++){
      const yy=span*.252+i*span*.113;beam(B,[.03,yy,.17],[sailWidth+.18,yy+.03,.17],.045,.045,'#a27d4b');
    }
    B.pop();
  }B.pop();
  barrel(B,-2.54,-.03,1.6,.64);return {width:Math.max(8.7,span*2+.3),depth:5.8,role:'Tapered plaster windmill with four canvas sails'};
}

function watermill(B,s,rng) {
  const w=6.5*B.plan.width,d=5.1*B.plan.depth,h=5.68*B.plan.height;base(B,10.6,7.0,rng);
  room(B,w,d,h,s,rng,{timber:true});gableRoof(B,w,d,h,.72,s,rng,{attic:true,dormer:false,ov:.42});
  chimney(B,1.93,-.86,h,2.13,rng);
  B.push(w/2+.83,2.47,0,Math.PI/2);
  const r=2.13,depth=.67,segments=24;
  for(const z of [-depth/2,depth/2])for(let i=0;i<segments;i++) {
    const a=i*TAU/segments,b=(i+1)*TAU/segments;
    const pt=(rad,ang)=>[Math.cos(ang)*rad,Math.sin(ang)*rad,z];
    B.quad(pt(r-.25,a),pt(r,a),pt(r,b),pt(r-.25,b),'#86613d','wood');
  }
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    beam(B,[Math.cos(a)*.23,Math.sin(a)*.23,0],[Math.cos(a)*(r-.15),Math.sin(a)*(r-.15),0],.16,.23,'#a47d4d');
    B.box(Math.cos(a)*r,Math.sin(a)*r,0,.43,.13,depth+.12,'#a27646',{rz:a,bucket:'wood'});
    B.sphere(Math.cos(a)*(r-.31),Math.sin(a)*(r-.31),depth/2+.023,.035,.035,.019,'#6c6754',{bucket:'metal'});
  }
  B.cyl(0,0,-.56,.33,1.1,'#765232',12,{rx:Math.PI/2,bucket:'wood'});B.pop();
  B.box(w/2+.95,-.04,0,1.56,.15,6.8,'#6d9caa',{bucket:'glass'});
  for(const sd of [-1,1])B.box(w/2+.95+sd*.92,.12,0,.37,.37,6.9,'#beb39d',{bucket:'stone'});
  barrel(B,-3.75,-.03,1.70,.72);crate(B,-3.75,-.035,2.45,.66);
  return {width:10.2,depth:7.0,role:'Half-timber watermill with open-spoke wheel and millrace'};
}

function lighthouse(B,s,rng) {
  const h=8.15*B.plan.towerHeight,rb=2.02*B.plan.width,rt=1.30;base(B,6.1,6.1,rng);
  B.taper(0,.08,0,rb,rt,h,s.wall,16,{bucket:'plaster'});
  B.cyl(0,-.06,0,rb+.10,.45,'#beb299',16,{bucket:'stone'});
  for(let row=0;row<3;row++)for(let i=0;i<18;i++){
    const a=(i+(row%2)*.5)*TAU/18,r=rb-.07*row;
    B.box(Math.sin(a)*r,.18+row*.28,Math.cos(a)*r,.61,.25,.13,stone(rng),{ry:a,bucket:'stone'});
  }
  B.push(0,0,rb+.035);B.curvedFace(y=>rb-(rb-rt)*Math.max(0,y-.08)/h,rb,()=>archedDoor(B,0,.17,1.09,2.17,s,rng));B.pop();
  for(let level=0;level<3;level++){
    const y=2.62+level*1.65,a=level*Math.PI/3,r=rb-(rb-rt)*(y+.4)/h;
    B.push(Math.sin(a)*(r+.03),0,Math.cos(a)*(r+.03),a);B.curvedFace(yy=>rb-(rb-rt)*Math.max(0,yy-.08)/h,r,()=>archWindow(B,0,y,.54,.94,s,rng));B.pop();
  }
  B.cyl(0,h,0,1.83,.23,'#b8ad93',16,{bucket:'stone'});
  const railR=1.70;
  for(let i=0;i<16;i++){
    const a=i*TAU/16,b=(i+1)*TAU/16;
    beam(B,[Math.sin(a)*railR,h+.21,Math.cos(a)*railR],[Math.sin(a)*railR,h+.99,Math.cos(a)*railR],.051,.051,'#5e655c','metal');
    for(const yy of [h+.37,h+1.0])beam(B,[Math.sin(a)*railR,yy,Math.cos(a)*railR],[Math.sin(b)*railR,yy,Math.cos(b)*railR],.048,.048,'#5e655c','metal');
  }
  const lanternR=1.04;
  B.cyl(0,h+.23,0,lanternR,1.58,'#547b83',8,{bucket:'glass'});
  for(let i=0;i<8;i++){
    const a=i*TAU/8;beam(B,[Math.sin(a)*lanternR,h+.2,Math.cos(a)*lanternR],[Math.sin(a)*lanternR,h+1.80,Math.cos(a)*lanternR],.077,.077,'#745f43','metal');
  }
  B.cyl(0,h+.87,0,.42,.50,'#e2c48d',12,{bucket:'glassLit'});
  tiledCone(B,1.39,h+1.80,1.31,{...s,blue:false},rng,16,6);
  return {width:6.1,depth:6.1,role:'Coastal lighthouse with glazed lantern and wraparound railing'};
}

function castle(B,s,rng,manor=false) {
  const w=(manor?12.1:13.5)*B.plan.width,d=(manor?9.5:11.8)*B.plan.depth;base(B,w,d,rng);
  for(const F of wallFaces(w-1.0,d-1.0)){
    B.push(F.x,0,F.z,F.ry);wallSegment(B,F.len,manor?2.8:3.5,rng,{gate:F.id==='front'});B.pop();
  }
  if(manor){
    B.push(0,0,-1.39);room(B,6.4,4.95,6.16,s,rng,{timber:true});
    gableRoof(B,6.4,4.95,6.16,.79,s,rng,{dormer:true,attic:true});
    balcony(B,0,3.25,2.48,4.55,rng);chimney(B,1.77,-.90,6.16,2.4,rng);B.pop();
    roundTower(B,-w/2+.6,d/2-.6,1.13,6.8,s,rng,{cap:true,door:false,battlements:false});
  }else{
    squareTower(B,0,-1.78,4.55,8.72,s,rng,{cap:true,door:true});
    for(const sx of [-1,1])for(const sz of [-1,1])
      roundTower(B,sx*(w/2-.6),sz*(d/2-.6),1.12,5.2,s,rng,{cap:true,door:false,battlements:false});
  }
  return {width:w,depth:d,role:manor?'Fortified manor with balcony and low courtyard walls':'Castle keep within open gate and four roofed corner turrets'};
}

function gatehouse(B,s,rng) {
  base(B,12.4,6.4,rng);
  archWall(B,5.4,5.78,3.16,2.65,3.60,rng);
  rounded(B,0,5.63,0,5.8,.21,3.45,'#b7ab93','stone');
  for(const F of wallFaces(5.4,3.16)){
    if(F.id!=='front'&&F.id!=='back')continue;
    B.push(F.x,0,F.z,F.ry);archWindow(B,0,4.16,.79,1.01,s,rng);B.pop();
  }
  gableRoof(B,5.48,3.4,5.84,.73,s,rng,{attic:false,ov:.22});
  for(const sx of [-1,1]){
    roundTower(B,sx*3.91,0,1.67,7.0,s,rng,{cap:true,battlements:false,door:false});
    B.push(sx*3.93,0,1.77);archedDoor(B,0,.16,.85,1.90,s,rng);B.pop();
    const col=sx===1?'#547d94':'#b8664c';
    const bx=sx*2.16;
    B.quad([bx,5.33,1.67],[bx+.62,5.33,1.67],[bx+.62,3.84,1.67],[bx,3.84,1.67],col,'cloth');
    B.tri([bx,3.84,1.67],[bx+.62,3.84,1.67],[bx+.31,3.52,1.67],col,'cloth');
  }
  return {width:12.4,depth:6.4,role:'Twin watchtowers around a genuinely open arched gate'};
}

function towerAnnex(B,s,rng,shed=false) {
  base(B,10.8,6.3,rng);
  roundTower(B,-2.82,0,1.74,shed?7.56:6.7,s,rng,{cap:!shed,battlements:shed});
  B.push(1.69,0,0);
  if(shed){
    const w=4.52,d=4.01,h=2.64;
    B.boxB(0,.1,0,w,h,d,'#986f47',{bucket:'wood'});
    for(const F of wallFaces(w,d)) {
      B.push(F.x,0,F.z,F.ry);
      for(let i=0;i<Math.ceil(F.len/.32);i++)B.box(-F.len/2+(i+.5)*F.len/Math.ceil(F.len/.32),h/2+.15,.028,F.len/Math.ceil(F.len/.32)-.021,h-.18,.065,shade('#a67d51',.88+rng()*.20),{bucket:'wood'});
      stoneCourses(B,F.len,.03,.37,rng);B.pop();
    }
    B.push(0,0,d/2+.065);archedDoor(B,0,.17,1.30,2.28,s,rng);B.pop();
    gableRoof(B,w,d,h+.20,.60,s,rng,{attic:false,ov:.28});
  }else{
    room(B,4.4,4.0,3.35,s,rng);gableRoof(B,4.4,4,3.35,.83,s,rng,{attic:false});
  }
  B.pop();crate(B,3.38,-.035,2.45,.68);barrel(B,4.03,-.03,1.51,.64);
  return {width:10.8,depth:6.3,role:shed?'Crenellated tower with a timber store shed':'Roofed watchtower attached to a stone guardhouse'};
}

export function buildLandmark(kind='church',seed=4217,materials,options={}) {
  if(!KINDS.has(kind))throw new Error(`Unsupported landmark kind: ${kind}`);
  const rng=makeRng(hash(seed,kind,'landmark')),B=new Builder(makeRng(hash(seed,kind,'landmark-colour')));
  B.plan=architecturePlan(kind,seed);
  B.jit=.016;B.log=options.record?[]:null;const s=recipe(rng,options);let spec;
  switch(kind){
    case 'church':spec=church(B,s,rng);break;
    case 'chapel':spec=church(B,s,rng,true);break;
    case 'belltower':base(B,6.8,6.8,rng);bellTower(B,0,0,3.10,9.65,s,rng);spec={width:6.8,depth:6.8,role:'Standalone clock and bell tower'};break;
    case 'windmill':spec=windmill(B,s,rng);break;
    case 'watermill':spec=watermill(B,s,rng);break;
    case 'lighthouse':spec=lighthouse(B,s,rng);break;
    case 'roundtower':base(B,6.3,6.3,rng);roundTower(B,0,0,2.03,8.35,s,rng);spec={width:6.3,depth:6.3,role:'Cylindrical stone tower with crenellated crown'};break;
    case 'squaretower':base(B,6.8,6.8,rng);squareTower(B,0,0,4.08,8.36,s,rng,{cap:true});spec={width:6.8,depth:6.8,role:'Square stone tower with tile cap and battlements'};break;
    case 'guardpost':spec=towerAnnex(B,s,rng);break;
    case 'gatehouse':spec=gatehouse(B,s,rng);break;
    case 'castle':spec=castle(B,s,rng);break;
    case 'fortifiedmanor':spec=castle(B,s,rng,true);break;
    case 'towershed':spec=towerAnnex(B,s,rng,true);break;
  }
  // A single flower pot provides a warm scale cue without filling a compound
  // fortress with the much heavier cottage plant arrangements.
  if(options.plants!==false&&['church','chapel','watermill','fortifiedmanor'].includes(kind))
    planter(B,-spec.width*.34,.06,spec.depth/2+.58,.61,rng);
  const group=B.finish(materials);group.name='procedural-'+kind;
  const bounds=new THREE.Box3().setFromObject(group),vertices=B.vertexCount();
  return {group,vertices,triangles:vertices/3,seed,kind,log:B.log,
    spec:{...spec,architecture:B.plan,wall:s.wall,shutter:s.shutter,roof:s.blue?'blue slate':'terracotta pan tiles'},
    height:bounds.max.y,bounds};
}
