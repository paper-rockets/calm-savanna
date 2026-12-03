import {makeRng,hash} from './rng.js';

// Separate stream: architecture decisions never depend on foliage or LOD.
export function architecturePlan(kind,seed) {
  const r=makeRng(hash(seed,kind,'building-plan-v1'));
  return {kind,width:.90+r()*.24,depth:.86+r()*.30,height:.93+r()*.16,
    pitch:.78+r()*.42,bays:r()<.48?2:3,dormers:Math.floor(r()*3),
    roofAxis:r()<.5,wing:r()<.48,wingSide:r()<.5?-1:1,
    wingDepth:.62+r()*.22,porch:r()<.65,floorChoice:r(),
    towerHeight:.83+r()*.35,breach:.82+r()*.38,offset:(r()-.5)*.35};
}
