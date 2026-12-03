// Plays a Mixamo move (FBX, Without Skin, files in anims/) on any of the Tripo models.
// Both skeletons start in a T pose facing +z, so each frame every bone simply copies how far the matching
// Mixamo bone has turned from its own T pose (in world space). Hips also copy the up/down and sway, scaled
// to the model's leg length. Works for the 30 models with Mixamo bones and the 7 with Tripo's own bones.
import * as THREE from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';

const SIDE=['Left','Right'];
// Mixamo bone -> Tripo bone (Tripo's own 78-bone skeleton). Bones not listed keep their T pose.
const TRI={mixamorigHips:'Hip',mixamorigSpine:'Waist',mixamorigSpine1:'Spine01',mixamorigSpine2:'Spine02',mixamorigNeck:'NeckTwist01',mixamorigHead:'Head'};
SIDE.forEach(s=>{const t=s[0]+'_',m='mixamorig'+s;
  Object.assign(TRI,{[m+'Shoulder']:t+'Clavicle',[m+'Arm']:t+'Upperarm',[m+'ForeArm']:t+'Forearm',[m+'Hand']:t+'Hand',
    [m+'UpLeg']:t+'Thigh',[m+'Leg']:t+'Calf',[m+'Foot']:t+'Foot',[m+'ToeBase']:t+'ToeBase'});
  [['Index','Index'],['Middle','Mid'],['Ring','Ring'],['Pinky','Pinky'],['Thumb','Thumb']].forEach(([a,b])=>{for(let k=1;k<4;k++)TRI[m+'Hand'+a+k]=t+b+k})});
// 4-armed robots (add_arms.py): the second arm pair copies the first.
const SECOND={L_Upperarm2:'mixamorigLeftArm',L_Forearm2:'mixamorigLeftForeArm',L_Hand2:'mixamorigLeftHand',
  R_Upperarm2:'mixamorigRightArm',R_Forearm2:'mixamorigRightForeArm',R_Hand2:'mixamorigRightHand'};

const loader=new FBXLoader(),cache=new Map();
// Load a move once: {name, src (Mixamo bones, not shown), clip}.
export function loadMove(name){
  if(!cache.has(name))cache.set(name,loader.loadAsync(new URL('anims/'+encodeURIComponent(name)+'.fbx',import.meta.url).href).then(g=>{
    const clip=g.animations[0];clip.name=name;return {name,g,clip}}));
  return cache.get(name)}

const q=new THREE.Quaternion(),pw=new THREE.Quaternion(),v=new THREE.Vector3();

// Join model p (from walker.setup) to a move. Returns {update(dt), time, duration}.
export function retarget(p,move,scene){
  const tgt=p.o,src=move.g.clone(true);   // own copy of the Mixamo bones so several models can play different moves
  src.visible=false;scene.add(src);
  // T pose for both: target bones turned back to how they were loaded (positions keep the skeleton editor's
  // joint moves), source bones before any animation.
  p.restLocal.forEach(([b,,rot])=>b.quaternion.copy(rot));
  tgt.updateMatrixWorld(true);src.updateMatrixWorld(true);
  const mix=!!tgt.getObjectByName('mixamorigHips'),pairs=[];
  const add=(tb,sb)=>{if(!tb||!sb)return;
    pairs.push({tb,sb,srcRest:sb.getWorldQuaternion(new THREE.Quaternion()),tgtRest:tb.getWorldQuaternion(new THREE.Quaternion())})};
  src.traverse(sb=>{if(!sb.isBone)return;add(tgt.getObjectByName(mix?sb.name:TRI[sb.name]),sb)});
  if(!mix)Object.entries(SECOND).forEach(([t,s])=>add(tgt.getObjectByName(t),src.getObjectByName(s)));
  // parents before children, so each bone sees its parent's new turn
  const depth=o=>{let d=0;while(o.parent){d++;o=o.parent}return d};pairs.sort((a,b)=>depth(a.tb)-depth(b.tb));
  // hips: rest heights in world space give the size ratio between the two bodies
  const sh=src.getObjectByName('mixamorigHips'),th=pairs.find(x=>x.sb===sh)?.tb;
  const sRest=sh.getWorldPosition(new THREE.Vector3()),tRest=th.getWorldPosition(new THREE.Vector3()),tRestLocal=th.position.clone();
  const ground=p.h.getWorldPosition(new THREE.Vector3()).y,k=(tRest.y-ground)/Math.max(sRest.y,1e-6);
  const mixer=new THREE.AnimationMixer(src),act=mixer.clipAction(move.clip);act.play();
  const R={duration:move.clip.duration,mixer,bones:pairs.map(x=>x.tb),hips:th,
    update(dt){mixer.update(dt);src.updateMatrixWorld(true);
      // hips position: Mixamo hips movement since T pose, scaled, added to the model's own hips spot
      v.copy(sh.getWorldPosition(v)).sub(sRest).multiplyScalar(k).add(tRest);
      th.parent.updateWorldMatrix(true,false);th.position.copy(th.parent.worldToLocal(v));
      for(const x of pairs){x.sb.getWorldQuaternion(q).multiply(pw.copy(x.srcRest).invert()).multiply(x.tgtRest);   // world turn for the target bone
        x.tb.parent.getWorldQuaternion(pw);x.tb.quaternion.copy(pw.invert().multiply(q));x.tb.updateMatrixWorld(true)}},
    get time(){return act.time},set time(t){act.time=t;mixer.update(0)},
    dispose(){mixer.stopAllAction();scene.remove(src);th.position.copy(tRestLocal)}};
  R.update(0);return R}

// Bake a move into an ordinary clip for model p (each bone's own turn + hips position, fps samples), so many copies
// of the model can play it with three's AnimationMixer and no retarget work each frame. A generator: it yields every
// few samples so the game can spread the work over frames. The clip's userData.speed = how fast the planted foot
// slides back (m/s at the model's size), so walks can be timed to the ground speed. p is left in its T pose.
export function* bakeClip(p,move,fps=30){
  const tmp=new THREE.Group(),R=retarget(p,move,tmp),n=Math.max(2,Math.round(R.duration*fps)+1),times=new Float32Array(n);
  const qs=R.bones.map(()=>new Float32Array(n*4)),pos=new Float32Array(n*3);
  const fa=p.bone[p.R.L.foot],fb=p.bone[p.R.R.foot],a=new THREE.Vector3(),b=new THREE.Vector3();let last=null,slide=0,span=0;
  for(let i=0;i<n;i++){const t=Math.min(R.duration,i/fps);times[i]=t;R.time=t;R.update(0);
    R.bones.forEach((bn,j)=>bn.quaternion.toArray(qs[j],i*4));R.hips.position.toArray(pos,i*3);
    if(fa&&fb){fa.getWorldPosition(a);fb.getWorldPosition(b);const low=a.y<b.y?0:1,z=low?b.z:a.z;   // the lower foot is the planted one
      if(last&&last.low===low){slide+=Math.abs(z-last.z);span+=t-last.t}last={low,z,t}}
    if(i%8===7)yield}
  const tracks=R.bones.map((bn,j)=>new THREE.QuaternionKeyframeTrack(bn.name+'.quaternion',times,qs[j]));
  tracks.push(new THREE.VectorKeyframeTrack(R.hips.name+'.position',times,pos));
  R.dispose();p.restLocal.forEach(([bn,,rot])=>bn.quaternion.copy(rot));p.o.updateMatrixWorld(true);
  const clip=new THREE.AnimationClip(move.name,R.duration,tracks);clip.userData={speed:span>0?slide/span:0};return clip}
