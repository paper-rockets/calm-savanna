// Shared by the Tripo NPC pages (index.html grid, edit.html skeleton editor, debug.html review):
// model list, skeleton names, joint moves from adjust.json, and the code-made Stand / Walk / Run.
import * as THREE from 'three';

// Village people only. Left out: exact duplicate farmer+girl (1), unrigged stylized+girl (1); removed 2026-10-09 (user):
// anime+style+female, humanoid+battle+robot, military+character, military+soldier, tactical+combat+suit, tactical+suit, anime+character.
export const FILES=['3d+farmer+character','farmer+3d+model','elderly+farmer+3d+model','farm+boy+3d+model','farmer+girl+3d+model','grandmother+character+3d+model','chef+character+3d+model','stylized+maid+3d+model','cowboy+3d+model',
 'cartoon+boy+3d+model','cartoon+boy+adventurer+3d+model','cartoon+girl+3d+model','cartoon+girl+3d+model (1)','adventure+boy+3d+model','adventure+explorer+3d+model','adventurer+character+3d+model','low-poly+adventurer+3d+model',
 'low+poly+character+3d+model','low+poly+character+3d+model (1)','low-poly+girl+3d+model','3d+character+model','stylized+human+3d+model','stylized+3d+character','stylized+3d+character (1)',
 'stylized+character+3d+model (1)','stylized+character+3d+model (2)','stylized+character+3d+model (3)','stylized+girl+3d+model (2)',
 'girl+character+3d+model','stylized+girl+3d+model','stylized+character+3d+model'];
// Every model with a skeleton is re-weighted in Blender and lives in Tripo/fixed (fix_boots.py on all; before it
// fix_skirts.py on the skirts and add_arms.py on the robot). The one model without a skeleton stays as downloaded.
export const url=f=>new URL('../../Tripo/'+(f==='anime+style+female+3d+model'?'':'fixed/')+encodeURIComponent(f+'.glb'),import.meta.url).href;   // works from the game too
// Skirt and dress models (same list as fix_skirts.py): shorter steps so the cloth stretches less between the legs.
export const SKIRT=new Set(['3d+character+model','cartoon+girl+3d+model','cartoon+girl+3d+model (1)','girl+character+3d+model','grandmother+character+3d+model',
 'low-poly+girl+3d+model','stylized+character+3d+model','stylized+girl+3d+model','stylized+girl+3d+model (2)','stylized+maid+3d+model']);
export const nice=f=>f.replace(/\+3d\+model|\+3d\+character|3d\+/g,'').replace(/\+/g,' ');

// The same jobs, two skeleton naming styles (Mixamo 65 bones, Tripo 78 bones).
const side=(s,mix)=>mix?{thigh:`mixamorig${s}UpLeg`,calf:`mixamorig${s}Leg`,foot:`mixamorig${s}Foot`,toe:`mixamorig${s}ToeBase`,up:`mixamorig${s}Arm`,fore:`mixamorig${s}ForeArm`,hand:`mixamorig${s}Hand`}
 :{thigh:`${s[0]}_Thigh`,calf:`${s[0]}_Calf`,foot:`${s[0]}_Foot`,toe:`${s[0]}_ToeBase`,up:`${s[0]}_Upperarm`,fore:`${s[0]}_Forearm`,hand:`${s[0]}_Hand`,
   up2:`${s[0]}_Upperarm2`,fore2:`${s[0]}_Forearm2`,hand2:`${s[0]}_Hand2`}; // *2 = second arm pair (4-armed robots, add_arms.py)
const RIG={mix:{root:'mixamorigHips',twist:'mixamorigHips',spine:['mixamorigSpine','mixamorigSpine1','mixamorigSpine2'],head:'mixamorigHead',L:side('Left',1),R:side('Right',1)},
 tri:{root:'Hip',twist:'Pelvis',spine:['Spine01','Spine02'],head:'Head',L:side('Left',0),R:side('Right',0)}};

// Joints the editor can move (both sides together), parent first. key = bone job in RIG.
export const JOINTS=[['hip','Hip','thigh'],['knee','Knee','calf'],['ankle','Ankle','foot'],['toe','Toes','toe'],
 ['shoulder','Shoulder','up'],['elbow','Elbow','fore'],['wrist','Wrist','hand'],
 ['shoulder2','Shoulder 2','up2'],['elbow2','Elbow 2','fore2'],['wrist2','Wrist 2','hand2']];
export const AXES=[['out','In / out (sideways)',-6,6],['up','Up / down',-8,8],['fwd','Forward / back',-6,6]];
// Walk amounts (1 = normal) for everyone.
export const WALK=[['stride','Step length'],['knee','Knee bend (leg swinging)'],['stanceKnee','Knee give (foot landing)'],['footRoll','Foot roll heel to toe'],
 ['armSwing','Arm swing'],['elbow','Elbow bend'],['wrist','Hand swing'],['hipSway','Hip sway'],['twist','Shoulder twist'],['bounce','Bounce']];
export const walkDefault=()=>Object.fromEntries(WALK.map(([k])=>[k,1]));

// adjust.json = {walk:{...}, joints:{file:{ankle:{out,up,fwd}, ...}}} (cm). Saved by serve.py.
export async function loadSettings(){const st={walk:walkDefault(),joints:{}};
  try{const r=await fetch(new URL('adjust.json',import.meta.url),{cache:'no-store'});if(r.ok){const s=await r.json();Object.assign(st.walk,s.walk);Object.assign(st.joints,s.joints);
    for(const[f,a] of Object.entries(s.ankle||{}))st.joints[f]={...st.joints[f],ankle:{out:0,up:a.up||0,fwd:a.fwd||0}}}}catch(e){}   // older files kept ankles apart
  return st}
export async function saveSettings(st){const r=await fetch('/save/npc-adjust',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(st,null,1)});return r.ok}

const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1),I=new THREE.Quaternion();
const rotX=a=>new THREE.Quaternion().setFromAxisAngle(X,a),rotY=a=>new THREE.Quaternion().setFromAxisAngle(Y,a),rotZ=a=>new THREE.Quaternion().setFromAxisAngle(Z,a);
const tmpQ=new THREE.Quaternion(),pq=new THREE.Quaternion(),v1=new THREE.Vector3(),v2=new THREE.Vector3();
const dir=(a,b)=>{a.getWorldPosition(v1);b.getWorldPosition(v2);return v2.sub(v1).normalize().clone()};

// Put a loaded model into holder h: 1.75 m tall, feet on the ground, facing +z, centred. Returns the person p.
export function setup(o,h,f,i,st){h.add(o);o.traverse(m=>{if(m.isMesh)m.frustumCulled=false});
  const b=new THREE.Box3().setFromObject(o),sc=1.75/(b.max.y-b.min.y);o.scale.setScalar(sc);
  const kind=o.getObjectByName('mixamorigHips')?'mix':o.getObjectByName('Hip')?'tri':null,R=kind&&RIG[kind];
  if(R){o.updateMatrixWorld(true);const toe=o.getObjectByName(R.L.toe),ft=o.getObjectByName(R.L.foot);if(toe&&ft){toe.getWorldPosition(v1);ft.getWorldPosition(v2);if(v1.z<v2.z)o.rotation.y=Math.PI}}
  const fl=o.rotation.y?-1:1;o.position.set(-(b.min.x+b.max.x)/2*sc*fl,-b.min.y*sc,-(b.min.z+b.max.z)/2*sc*fl);o.updateMatrixWorld(true);
  const p={f,o,h,R,i,bone:{},rest:{},lower:{},align:{},base:o.position.y,bx:o.position.x,lr:1,restLocal:[]};
  if(!R)return p;
  o.traverse(x=>{if(x.isBone)p.restLocal.push([x,x.position.clone(),x.quaternion.clone()])});
  const all=[R.root,R.twist,...R.spine,R.head];['L','R'].forEach(s=>all.push(...Object.values(R[s])));
  all.forEach(k=>{const x=o.getObjectByName(k);if(x){p.bone[k]=x;p.rest[k]=x.getWorldQuaternion(new THREE.Quaternion())}});
  if(p.bone[R.L.thigh]&&p.bone[R.R.thigh]){p.bone[R.L.thigh].getWorldPosition(v1);p.bone[R.R.thigh].getWorldPosition(v2);p.lr=v1.x>v2.x?1:-1}  // which way is the model's left
  p.robot=!!p.bone[R.L.up2];   // robots with a second arm pair: stiff upper body, arms held further out
  if(st&&st.joints[f])applyJoints(p,st);else arms(p);
  return p}

// Measured from the bones in their loaded (T) pose: arm hang, second-arm alignment, resting ankle height,
// and per leg the thigh / shin lengths and directions (side view) used to plan the steps.
function arms(p){const R=p.R,spread=p.robot?.55:.28;
  const fa=p.bone[R.L.foot],fb=p.bone[R.R.foot];p.ankleY=fa&&fb?(fa.getWorldPosition(v1).y+fb.getWorldPosition(v2).y)/2-p.h.position.y:null;
  const hp=b=>p.h.worldToLocal(b.getWorldPosition(new THREE.Vector3()));p.leg={};let len=0,n=0;
  ['L','R'].forEach(s=>{const S=R[s],h=p.bone[S.thigh],k=p.bone[S.calf],f=p.bone[S.foot],t=p.bone[S.toe];if(!h||!k||!f)return;
    const H=hp(h),K=hp(k),F=hp(f),T=t?hp(t):null;
    p.leg[s]={L1:Math.hypot(K.z-H.z,K.y-H.y),L2:Math.hypot(F.z-K.z,F.y-K.y),t1:Math.atan2(K.z-H.z,-(K.y-H.y)),t2:Math.atan2(F.z-K.z,-(F.y-K.y)),
      dz:F.z-H.z,dy:H.y-F.y,ay:F.y,fz:F.z,tz0:T?Math.max(.02,T.z-F.z):.05,ty0:T?Math.min(0,T.y-F.y):-.03};len+=H.y-F.y;n++});
  p.legLen=n?len/n:.7;
  // back edge of each shoe (lowest points, furthest back): the foot turns around it when landing on the heel
  if(p.leg.L&&p.leg.R){p.o.updateMatrixWorld(true);const pts=[];
    p.o.traverse(m=>{if(!m.isSkinnedMesh)return;const c=m.geometry.attributes.position.count;for(let i=0;i<c;i++){const v=new THREE.Vector3();m.getVertexPosition(i,v);pts.push(p.h.worldToLocal(v.applyMatrix4(m.matrixWorld)))}});
    const floor=Math.min(...pts.map(q=>q.y)),fl=hp(p.bone[R.L.foot]),fr=hp(p.bone[R.R.foot]),mid=(fl.x+fr.x)/2,sg=Math.sign(fl.x-fr.x)||1;
    ['L','R'].forEach(s=>{const low=pts.filter(q=>q.y<floor+.015&&((q.x-mid)*sg>0)===(s==='L'));if(!low.length)return;
      const L=p.leg[s],F=s==='L'?fl:fr;L.hz0=Math.min(...low.map(q=>q.z))-F.z;L.hy0=floor-F.y})}
  ['L','R'].forEach(s=>{const S=R[s],B=k=>p.bone[S[k]];if(!B('up')||!B('fore'))return;
    const d=dir(B('up'),B('fore'));p.lower[s]=new THREE.Quaternion().setFromUnitVectors(d,new THREE.Vector3(Math.sign(d.x)*spread,-1,.15).normalize());
    // Second arm: turn it so it points exactly along the main arm, then copy the main arm's moves (master / slave).
    if(B('up2')&&B('fore2')&&B('hand')&&B('hand2')){
      p.align[s+'up']=new THREE.Quaternion().setFromUnitVectors(dir(B('up2'),B('fore2')),d);
      p.align[s+'fore']=new THREE.Quaternion().setFromUnitVectors(dir(B('fore2'),B('hand2')),dir(B('fore'),B('hand')))}})}

// Move joints (cm; both sides mirrored) without moving the body: back to the loaded pose, shift each joint's bone
// (its child bones stay where they are), then re-attach the skin to the bones.
export function applyJoints(p,st){if(!p.R)return;const J=st.joints[p.f]||{};
  p.restLocal.forEach(([b,pos,q])=>{b.position.copy(pos);b.quaternion.copy(q)});
  const hr=p.h.rotation.y;p.h.rotation.y=0;p.o.position.set(p.bx,p.base,p.o.position.z);p.h.updateMatrixWorld(true);
  JOINTS.forEach(([key,,job])=>{const a=J[key];if(!a)return;
    ['L','R'].forEach(s=>{const name=p.R[s][job],b=name&&p.o.getObjectByName(name);if(!b)return;
      const sx=(s==='L'?1:-1)*p.lr,kids=b.children.filter(c=>c.isBone).map(c=>[c,c.getWorldPosition(new THREE.Vector3())]);
      const w=b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(sx*(a.out||0)/100,(a.up||0)/100,(a.fwd||0)/100));
      b.position.copy(b.parent.worldToLocal(w));b.updateMatrixWorld(true);
      kids.forEach(([c,cw])=>{c.position.copy(c.parent.worldToLocal(cw));c.updateMatrixWorld(true)})})});
  p.o.updateMatrixWorld(true);p.o.traverse(m=>{if(m.isSkinnedMesh)m.bind(m.skeleton)});
  arms(p);p.h.rotation.y=hr;p.h.updateMatrixWorld(true)}

// delta is a turn in the holder's frame (front = +z); the holder's own turn is added on top.
function setWorld(p,k,delta){const b=p.bone[k];if(!b)return;
  tmpQ.copy(delta).multiply(p.rest[k]).premultiply(p.h.quaternion);
  if(b.parent){b.parent.updateWorldMatrix(true,false);b.parent.getWorldQuaternion(pq).invert();tmpQ.premultiply(pq)}
  b.quaternion.copy(tmpQ);b.updateMatrixWorld(true)}

// Step plan for a walk or run. T = seconds per full cycle (two steps), D = share of it each foot is on the ground,
// S = how far the planted foot travels back under the body, clr = how high the swinging foot lifts, give = knee give on landing.
function gait(p,run,W){const T=2/(run?3.6:2.0),Lg=p.legLen,sk=SKIRT.has(p.f)?(run?.65:.75):1;
  return {T,D:run?.5:.6,S:(run?.8:.55)*Lg*W.stride*sk,clr:(run?.16:.07)*Lg*W.knee,give:(run?.04:.025)*Lg*W.stanceKnee,roll:W.footRoll}}
// Where one foot is at phase x: z = forward of its resting spot (m), y = ankle above its resting height, foot = toes up (+) / down (-).
// The foot turns around the ankle bone, so when it should roll over the toes or the heel the ankle is shifted to keep that point still.
function footAt(g,leg,x){let u=((x-Math.PI/2)/(2*Math.PI))%1;if(u<0)u+=1;   // u = 0: heel lands
  const turn=(pz,py,a)=>({z:pz*Math.cos(a)-py*Math.sin(a),y:pz*Math.sin(a)+py*Math.cos(a)});   // a point of the foot (from the ankle) after turning by a
  const keep=(pz,py,a)=>{const r=turn(pz,py,a);return {z:pz-r.z,y:py-r.y}};                    // ankle shift that keeps that point where it was
  const toe=a=>keep(leg.tz0,leg.ty0,a),heel=a=>keep(leg.hz0??-.45*leg.tz0,leg.hy0??leg.ty0,a);
  if(u<g.D){const k=u/g.D,h=Math.max(0,(k-.75)/.25),a=g.roll*(k<.15?.15*(1-k/.15):-.5*h*h);
    // planted: moves back at one steady speed; lands on the heel (toes up), and in the last quarter rolls onto the toes
    const sh=a<0?toe(a):heel(a);return {z:g.S/2-g.S*k+sh.z,y:sh.y,foot:a,down:k}}
  // swinging: forward on a smooth curve that leaves and lands moving back at ground speed (no slide on landing),
  // lifted in the middle; the toes come up quickly after push-off and are a little up again ready to land
  const k=(u-g.D)/(1-g.D),m=-g.S*(1-g.D)/g.D,k2=k*k,k3=k2*k,a0=-.5*g.roll,e=toe(a0),fade=1-3*k2+2*k3;
  const a=g.roll*(-.5*Math.pow(1-k,3)+.15*k2);
  // the toe leaves the floor at the floor's speed: undo the toe's own forward flick while the foot uncurls
  const flick=turn(leg.tz0,leg.ty0,a).z-turn(leg.tz0,leg.ty0,a0).z;
  // ...and arrives exactly where the landing pose (toes up, turning on the heel) starts
  const land=heel(.15*g.roll),ease=1-fade;
  const z=(2*k3-3*k2+1)*(-g.S/2)+(k3-2*k2+k)*m+(-2*k3+3*k2)*(g.S/2)+(k3-k2)*m+(e.z-flick)*fade+land.z*ease;
  let y=Math.max(e.y*fade,g.clr*Math.sin(Math.PI*Math.pow(k,g.D<.55?.7:1)))+land.y*ease;
  // never scuff: toe and heel stay at least 1.2 cm off the floor in mid-swing
  const tH=y-toe(a).y,hH=y-heel(a).y;y+=Math.max(0,.012-tH,.012-hH)*Math.sin(Math.PI*k);
  return {z,y,foot:a,down:-1}}

// mode 'idle' | 'walk' | 'run'; W = walk amounts.
export function pose(p,t,mode,W){const R=p.R;if(!R)return;
  const run=mode==='run',w=mode!=='idle',stiff=p.robot,g=gait(p,run,W);
  const AA=(run?.6:.32)*W.armSwing*(stiff?.5:1),freq=run?3.6:2.0,ph=t*freq*Math.PI+p.i*.7;
  const ang=a=>rotX(-a),lean=run&&!stiff?.14:0,tw=w&&!stiff?W.twist:0,sw=w&&!stiff?W.hipSway:0;
  // hips lean and drop over the foot that is on the ground (left foot is down around ph = pi); shoulders turn against the hips
  const over=-Math.cos(ph)*p.lr;
  if(R.root!==R.twist)setWorld(p,R.root,I);
  setWorld(p,R.twist,rotY(.09*tw*Math.sin(ph)).multiply(rotZ(.09*sw*over)));
  R.spine.forEach(k=>setWorld(p,k,rotY(-.13*tw*Math.sin(ph)).multiply(ang(lean))));
  setWorld(p,R.head,rotY(.1*tw*Math.sin(ph)).multiply(ang(lean*.4)));
  // ---- legs: plan both feet, lower the body just enough for the planted foot to reach, then bend hip and knee to the foot ----
  const F={};['L','R'].forEach((s,si)=>{if(p.leg[s])F[s]=w?footAt(g,p.leg[s],ph+si*Math.PI):{z:0,y:0,foot:0,down:-1}});
  let drop=0;
  for(const s in F){const L=p.leg[s],f=F[s];if(f.down<0)continue;const reach=Math.sqrt(Math.max(0,((L.L1+L.L2)*.99)**2-(L.dz+f.z)**2));
    drop=Math.max(drop,L.dy-f.y-reach+g.give*Math.sin(Math.PI*Math.min(1,f.down/.4)))}
  // Bounce slider: a little extra dip when both feet are down
  p.o.position.x=p.bx+(w?.022*sw*over:0);p.o.position.y=p.base-(w?drop+(run?.02:.008)*W.bounce*Math.max(0,-Math.cos(2*ph)):0);
  const legs=()=>{p.o.updateMatrixWorld(true);let miss=0;
    ['L','R'].forEach(s=>{const S=R[s],L=p.leg[s],f=F[s];if(!L)return;
      if(!w){setWorld(p,S.thigh,I);setWorld(p,S.calf,I);setWorld(p,S.foot,I);setWorld(p,S.toe,I);return}
      // the foot target is fixed to the ground (its resting spot + the plan), not to the hip, so hip twist cannot drag it
      const H=p.h.worldToLocal(p.bone[S.thigh].getWorldPosition(v1)),tz=L.fz+f.z,ty=L.ay+f.y;
      const dz=tz-H.z,dy=ty-H.y,full=Math.hypot(dz,dy),d=Math.min(full,(L.L1+L.L2)*.993),phi=Math.atan2(dz,-dy);
      const a1=Math.acos(Math.min(1,Math.max(-1,(L.L1*L.L1+d*d-L.L2*L.L2)/(2*L.L1*d))));
      const th1=phi+a1,kz=H.z+L.L1*Math.sin(th1),ky=H.y-L.L1*Math.cos(th1),th2=Math.atan2(tz-kz,-(ty-ky));   // knee bends forward
      setWorld(p,S.thigh,ang(th1-L.t1));setWorld(p,S.calf,ang(th2-L.t2));setWorld(p,S.foot,ang(f.foot));
      // toes never point further down than flat: when the foot tips down the shoe bends at the ball (toes stay level,
      // so the shoe tip cannot dig into the floor); when it tips up for landing the toes come up with it
      setWorld(p,S.toe,ang(Math.max(0,f.foot)));
      if(f.down>=0&&full>d)miss=Math.max(miss,(full-d)*Math.abs(dy)/full)});   // planted foot out of reach: how far short (up/down)
    return miss};
  // a planted foot that cannot reach the ground pulls the body down, then the legs are bent again
  const miss=legs();if(miss>.0005){p.o.position.y-=miss+.002;legs()}
  // ---- arms (opposite to the legs), more elbow bend so the arm never locks straight ----
  ['L','R'].forEach((s,si)=>{const S=R[s],x=ph+si*Math.PI;
    const ar=w?AA*Math.sin(x+Math.PI):0,q=ang(ar).multiply(p.lower[s]||I);setWorld(p,S.up,q);
    const el=ang(w?((run?.6:.15)+(run?.2:.22)*Math.max(0,Math.sin(x+Math.PI-.3)))*W.elbow:.2);
    const qf=el.multiply(q),qh=ang(w?.45*W.wrist*Math.sin(x+Math.PI-.9):0).multiply(qf);   // hand trails behind the forearm
    setWorld(p,S.fore,qf);setWorld(p,S.hand,qh);
    if(p.align[s+'up']){setWorld(p,S.up2,q.clone().multiply(p.align[s+'up']));setWorld(p,S.fore2,qf.clone().multiply(p.align[s+'fore']));setWorld(p,S.hand2,qh.clone().multiply(p.align[s+'fore']))}});
}

// Ground speed (m/s) of a walk or run = how fast the planted foot moves back. The debug treadmill scrolls at it,
// so a foot that slides against the grid shows.
export function groundSpeed(p,mode,W){if(!p.R||mode==='idle')return 0;const g=gait(p,mode==='run',W);return g.S/(g.D*g.T)}

// Joint dots for the editor / debug view: [{key,label,side,bone}] for joints this model has.
export function jointList(p){const out=[];if(!p.R)return out;
  JOINTS.forEach(([key,label,job])=>['L','R'].forEach(s=>{const b=p.bone[p.R[s][job]]||p.o.getObjectByName(p.R[s][job]||'');if(b)out.push({key,label,side:s,bone:b})}));
  return out}
