// A procedural geometry study using the original generator's unchanged Builder.
import { capFloors } from './floor-limit.js';
// All surface/shape variation comes from the seed. No illustrated building sprites.
import * as THREE from 'three';
import { Builder, P, shade } from './builder.js';
import { makeRng, hash } from './rng.js';
import {architecturePlan} from './architecture-variation.js';
import { flowerBox, planter, vine, barrel, crate, lantern, hangingSign, bench } from './details.js';

const C = {
  wall: ['#f6e7ce', '#f3dfba', '#f7edda', '#e7dabf'],
  stone: ['#beb59f', '#d2c5a9', '#b1aca0', '#c7bda9', '#daceb6', '#b9b4a6'],
  roof: ['#c96542', '#d87348', '#cb5739', '#d67b4e', '#b95b3e', '#df8652'],
  slate: ['#426f86', '#567e90', '#3e657e', '#607f91', '#487488'],
  shutter: ['#367a7c', '#447f98', '#527f6b', '#377080'],
  timber: '#715037', wood: '#987044', frame: '#b48951', dark: '#51473c', mortar: '#c2b7a2'
};

function proto(g) {
  const n = g.index ? g.toNonIndexed() : g;
  return { p: n.attributes.position.array, n: n.attributes.normal.array };
}
function roundedUnit() {
  // 44 triangles: broad faces, twelve bevels, eight clipped corners.
  // The prototype is reused, so modeled masonry stays inexpensive.
  const points=[],normals=[],a=.425,b=.5;
  function face(poly){
    const center=new THREE.Vector3();for(const v of poly)center.add(new THREE.Vector3(...v));center.multiplyScalar(1/poly.length);
    let n=new THREE.Vector3(...poly[1]).sub(new THREE.Vector3(...poly[0])).cross(new THREE.Vector3(...poly[2]).sub(new THREE.Vector3(...poly[0]))).normalize();
    if(n.dot(center)<0){poly.reverse();n.negate();}
    for(let i=1;i<poly.length-1;i++)for(const v of [poly[0],poly[i],poly[i+1]]){points.push(...v);normals.push(n.x,n.y,n.z);}
  }
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const other=[0,1,2].filter(i=>i!==axis),poly=[];
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const p=[0,0,0];p[axis]=sign*b;p[other[0]]=u*a;p[other[1]]=v*a;poly.push(p);}face(poly);
  }
  for(const [i,j] of [[0,1],[0,2],[1,2]])for(const si of [-1,1])for(const sj of [-1,1]){
    const k=3-i-j,poly=[];
    for(const [v,t] of [[0,-1],[1,-1],[1,1],[0,1]]){const p=[0,0,0];p[i]=si*(v?a:b);p[j]=sj*(v?b:a);p[k]=t*a;poly.push(p);}face(poly);
  }
  for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])face([[sx*b,sy*a,sz*a],[sx*a,sy*b,sz*a],[sx*a,sy*a,sz*b]]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  return proto(g);
}
const ROUND = roundedUnit();
function tileUnit() {
  const v = [], ix = [], cols = 8, rows = 3;
  for (let z = 0; z <= rows; z++) for (let x = 0; x <= cols; x++) {
    const u = x/cols, t = z/rows;
    const xx = (u-.5) * (0.95 + 0.05*t);
    v.push(xx, .07*Math.sin(u*Math.PI) + .018*t*t, t-.5);
  }
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++) {
    const a=z*(cols+1)+x,b=a+1,c=a+cols+1,d=c+1;
    ix.push(a,c,b,b,c,d);
  }
  // Close each lip down to the backing layer. Open paper-thin pans exposed
  // air at row overlaps and along the eave when viewed nearly horizontally.
  const addQuad=(a,b,c,d)=>{const n=v.length/3;v.push(...a,...b,...c,...d);ix.push(n,n+1,n+2,n,n+2,n+3);};
  for(const t of [0,1])for(let x=0;x<cols;x++) {
    const u0=x/cols,u1=(x+1)/cols,w=.95+.05*t;
    const a=[(u0-.5)*w,.07*Math.sin(u0*Math.PI)+.018*t*t,t-.5],b=[(u1-.5)*w,.07*Math.sin(u1*Math.PI)+.018*t*t,t-.5];
    if(t===0)addQuad(a,b,[b[0],-.024,b[2]],[a[0],-.024,a[2]]);
    else addQuad(b,a,[a[0],-.024,a[2]],[b[0],-.024,b[2]]);
  }
  for(const sign of [-1,1]){
    const a=[sign*.475,0,-.5],b=[sign*.5,.018,.5],c=[sign*.5,-.024,.5],d=[sign*.475,-.024,-.5];
    if(sign===1)addQuad(a,b,c,d);else addQuad(d,c,b,a);
  }
  addQuad([-.475,-.024,-.5],[-.5,-.024,.5],[.5,-.024,.5],[.475,-.024,-.5]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
  return proto(g);
}
const TILE = tileUnit();
const CAP = proto(new THREE.CylinderGeometry(.15,.15,1,10,1,false).rotateZ(Math.PI/2));
function rounded(B,x,y,z,w,h,d,col,bucket='stone',rz=0) { B.add(ROUND,x,y,z,w,h,d,col,0,0,rz,bucket); }
function beam(B,a,b,w,d,col=C.timber,bucket='wood') {
  const dir=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const mid=new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.clone().normalize());
  const e=new THREE.Euler().setFromQuaternion(q,'YXZ');
  B.add(ROUND,mid.x,mid.y,mid.z,w,dir.length(),d,col,e.x,e.y,e.z,bucket);
}
function wallFaces(w,d){return [{x:0,z:d/2,ry:0,len:w,id:'front'},{x:w/2,z:0,ry:Math.PI/2,len:d,id:'right'},{x:0,z:-d/2,ry:Math.PI,len:w,id:'back'},{x:-w/2,z:0,ry:-Math.PI/2,len:d,id:'left'}];}
function randomStone(rng){return rng.pick(C.stone);}

function stoneCourses(B,len,start,height,rng,full=false) {
  const rows=Math.ceil(height/.32), rh=height/rows;
  for(let row=0;row<rows;row++) {
    const block=.47+rng()*.12;
    for(let x=-len/2-(row%2)*block*.5;x<len/2;x+=block) {
      const left=Math.max(x,-len/2),right=Math.min(x+block-.024,len/2);
      if(right-left<.05)continue;
      const depth=full?.10:.14;
      B.role=left>-len/2+.2&&right<len/2-.2?'veneer':'exposed';
      rounded(B,(left+right)/2,start+(row+.5)*rh,depth/2+.008,right-left,rh-.024,depth,randomStone(rng),'stone',(rng()-.5)*.024);
      B.role=undefined;
    }
  }
}
function quoins(B,w,d,height,rng) {
  for(const F of wallFaces(w,d)) {
    B.push(F.x,0,F.z,F.ry);
    const n=Math.ceil(height/.43),rh=height/n;
    for(let r=0;r<n;r++)for(const sd of [-1,1]) {
      const bw=r%2?.37:.58;
      rounded(B,sd*(F.len/2-bw/2+.025),(r+.5)*rh,.055,bw,rh-.027,.16,randomStone(rng),'stone');
    }
    B.pop();
  }
}
function plasterWear(B,len,height,rng) {
  // Exposed stones group into patches instead of arbitrary confetti.
  for(const sd of [-1,1])for(let row=0;row<3;row++) {
    const n=3-row;
    for(let k=0;k<n;k++) {
      const xx=sd*(len/2-.8-k*.29) + (rng()-.5)*.16;
      B.role='veneer';rounded(B,xx,.95+row*.23,.018,.25+rng()*.19,.18+rng()*.06,.022,rng.pick(['#dbcaab','#e2d2b5','#cbbda2']),'stone');B.role=undefined;
    }
  }
  // Hairline age marks use restrained, small warm paint strokes.
  for(let i=0;i<6;i++) {
    const x=(rng()-.5)*(len-1.4),y=.8+rng()*(height-1.1);
    beam(B,[x,y,.016],[x+.07,y-.13,.016],.008,.005,'#c9b795','plaster');
  }
}

function paneWindow(B,x,y,w,h,s,rng,options={}) {
  const previousSurface=B.surface;B.surface=2;
  const shutter=options.shutters!==false, stone=options.stone!==false;
  // A dark reveal gives the glass an inset appearance within thick stone trim.
  rounded(B,x,y+h/2,.031,w+.18,h+.18,.085,'#81715a','stone');
  B.box(x,y+h/2,.087,w-.025,h-.025,.035,'#355461',{bucket:'glass'});
  const panesX=options.shop?3:2,panesY=options.shop?3:2;
  for(let iy=0;iy<panesY;iy++)for(let ix=0;ix<panesX;ix++) {
    const pw=w/panesX-.065,ph=h/panesY-.062;
    const px=x-w/2+(ix+.5)*w/panesX,py=y+(iy+.5)*h/panesY;
    const lit=options.lit!==false&&((ix+iy)%3===0||options.shop);
    const col=lit?rng.pick(['#b58c51','#c89f5c','#bb9659','#a78654']):rng.pick(['#3c606b','#436976','#355564']);
    B.box(px,py,.111,pw,ph,.021,col,{bucket:lit?'glassLit':'glass'});
    // A slim reflection in the upper pane, a warmer shadow at the bottom.
    if(iy===panesY-1)B.box(px-pw*.27,py+ph*.04,.125,.025,ph*.58,.004,lit?'#ead39a':'#8babb1',{bucket:lit?'glassLit':'glass'});
  }
  B.surface=3;
  B.role='windowFrameRelief';
  for(const sd of [-1,1])rounded(B,x+sd*(w/2+.033),y+h/2,.145,.085,h+.14,.13,C.frame,'wood');
  for(const yy of [y-.035,y+h+.035])rounded(B,x,yy,.145,w+.15,.09,.13,C.frame,'wood');
  B.role=undefined;
  for(let i=1;i<panesX;i++)B.box(x-w/2+i*w/panesX,y+h/2,.164,.054,h,.065,C.frame,{bucket:'wood'});
  for(let i=1;i<panesY;i++)B.box(x,y+i*h/panesY,.164,w,.049,.065,C.frame,{bucket:'wood'});
  if(stone) {
    B.surface=2;
    rounded(B,x,y-.13,.10,w+.42,.19,.34,'#d0c2a7','stone');
    rounded(B,x,y+h+.2,.068,w+.3,.18,.18,'#dfcfb1','stone');
    for(const sd of [-1,1]){
      B.role='trimStack';
      for(let i=0;i<3;i++)rounded(B,x+sd*(w/2+.15),y+(i+.5)*h/3,.035,.17,h/3-.026,.12,randomStone(rng),'stone');
      B.role=undefined;
    }
  }
  if(shutter)for(const sd of [-1,1]) {
    B.surface=4;
    const sw=w*.43, sx=x+sd*(w/2+.22+sw/2), angle=sd*(.03+rng()*.08);
    // options.avoid = [x0,x1]: a door or porch this window must not shutter into (same random draws are kept).
    if(options.avoid&&sx+sw/2+.04>options.avoid[0]&&sx-sw/2-.04<options.avoid[1]){for(let i=0;i<8;i++)rng();continue;}
    B.push(sx,y+h/2,.105,angle);
    rounded(B,0,0,0,sw,h+.1,.075,shade(s.shutter,.85),'wood');
    B.role='shutterSlat';
    for(let i=0;i<8;i++)B.box(0,-h/2+(i+.5)*h/8,.045,sw-.055,h/8*.58,.031,shade(s.shutter,1+.06*(rng()-.5)),{rx:.12,bucket:'wood'});
    B.role=undefined;
    B.role='shutterRelief';
    for(const xx of [-sw/2+.025,sw/2-.025])B.box(xx,0,.05,.05,h+.07,.04,s.shutter,{bucket:'wood'});
    for(const yy of [-h/2+.14,h/2-.14])B.box(0,yy,.069,sw,.052,.035,shade(s.shutter,.72),{bucket:'wood'});
    B.role='shutterHardware';
    for(const yy of [-h/2+.14,h/2-.14])B.box(-sd*(sw/2-.03),yy,.092,.1,.024,.022,'#58594c',{bucket:'metal'});
    B.role=undefined;
    B.pop();
  }
  B.surface=previousSurface;
  if(options.flowers)flowerBox(B,x,y-.24,.35,w+.14,rng);
}

function archedDoor(B,x,base,w,h,s,rng) {
  const r=w/2, spring=base+h-r, dz=.14;
  B.box(x,base+(h-r)/2,.043,w+.16,h-r+.13,.10,'#756754',{bucket:'stone'});
  // Individual planks are cropped at the semicircular top.
  const count=7,pw=w/count;
  for(let i=0;i<count;i++){
    const u=-r+(i+.5)*pw,top=spring+Math.sqrt(Math.max(0,r*r-u*u));
    rounded(B,x+u,base+(top-base)/2,.113,pw-.011,top-base,.10,shade(s.door,.9+rng()*.2),'wood');
  }
  const n=11;
  for(let i=0;i<n;i++){
    const a=i*Math.PI/n,b=(i+1)*Math.PI/n-.016,R=r+.28;
    const vs=[[x+r*Math.cos(a),spring+r*Math.sin(a),dz],[x+R*Math.cos(a),spring+R*Math.sin(a),dz],[x+R*Math.cos(b),spring+R*Math.sin(b),dz],[x+r*Math.cos(b),spring+r*Math.sin(b),dz]];
    B.quad(...vs,randomStone(rng),'stone');
    B.quad(vs[0],vs[3],[vs[3][0],vs[3][1],.017],[vs[0][0],vs[0][1],.017],'#b9a98b','stone');
    B.quad(vs[1],[vs[1][0],vs[1][1],.017],[vs[2][0],vs[2][1],.017],vs[2],'#c5b799','stone');
  }
  const nSide=Math.ceil((h-r)/.33);
  for(const sd of [-1,1])for(let i=0;i<nSide;i++)rounded(B,x+sd*(r+.145),base+(i+.5)*(h-r)/nSide,.085,.27,(h-r)/nSide-.021,.19,randomStone(rng),'stone');
  for(const sy of [base+.42,base+1.28]) {
    rounded(B,x,sy,.185,w*.82,.072,.025,'#5c594c','metal');
    for(const sx of [-.35,.35])B.sphere(x+sx*w,sy,.206,.015,.015,.009,'#c2ab78',{bucket:'metal'});
  }
  B.add(P.torus,x+w*.26,base+.91,.214,.16,.16,.16,'#bba164',0,0,0,'metal');
  rounded(B,x,base-.06,.39,w+.72,.18,.82,'#c5bca8','stone');
  rounded(B,x,base-.2,.7,w+.98,.18,.66,'#cbbfa9','stone');
  lantern(B,x-r-.51,base+1.94,.045,.8);
}

function gableRoof(B,w,d,y,pitch,s,rng,{frontGable=false,timber=false,attic=true,ov=.44,dormer=false,variation=true}={}) {
  if(variation&&B.plan)pitch*=B.plan.pitch;
  // Roof frame has the ridge along X; front gables rotate it into building Z.
  if(frontGable)B.push(0,0,0,Math.PI/2);
  const L=frontGable?d:w,S=frontGable?w:d;
  // The visible facade sits ~.16 outside its nominal wall plane. Seat the
  // underside above that envelope instead of driving the sloping roof into it.
  const roofLift=pitch*.19+.035;
  const half=S/2+ov, peak=y+(S/2)*pitch+roofLift, slope=Math.hypot(half,half*pitch),angle=Math.atan(pitch),len=L+.62;
  const palette=s.blue?C.slate:C.roof,bucket=s.blue?'slate':'tile';
  for(const side of [-1,1]) {
    B.push(0,peak,0,side===1?0:Math.PI,angle);
    B.box(0,-.048,(slope+.06)/2,len,.14,slope+.06,shade(palette[0],.9),{bucket});
    // Staggered rows of rounded clay pan tiles; the geometry changes the outline.
    const tw=.27,tl=.46,nx=Math.ceil(len/tw),nz=Math.ceil(slope/(tl*.77));
    const cw=len/nx,step=slope/nz;
    for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx+(iz%2);ix++) {
      let xx=-len/2+(ix+.5)*cw-(iz%2)*cw/2;
      const width=Math.min(xx+cw/2,len/2)-Math.max(xx-cw/2,-len/2);
      if(width<.045)continue;
      xx=Math.max(-len/2+width/2,Math.min(len/2-width/2,xx));
      const zz=(iz+.5)*step;
      // Earlier rows overlap the row below; no random-number dependence on viewing angle.
      // Closed pans sit on a continuous bed; small pigment variation carries age.
      B.role=iz===0||iz===nz-1||ix===0||ix>=nx-1?'edgeTile':'roofTile';
      B.add(TILE,xx,.024+(nz-iz)*.0005,zz,width+.004,1,step*1.22,rng.pick(palette),0,0,0,bucket);
      B.role=undefined;
    }
    // End grain and rafter tails under the tiled overhang.
    for(const xx of [-len/2+.015,len/2-.015])B.box(xx,-.17,slope/2,.14,.20,slope+.08,C.timber,{bucket:'wood'});
    B.box(0,-.13,slope+.008,len,.26,.18,C.timber,{bucket:'wood'});
    // Seal the eave between the curved pan feet and the underside fascia.
    B.box(0,.008,slope+.012,len,.075,.10,shade(palette[0],.86),{bucket});
    for(let xx=-L/2+.17;xx<L/2;xx+=.62)B.box(xx,-.2,slope-.12,.115,.17,.42,shade(C.timber,1.17),{bucket:'wood'});
    B.pop();
  }
  // Rounded segmented ridge caps, with end caps at the gable tips.
  const nr=Math.ceil(len/.39);
  for(let i=0;i<nr;i++)B.add(CAP,-len/2+(i+.5)*len/nr,peak+.008,0,len/nr+.04,1,1,rng.pick(palette),0,0,0,bucket);
  for(const gx of [-L/2,L/2]) {
    const sg=Math.sign(gx);
    B.quad([gx,y-.03,-S/2],[gx,y-.03,S/2],[gx,y+roofLift,S/2],[gx,y+roofLift,-S/2],s.wall,'plaster');
    B.tri([gx,y+roofLift,-S/2],[gx,y+roofLift,S/2],[gx,peak,0],s.wall,'plaster');
    if(timber) {
      beam(B,[gx+sg*.045,y+roofLift-.17,-S/2+.14],[gx+sg*.045,peak-.23,0],.16,.18,C.timber);
      beam(B,[gx+sg*.045,peak-.23,0],[gx+sg*.045,y+roofLift-.17,S/2-.14],.16,.18,C.timber);
      B.box(gx+sg*.045,y-.025,0,.17,.19,S-.12,C.timber,{bucket:'wood'});
      // A king post is split around the attic opening rather than through glass.
      if(attic&&peak-y>1.45){
        const openingBottom=y+.30,openingTop=y+1.43,postBottom=y+.01,postTop=peak-.13;
        B.box(gx+sg*.04,(postBottom+openingBottom)/2,0,.16,openingBottom-postBottom,.17,C.timber,{bucket:'wood'});
        if(postTop>openingTop)B.box(gx+sg*.04,(postTop+openingTop)/2,0,.16,postTop-openingTop,.17,C.timber,{bucket:'wood'});
      }else B.box(gx+sg*.04,y+(peak-y)/2,0,.16,peak-y,.17,C.timber,{bucket:'wood'});
    }
    if(attic&&peak-y>1.45){
      // The window and its trim must sit fully under the sloping roof, not just under the ridge.
      const avail=peak-y, slope=(avail-roofLift)/(S/2);
      const stoneTop=avail-.47*slope-.14-.69, frameTop=avail-.39*slope-.14-.48;
      const trim=!timber&&stoneTop>=.75, ah=Math.min(.92,trim?stoneTop:frameTop);
      if(ah>=.5){B.push(gx+sg*.053,0,0,sg*Math.PI/2);paneWindow(B,0,y+.40,.64,ah,s,rng,{shutters:false,stone:trim,flowers:false});B.pop();}
    }
  }
  if(frontGable)B.pop();
  if(dormer&&!frontGable)for(let di=0;di<(B.plan?.dormers??1);di++) {
    const dn=B.plan?.dormers??1;
    const xx=dn===1?w*.12:(di-.5)*w*.43,dz=d*.23, floor=peak-dz*pitch-.22;
    B.boxB(xx,floor,dz-.3,1.3,1.28,1.1,s.wall,{bucket:'plaster'});
    B.push(xx,0,dz+.26);paneWindow(B,0,floor+.19,.65,.79,s,rng,{shutters:false,stone:false});B.pop();
    B.push(xx,0,dz-.27);gableRoof(B,1.36,1.16,floor+1.28,.97,s,rng,{frontGable:true,timber:true,attic:false,ov:.15,variation:false});B.pop();
  }
  return peak;
}

function chimney(B,x,z,base,height,rng) {
  B.boxB(x,base,z,.66,height,.68,'#bfb295',{bucket:'stone'});
  const nr=Math.ceil(height/.27),h=height/nr;
  for(const F of wallFaces(.67,.69)) {
    B.push(x+F.x,base,z+F.z,F.ry);
    B.role='veneer';
    for(let row=0;row<nr;row++)for(let ix=0;ix<2;ix++)rounded(B,-F.len/2+(ix+.5)*F.len/2,(row+.5)*h,.02,F.len/2-.022,h-.019,.065,randomStone(rng),'stone');
    B.role=undefined;
    B.pop();
  }
  rounded(B,x,base+height+.04,z,.84,.17,.84,'#aca089','stone');
  for(const dx of [-.16,.16]) {
    B.cyl(x+dx,base+height+.13,z,.10,.30,'#b45c40',8,{bucket:'tile'});
    B.cyl(x+dx,base+height+.43,z,.125,.06,'#a34f37',8,{bucket:'tile'});
    B.cyl(x+dx,base+height+.492,z,.075,.008,'#59514a',8,{bucket:'solid'});
  }
}

function timberFrame(B,w,d,base,height,rng) {
  for(const F of wallFaces(w,d)) {
    B.push(F.x,0,F.z,F.ry);
    for(const y of [base+.04,base+height-.13])rounded(B,0,y,.07,F.len+.12,.18,.18,C.timber,'wood');
    const n=F.id==='front'&&B.plan?.kind==='tavern'?3:B.plan?.kind==='markethall'?(F.id==='front'||F.id==='back'?B.plan.facadeBays??4:2):F.len<5&&B.plan?.kind==='watermill'?1:2;
    for(let i=0;i<=n;i++)rounded(B,-F.len/2+i*F.len/n,base+(height-.12)/2,.07,.17,height-.12,.16,C.timber,'wood');
    // Short corner braces stay outside the window and shutter envelopes.
    for(const sd of [-1,1])beam(B,[sd*(F.len/2-.13),base+height-.74,.067],[sd*(F.len/2-.70),base+height-.14,.067],.12,.12,shade(C.timber,.94));
    B.pop();
  }
}

function balcony(B,x,y,z,width,rng) {
  for(let i=0;i<9;i++)rounded(B,x-width/2+(i+.5)*width/9,y,z+.42,width/9-.02,.14,.92,'#8c6444','wood');
  for(const sd of [-1,1])beam(B,[x+sd*(width/2-.18),y-.61,z+.02],[x+sd*(width/2-.18),y-.11,z+.66],.14,.14,C.timber);
  for(let i=0;i<=8;i++)rounded(B,x-width/2+i*width/8,y+.43,z+.83,.065,.83,.085,'#785941','wood');
  for(const yy of [y+.06,y+.85])rounded(B,x,yy,z+.83,width+.1,.11,.12,'#785941','wood');
  for(const sd of [-1,1]){
    rounded(B,x+sd*width/2,y+.85,z+.45,.1,.1,.86,C.timber,'wood');
    rounded(B,x+sd*width/2,y+.43,z+.41,.075,.86,.085,C.timber,'wood');
  }
  flowerBox(B,x-width*.24,y+.67,z+.97,width*.48,rng);
}

function awning(B,x,y,z,w,s,rng) {
  const depth=1.25, drop=.55, stripes=Math.ceil(w/.36),sw=w/stripes;
  for(let i=0;i<stripes;i++) {
    const a=x-w/2+i*sw,b=a+sw,co=i%2?'#fbefda':s.awning;
    for(let t=0;t<7;t++){
      const v0=t/7,v1=(t+1)/7;
      const yy=v=>y-drop*v+.065*Math.sin(v*Math.PI);
      B.quad([a,yy(v0),z+depth*v0],[b,yy(v0),z+depth*v0],[b,yy(v1),z+depth*v1],[a,yy(v1),z+depth*v1],co,'cloth');
    }
    const shape=new THREE.Shape();shape.moveTo(-sw/2,0);shape.lineTo(sw/2,0);shape.lineTo(sw/2,-.12);shape.quadraticCurveTo(sw/2,-.29,0,-.29);shape.quadraticCurveTo(-sw/2,-.29,-sw/2,-.12);shape.closePath();
    const g=new THREE.ShapeGeometry(shape,6);B.add(proto(g),a+sw/2,y-drop,z+depth+.007,1,1,1,co,0,0,0,'cloth');
  }
  for(const sd of [-1,1])beam(B,[x+sd*(w/2-.12),y-.63,z+.04],[x+sd*(w/2-.12),y-drop-.04,z+depth-.05],.043,.047,'#626155','metal');
  B.box(x,y,z+.015,w+.15,.11,.11,C.timber,{bucket:'wood'});
  // Rear fixing pads and a supported front rail also suit detached market stalls.
  B.box(x,y-drop-.04,z+depth,w+.09,.065,.075,'#626155',{bucket:'metal'});
  for(const sd of [-1,1]){
    B.box(x+sd*(w/2-.12),y-.28,z+.02,.10,.64,.13,C.timber,{bucket:'wood'});
    if(B.plan?.kind==='marketstallhall'){
      beam(B,[x+sd*(w/2-.12),.05,z+depth],[x+sd*(w/2-.12),y-drop-.03,z+depth],.09,.09,C.timber);
      beam(B,[x+sd*(w/2-.12),.05,z],[x+sd*(w/2-.12),y,z],.09,.09,C.timber);
    }
  }
}
function shopCounter(B,x,y,z,w,rng) {
  rounded(B,x,y+.58,z,w,.96,.57,'#92623b','wood');
  for(let i=0;i<12;i++)B.box(x-w/2+(i+.5)*w/12,y+.57,z+.31,w/12-.022,.83,.05,shade('#a67b4c',.85+rng()*.25),{bucket:'wood'});
  for(const yy of [y+.12,y+.98])rounded(B,x,yy,z+.34,w+.09,.105,.08,'#754e32','wood');
  rounded(B,x,y+1.09,z,w+.23,.14,.78,'#b18953','wood');
  for(let i=0;i<8;i++) {
    const xx=x-w*.43+(i+.5)*w*.86/8;
    B.sphere(xx,y+1.23,z+.1,.14,.10,.095,rng.pick(['#dbae5c','#e6bf72','#cba05a']),{bucket:'solid',proto:P.sph2});
    for(const dd of [-.035,.035])B.box(xx+dd,y+1.311,z+.1,.012,.011,.10,'#e9d49a',{rz:.35,bucket:'solid'});
  }
}

function cottagePorch(B,dx,d,wallY,s,rng) {
  const pw=2.05,pd=1.23,y=2.67,eaveY=y+.1-Math.sin(.32)*pd,postTop=eaveY-.13;
  for(const sd of [-1,1]) {
    rounded(B,dx+sd*.89,(postTop+.23)/2,d/2+pd*.95,.13,postTop-.23,.15,C.timber,'wood');
    rounded(B,dx+sd*.89,.35,d/2+pd,.29,.37,.32,'#c6bba3','stone');
    beam(B,[dx+sd*.89,eaveY-.65,d/2+pd*.95],[dx+sd*.43,eaveY-.15,d/2+pd*.95],.095,.10,C.timber);
  }
  B.push(dx,y+.1,d/2,0,.32);
  B.box(0,-.038,pd*.55,pw+.27,.10,pd*1.2,shade(s.blue?C.slate[0]:C.roof[0],.8),{bucket:s.blue?'slate':'tile'});
  const pal=s.blue?C.slate:C.roof;
  for(let row=0;row<5;row++)for(let ix=0;ix<9;ix++){
    B.role=row===0||row===4||ix===0||ix===8?'edgeTile':'roofTile';
    B.add(TILE,-pw/2+(ix+.5)*pw/9,.013+(5-row)*.004,(row+.5)*pd/5,pw/9-.008,1,pd/5*1.23,rng.pick(pal),0,0,0,s.blue?'slate':'tile');
    B.role=undefined;
  }
  rounded(B,0,-.076,pd,pw+.31,.20,.15,C.timber,'wood');B.pop();
}

function patio(B,w,d,rng) {
  rounded(B,0,-.16,.35,w+2.8,.27,d+3.05,'#d5c8af','ground');
  const pw=.52,pd=.43;
  for(let row=0;row<4;row++)for(let ix=0;ix<Math.ceil((w+2)/pw);ix++) {
    const x=-(w+2)/2+(ix+.5)*pw;
      B.role=row===0||row===3||ix===0||ix===Math.ceil((w+2)/pw)-1?'pavingEdge':'pavingInterior';
      rounded(B,x,.008,d/2+.12+(row+.5)*pd,pw-.025,.058,pd-.027,rng.pick(['#d8cbb3','#e2d4bb','#cbbfa7','#e6d8bc']),'stone',(rng()-.5)*.032);
      B.role=undefined;
  }
}

export function buildProof(kind='cottage',seed=4217,materials,options={}) {
  const rng=makeRng(hash(seed,kind,'architecture')),detailRng=makeRng(hash(seed,kind,'details'));
  const B=new Builder(rng);B.jit=.021;B.log=options.record?[]:null;
  B.plan=architecturePlan(kind,seed);
  const tall=kind==='inn'||kind==='house'||kind==='townhouse'||kind==='farmhouse';
  const w=(kind==='inn'?7.2:kind==='bakery'?6.2:kind==='townhouse'?4.2:kind==='farmhouse'?7.4:5.6)*(.96+rng()*.08)*B.plan.width;
  const d=(kind==='inn'?5.5:kind==='bakery'?4.7:4.8)*(.96+rng()*.08)*B.plan.depth;
  const floorH=(2.63+(rng()-.5)*.14)*B.plan.height,plinth=.37, floors=kind==='townhouse'?capFloors(B.plan.floorChoice<.5?2:3):kind==='house'?(B.plan.floorChoice<.3?1:2):tall?2:1;
  const height=plinth+floors*floorH;
  const s={wall:rng.pick(C.wall),shutter:rng.pick(C.shutter),door:rng.pick(['#ac743d','#956333','#8d643f']),blue:options.roof==='blue'||(options.roof!=='clay'&&rng()<.18),awning:kind==='bakery'?'#c76b52':'#598796'};
  if(kind==='townhouse')s.wall=rng.pick(['#e8b79c','#d3ded0','#e4d0ad','#b8ced0']);
  const dx=kind==='bakery'?-w*.29:kind==='cottage'?w*.21:0;
  const wingSide=B.plan.wing&&['cottage','house','bakery'].includes(kind)?B.plan.wingSide:0;
  patio(B,w,d,detailRng);
  B.boxB(0,-.035,0,w+.025,plinth+.035,d+.025,C.mortar,{bucket:'stone'});
  B.boxB(0,plinth,0,w,height-plinth,d,s.wall,{bucket:'plaster'});
  for(const F of wallFaces(w,d)) {
    B.push(F.x,0,F.z,F.ry);
    stoneCourses(B,F.len,.08,.58,detailRng);
    plasterWear(B,F.len,height,detailRng);
    // Basal stone patches are integrated with the composition.
    if(F.id==='right')stoneCourses(B,F.len,.58,.34,detailRng,true);
    B.pop();
  }
  quoins(B,w,d,height,detailRng);
  if(kind==='inn')timberFrame(B,w,d,plinth+floorH,floorH,detailRng);
  if(tall)for(const yy of [plinth+floorH-.04])rounded(B,0,yy,0,w+.14,.13,d+.15,kind==='inn'?C.timber:'#c7b99a',kind==='inn'?'wood':'stone');
  for(const F of wallFaces(w,d)) {
    B.push(F.x,0,F.z,F.ry);
    for(let f=0;f<floors;f++) {
      const yy=plinth+f*floorH+.72;
      if(F.id==='front'&&f===0) {
        archedDoor(B,dx,plinth,1.12,2.15,s,detailRng);
        if(kind==='bakery') {
          const sx=w*.17;
          paneWindow(B,sx,.73,2.45,1.75,s,detailRng,{shop:true,shutters:false,stone:false});
          awning(B,sx,2.94,.19,3.15,s,detailRng);
          shopCounter(B,sx,.06,1.03,2.59,detailRng);
          hangingSign(B,-w/2+.2,2.78,.38,'bakery');
        }else for(const xx of kind==='cottage'?[-w*.26]:[-w*.29,w*.29]) {
          paneWindow(B,xx,yy,1.01,1.24,s,detailRng,{flowers:true,avoid:[dx-.95,dx+.95]});
        }
      }else {
        const count=F.len<4.5?1:(F.len>7.4&&kind!=='inn'?B.plan.bays:2);
        for(let i=0;i<count;i++){
          const xx=-F.len/2+(i+.5)*F.len/count;
          // A ground-floor side window that the attached wing would cover is left out.
          if(f===0&&wingSide&&F.id===(wingSide>0?'right':'left')&&Math.abs((wingSide>0?-xx:xx)+d*.13)<d*B.plan.wingDepth/2+1.2)continue;
          paneWindow(B,xx,yy,kind==='inn'?1.06:.96,1.28,s,detailRng,{flowers:(f>0||F.id==='right')&&F.id!=='back'&&!(F.id==='right'&&f>0&&(wingSide>0||kind==='farmhouse')),lit:F.id==='front'||F.id==='right',stone:!(kind==='inn'&&f>0)});
        }
      }
    }
    if(F.id==='front'&&kind==='inn') {
      balcony(B,0,plinth+floorH+.08,.04,w*.74,detailRng);
      hangingSign(B,-w/2+.17,3.43,.37,'inn');
      lantern(B,w/2-.7,2.11,.15,.88);
    }
    if(F.id==='front')vine(B,-w/2+.48,.3,.19,height-.8,detailRng);
    if(F.id==='right'&&tall&&wingSide<=0&&kind!=='farmhouse')vine(B,F.len*.27,.37,.14,height*.68,detailRng);
    B.pop();
  }
  const frontGable=kind==='townhouse'||(kind==='cottage'||kind==='bakery'?B.plan.roofAxis:false);
  const peak=gableRoof(B,w,d,height,.84+rng()*.13,s,detailRng,{frontGable,timber:kind==='inn'||kind==='cottage',attic:true,dormer:kind==='inn'||kind==='house',ov:.43});
  chimney(B,w*.28,-d*.14,height-.1,peak-height+1.12,detailRng);
  if(kind==='inn')chimney(B,-w*.32,-d*.19,height-.1,peak-height+.69,detailRng);
  if(kind==='cottage'&&B.plan.porch)cottagePorch(B,dx,d,height,s,detailRng);
  if(B.plan.wing&&['cottage','house','bakery'].includes(kind))seededWing(B,w,d,height,s,detailRng);
  if(kind==='farmhouse') {
    B.push(w/2+.89,0,.17);B.boxB(0,-.035,0,1.80,.30,d*.91+.04,C.mortar,{bucket:'stone'});B.boxB(0,.2,0,1.76,2.56,d*.91,'#a0815e',{bucket:'wood'});
    gableRoof(B,1.85,d*.96,2.82,.71,s,detailRng,{attic:false,ov:.20});
    B.push(0,0,d*.455);for(let i=0;i<6;i++)rounded(B,-.78+(i+.5)*1.56/6,1.4,.04,.25,2.36,.08,'#967247','wood');B.pop();B.pop();
  }
  planter(B,-w/2-.62,.04,d/2+.82,.86,detailRng);
  planter(B,w/2+.52,.04,d/2+.47,.65,detailRng);
  planter(B,dx+1.14,.04,d/2+1.49,.54,detailRng);
  if(kind==='bakery'||kind==='inn'||kind==='farmhouse') {
    barrel(B,w/2+.47,.06,.65,.72);crate(B,w/2+.48,.06,1.43,.68);crate(B,w/2+.48,.72,1.43,.55);
    barrel(B,-w/2-.58,.07,d/2-.28,.70);
  }
  if(kind==='inn'||kind==='house')bench(B,w/2+.48,.1,d/2+1.26,1.71);
  const group=B.finish(materials);group.name='procedural-'+kind;
  const box=new THREE.Box3().setFromObject(group);
  return {group,vertices:B.vertexCount(),triangles:B.vertexCount()/3,seed,kind,log:B.log,spec:{width:w,depth:d,floors,floorHeight:floorH,architecture:B.plan,wall:s.wall,shutter:s.shutter,roof:s.blue?'blue slate':'terracotta pan tiles'},height:box.max.y,bounds:box};
}

function seededWing(B,w,d,height,s,rng){
  const ww=2.1,dd=d*B.plan.wingDepth,hh=Math.min(2.72,height-.24),side=B.plan.wingSide;
  B.push(side*(w/2+ww/2-.16),0,-d*.13);
  rounded(B,0,-.15,0,ww+.7,.27,dd+.75,'#d5c8af','ground');
  B.boxB(0,-.03,0,ww,.38,dd,C.mortar,{bucket:'stone'});
  B.boxB(0,.34,0,ww,hh-.34,dd,s.wall,{bucket:'plaster'});
  quoins(B,ww,dd,hh,rng);
  B.push(0,0,dd/2);paneWindow(B,0,.87,.78,1.02,s,rng,{shutters:false});B.pop();
  gableRoof(B,ww,dd,hh,.62,s,rng,{frontGable:true,attic:false,ov:.23,variation:false});
  B.pop();
}

// Shared construction kit for the additional building families in this sandbox.
export const architectureKit={C,ROUND,TILE,CAP,proto,rounded,beam,wallFaces,randomStone,stoneCourses,quoins,plasterWear,paneWindow,archedDoor,gableRoof,chimney,timberFrame,balcony,awning,shopCounter,cottagePorch,patio,seededWing};
