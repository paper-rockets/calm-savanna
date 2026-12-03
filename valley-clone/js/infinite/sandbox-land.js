// Sandbox-only valley island: the owner's Painted valley (valley-shape.js) set in a big island about
// 6 x 5 km. All workers use the same seed and shape.
import { MacroWorld } from './procedural/macro-world.js';
import { createStreamLand } from './stream-land.js';
import { worldToRegion } from './world-coordinates.js';
import { LAKE_DIRS } from './procedural/watersheds.js';
import { TARN, FOREST_FRINGE, toValley, valleyLand, islandShape, fieldsAt, forestAt, riverDistance, tarnDistance, riverPoints } from './valley-shape.js';
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const linear=hex=>{const n=parseInt(hex.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>(v/255)**2.2);};
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const SCREE_GREEN=linear('#9d9682');   // grey-brown loose stone (green island)
// multipliers on the game's grey rock: sandstone, warm grey, mossy, pale limestone
const STONE=[[1.18,1.02,.78],[1.08,1.0,.88],[.92,1.02,.8],[1.22,1.15,1.0],[1.1,.96,.8]];
// Scree (loose stone) at the foot of steep faces, both islands (owner 2026-11-15 audit: talus under cliffs). Loose rock
// rests at about 32-42 degrees, so it is painted on that slope band just below the bare-rock slopes, in broken patches
// and streaks (about 9-40 m), never on the beach. 0..1; paint only, the land shape is unchanged.
export function screeAt(M,x,z,h,slope){
  if(h<4||slope<.62)return 0;
  const band=smooth(.62,.88,slope)*(1-smooth(1.25,1.6,slope));
  const patch=smooth(.38,.66,M.nDetail.fbm(x/9+41,z/9-17,2)*.5+.5+M.nFine.fbm(x/40-3,z/40+8,2)*.3);
  return band*(.15+.85*patch)*smooth(4,9,h);
}
export class IslandWorld extends MacroWorld {
  // no mountains and only a breath of the game's own hills: the valley shape carries the land
  constructor(seed){super(seed);this.form={land:0,islands:1,mtn:0,hills:.12,temp:.12,moist:0};
    // softer shore paint (owner 2026-11-15, muddy coast): fewer dark weed / rock patches in the shallows, and bare
    // shore rock only on steep ground (slope 0.45-0.9), so flat rocky shelves stay sand and grass (macro-world.js)
    this.seaPatchK=.25;this.shoreRockSlope=[.45,.9];}
  landField(x,z){return .04+islandShape(x,z)*.34;}
  // Soft coast, both islands (owner 2026-11-15: pointed hills and spikes along the shore, "make it much softer").
  // The game's cove / point / nub wobble is added to the land mask in mask units; divided by this island's gentle
  // land slope it swung the coast distance by ~75 m over 26-70 m, i.e. the distance rose up to ~7 m per metre, and the
  // shore profile (which climbs with that distance) became pyramids and needles. Here the wobble is written in METRES
  // of coastline movement (times the local land slope), with each size kept to a gentle rise (under ~0.3 m per m),
  // so coves and points stay but the ground behind them rises smoothly.
  coastMask(x,z,broadLand=this.landField(x,z)){
    const smooth0=broadLand-.04+this.form.land;
    if(Math.abs(smooth0)>.33)return {landMask:smooth0,nearCoast:0,smoothMask:smooth0};   // far from the shore (the wobble is under .01): no extra work
    const e=25,gx=(this.landField(x+e,z)-broadLand)/e,gz=(this.landField(x,z+e)-broadLand)/e,G=Math.max(Math.hypot(gx,gz),1.5e-4);
    this._mx=x;this._mz=z;this._mgx=gx;this._mgz=gz;   // getBroadElevation reuses this slope (same 25 m step)
    const smoothMask=broadLand-.04+this.form.land;
    const rocky=this.coastRocky(x,z);
    const wob=this.nRelief.fbm(x/420+9,z/420-4,2)*34            // broad bays and headlands (about 400 m)
      +this.nDetail.fbm(x/170+9,z/170-4,2)*12                    // coves and points (about 170 m)
      +this.nFine.fbm(x/70+7,z/70+3,2)*(3+4*rocky);              // small bumps, a little more on rocky shores
    const landMask=smoothMask+G*wob;
    return {landMask,nearCoast:1-smooth(0,.3,Math.abs(landMask)),smoothMask};
  }
  // cliffs: half as often and half as tall, so headlands are steep slopes rather than walls
  coastCliff(x,z,rocky=this.coastRocky(x,z)){return super.coastCliff(x,z,rocky)*.5;}
  getBroadElevation(x,z){const h=super.getBroadElevation(x,z);return h<0?h*.62:h;}
  terrainRelief(x,z,d){
    // the game cuts its own random valleys (up to 16 m); put that back, the valley has its own floor
    const landT=smooth(-.08,.16,this.landField(x,z)-.04);
    const dip=smooth(.2,0,Math.abs(this.nValleys.fbm(x/1400,z/1400,2)))*16*landT;
    // hills come down to the coast; the river's low ground runs on to the sea
    const v=valleyLand(x,z);
    return dip+(v>0?v*smooth(30,600,d):v);
  }
  // Painted valley's hills are green to the top: bare rock only on steep faces, never just for being high
  rockAt(x,z,h,slope){return smooth(.95,1.7,slope+this.nRelief.n2(x/750+17,z/750-8)*.12);}
  getClimate(x,z,h){return {temp:.58,moist:.5,biomeId:h<=0?0:8,isOcean:h<=0,isAlpine:false,isForest:false};}
  getSurface(x,z,h,slope,wet){
    const s=super.getSurface(x,z,h,slope,wet);
    if(h<=0||Number.isFinite(wet))return s;
    const t=this.nFine.fbm(x/180,z/180,2)*.5+.5;
    // Painted valley's meadowGreen (src/lib/glsl.js): mid, sunny, and darker lush patches
    const lush=smooth(.55,.8,this.nHills.fbm(x/260+40,z/260-12,2)*.5+.5)*.45;
    const grass=blend(blend(linear('#6eb553'),linear('#95c761'),t*.6),linear('#3f894b'),lush);
    const sand=linear('#f5dfa2');
    const steep=Math.max(s.rock,smooth(.95,1.5,slope)*.95),sc=screeAt(this,x,z,h,slope);
    const rw=Math.max(steep,sc*.5),rock=blend(blend(linear('#b4ab86'),linear('#eee2ba'),t),SCREE_GREEN,sc*(1-steep));
    const land=blend(grass,sand,s.sand),c=blend(land,rock,rw);
    Object.assign(s,{r:c[0],g:c[1],b:c[2],rock:rw,snow:0,
      landCol:grass,groundCol:land,sandCol:sand,rockCol:rock});return s;
  }
}
// world / opt: the savanna island (savanna-land.js) passes its own world and turns the farm fields off; the green island uses neither
export function createSandboxLand(seed,world=new IslandWorld(seed),opt={}){
  const land=createStreamLand(seed,world);land.mode=opt.mode||'island-sandbox';
  // Water: only the valley's own river and tarn (the game's random lakes and rivers are off).
  // Each belongs to the region of its first point, so it is listed once.
  let water=null;
  const valleyWater=()=>{
    if(water)return water;
    const H=(x,z)=>land.macro.getBroadElevation(x,z),[cx,cz]=TARN.at,shore=[];
    let level=Infinity;
    for(let a=0;a<LAKE_DIRS;a++){
      const ang=a/LAKE_DIRS*Math.PI*2,c=Math.cos(ang),s=Math.sin(ang);
      const d=1/Math.max(1e-3,tarnDistance(cx+c,cz+s));shore.push(d);
      for(const k of [1.05,1.2,1.4])level=Math.min(level,H(cx+c*d*k,cz+s*d*k)-.25);
    }
    const tarn={x:cx,z:cz,r:Math.max(...shore),level,shore,bottom:level-2.4};
    const river=riverPoints(H);
    water={tarn,river,tarnKey:key(cx,cz),riverKey:key(river[0].x,river[0].z)};
    return water;
  };
  const key=(x,z)=>{const r=worldToRegion(x,z);return r.rx+','+r.rz;};
  land.cache.hydro.generateRegionHydrology=(rx,rz,size,riversEnabled=true)=>{
    const w=valleyWater(),k=rx+','+rz;
    return {rivers:riversEnabled&&k===w.riverKey?[w.river]:[],lakes:k===w.tarnKey?[w.tarn]:[],nearLakes:[w.tarn]};
  };
  land.cache.hydro.regionLakes=(rx,rz)=>{const w=valleyWater();return rx+','+rz===w.tarnKey?[w.tarn]:[];};
  // Tree size: woods a little over game size, the lone meadow trees big (Painted valley's "one great tree").
  // Colour: only a light darkening (was .63/.72/.65, owner: too dull).
  land.decorateChunk=data=>{
    for(const p of data.trees||[]){
      const kind=Math.floor(p.k/2);
      // rocks: warm, varied stone instead of one cool grey (owner: "just grey")
      if(kind===10){for(let i=0,n=0;i<p.c.length;i+=3,n++){const t=STONE[(Math.imul(n+7,2654435761)>>>28)%STONE.length];p.c[i]*=t[0];p.c[i+1]*=t[1];p.c[i+2]*=t[2];}continue;}
      for(let i=0;i<p.m.length;i+=16){
        const x=p.m[i+12],z=p.m[i+14],s=forestAt(x,z,land.height(x,z)-26)>.5?1.5:2.1;
        for(const k of [0,1,2,4,5,6,8,9,10])p.m[i+k]*=s;
      }
      for(let i=0;i<p.c.length;i+=3){p.c[i]*=.9;p.c[i+1]*=.95;p.c[i+2]*=.85;}
    }
  };
  const at=land.use.at,colour=land.use.colour,surface=land.surface;
  // Open farmland on the plain round the hamlet (Painted valley's fields), parcels lined up with the valley.
  const fieldLength = 285, fieldWidth = 210;
  const farm=(x,z,h,slope)=>{
    if(opt.noFields||h<4||slope>.56||fieldsAt(x,z)<.08||riverDistance(x,z)<45||tarnDistance(x,z)<2.4)return null;
    const [vu,vv]=toValley(x,z),u=vu+.22*vv,v=vv-.12*vu,i=Math.floor(u/fieldLength),j=Math.floor(v/fieldWidth);
    // Pick the field district one parcel at a time so its edge does not slice across planted ground.
    const cu=((i+.5)*fieldLength-.22*(j+.5)*fieldWidth)/1.0264,cv=(j+.5)*fieldWidth+.12*cu;
    if(fieldsAt(.6*cu-.8*cv,.8*cu+.6*cv)<.48)return null;
    const a=u-i*fieldLength,b=v-j*fieldWidth,edge=Math.min(a,fieldLength-a,b,fieldWidth-b);
    // a grass strip between the parcels with a loose, hand-painted edge (owner 2026-11-12: no blocky squares)
    if(edge<3.7+land.macro.nFine.n2(x/24,z/24)*1.4+land.macro.nFine.n2(x/61+9,z/61-4)*2+land.macro.nFine.n2(x/7-3,z/7+5)*.55)return null;
    return {i,j,a,b,edge,gold:((i+j)%3+3)%3!==0};
  };
  // the sharp near ground picture (near-atlas-data.js, 1 m dots) is drawn wherever the valley's fields are
  land.fieldsNear=(x,z)=>fieldsAt(x,z)>.2;
  // Trees follow Painted valley's forestAt: woods on the hills (pines up high, broadleaf lower), none on the
  // fields, river banks or round the tarn, and no lone trees in the open meadow (removed 2026-11-12).
  let woodsHigh=false;
  land.use.at=(x,z,h,slope)=>{
    const q=at(x,z,h,slope),f=farm(x,z,h,slope);
    woodsHigh=false;
    if(q.kind===1||q.kind===2){
      const w=forestAt(x,z,h-26);
      q.kind = w > .5 ? 2 : 1;
      woodsHigh = q.kind === 2 && h > 85;
      // Sparse trees on the shoulder of existing woods, rising smoothly into the forest interior.
      q.trees = .0016 * smooth(FOREST_FRINGE, .58, w) + .0084 * smooth(.51, .72, w);
      q.rocks*=.15;   // Painted valley's meadow is nearly stone-free: a few rocks, mostly in the clusters
    }
    if(q.crop&&q.kind===3)q.crop={...q.crop,lin:linear(q.rowS>0?'#d4ae52':'#8fa04e')};
    if(f&&q.kind!==6&&q.kind!==4&&q.kind!==5){q.kind=3;q.trees=0;q.rocks=0;q.crop={lin:linear(f.gold?'#e5ba49':'#99ae43'),rows:.7};q.rowC=.92;q.rowS=.39;q.rowK=.7;q.edgeD=f.edge;q.pu=f.a;q.pv=f.b;q.I={seed:seed+f.i*31+f.j};}
    return q;
  };
  land.use.colour=(x,z,h,slope)=>colour(x,z,h,slope);
  land.surface=(x,z,h,slope,wet)=>{
    const s=surface(x,z,h,slope,wet),f=farm(x,z,h,slope);
    if(f&&!Number.isFinite(wet)&&(s.rock||0)<.25&&land.use.at(x,z,h,slope).kind===3){const c=linear(f.gold?'#e5ba49':'#99ae43');Object.assign(s,{r:c[0],g:c[1],b:c[2],crop:1,rowC:.92,rowS:.39,rowK:.7,edgeD:f.edge,landCol:c,groundCol:c});}
    return s;
  };
  // Use rounded oak/fruit canopies in both the main thread and chunk workers.
  const setStyle=land.use.setStyle;
  land.use.setStyle=style=>setStyle({...style,trees:[[0,.78],[6,.22]],grass:opt.grass||'#6eb553',group:1});
  land.use.setStyle(null);
  const treeKind=land.use.treeKind;
  land.use.treeKind=r=>woodsHigh?(r<.65?2:7):land.use.U.kind===2?(r<.6?0:7):treeKind(r);
  return land;
}
