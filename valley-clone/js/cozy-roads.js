// Roads are pigment/splat strips on the actual ground mesh: exact terrain contact,
// no offset mesh, depth fighting, extra road draw call, or floating shoulder.
import { Path, resample, smooth } from './geom.js';
import { roadWidth, wornRoadHex } from './road-wear.js';
import { makeRng, hash } from './rng.js';
import { dryPoint } from './cozy-paths.js';
const alpha=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`;};
// A road's strokes are drawn sharp, in their exact order, on a scratch layer, and that layer is blurred ONCE over
// the road's own area (at the strokes' average softness). A blur filter on every 1.4 m stroke = thousands of blur
// passes on the graphics card per village, which froze low flight for 4-11 s each time a village was painted.
let scratch=null;
const scratchFor=S=>{if(!scratch||scratch.width<S){scratch=document.createElement('canvas');scratch.width=scratch.height=S;}return scratch;};
export function* paintCozyRoads(L,g,s,SEAS,X,Z,M){
  const winter=L.season==='winter',r=makeRng(hash(L.seed,'road-edge-pigment'));
  const strokeNow=(ctx,pts,w,color,a)=>{ctx.save();ctx.globalAlpha=a;ctx.filter='none';ctx.strokeStyle=color;ctx.lineWidth=M(w);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();pts.forEach(([x,z],i)=>i?ctx.lineTo(X(x),Z(z)):ctx.moveTo(X(x),Z(z)));ctx.stroke();ctx.restore();};
  // one ordered list of strokes per canvas (ground picture g, splat mask s)
  let passes=new Map();
  const stroke=(ctx,pts,w,color,a=1,blur=0)=>{if(!passes.has(ctx))passes.set(ctx,{ctx,blurs:[],ops:[]});const q=passes.get(ctx);q.ops.push([pts,w,color,a]);if(blur)q.blurs.push(blur);};
  const flush=()=>{
    for(const {ctx,blurs,ops} of passes.values()){
      const blur=blurs.length?blurs.reduce((a,b)=>a+b,0)/blurs.length:0;
      if(!blur){for(const o of ops)strokeNow(ctx,...o);continue;}
      const S=ctx.canvas.width;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      for(const [pts,w] of ops){const pad=M(w)/2+blur*3+2;for(const [x,z] of pts){x0=Math.min(x0,X(x)-pad);x1=Math.max(x1,X(x)+pad);y0=Math.min(y0,Z(z)-pad);y1=Math.max(y1,Z(z)+pad);}}
      const bx=Math.max(0,Math.floor(x0)),by=Math.max(0,Math.floor(y0)),bw=Math.min(S,Math.ceil(x1))-bx,bh=Math.min(S,Math.ceil(y1))-by;
      if(bw<=0||bh<=0)continue;
      const sc=scratchFor(S),c=sc.getContext('2d');
      c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1;c.filter='none';c.clearRect(0,0,bw,bh);
      // the splat canvas adds ('lighter'): strokes go on the layer at 1/4 strength and the blurred layer is added 4 times,
      // so overlaps are not cut off at full brightness before the blur (same sums as blurring each stroke)
      const reps=ctx.globalCompositeOperation==='lighter'?4:1;
      c.translate(-bx,-by);c.globalCompositeOperation=ctx.globalCompositeOperation;
      for(const [pts,w,color,a] of ops)strokeNow(c,pts,w,color,a/reps);
      c.restore();
      ctx.save();ctx.globalAlpha=1;ctx.filter=`blur(${blur}px)`;for(let n=0;n<reps;n++)ctx.drawImage(sc,0,0,bw,bh,bx,by,bw,bh);ctx.restore();
    }
    passes=new Map();
  };
  const paving=(x,z)=>{
    let k=L.island?0:1-smooth(L.R*.18,L.R*.42,Math.hypot(x,z));
    for(const site of L.sites||[])k=Math.max(k,1-smooth(site.R*.18,site.R*.42,Math.hypot(x-site.x,z-site.z)));
    for(const p of L.plazas)if(p.kind!=='green')k=Math.max(k,1-smooth(p.r-1,p.r+7,Math.hypot(x-p.x,z-p.z)));
    return k;
  };
  for(const road of [...L.roads].sort((a,b)=>b.width-a.width)){
    yield;
    const path=new Path(resample(road.path.pts,1.5)),origin=L.roadOrigin||[0,0];
    for(let d=0;d<path.len;d+=1.4){
      const a=path.at(d),b=path.at(Math.min(path.len,d+1.6)),x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      const w=road.width*roadWidth(x+origin[0],z+origin[1]),pts=[[a.x,a.z],[b.x,b.z]];
      const dirt=winter?'#d1c7b9':wornRoadHex(SEAS.wet?'#a68b6e':'#c3a57d',x+origin[0],z+origin[1]);
      stroke(g,pts,w+.75,dirt,.35,M(.38));stroke(g,pts,w-.18,dirt,.95,M(.12));
      stroke(s,pts,w-.1,'rgb(0,255,0)',1,M(.32));
      const cobble=paving(x,z);if(cobble>.001){stroke(g,pts,w-.35,winter?'#ddd6cb':'#c2b5a0',cobble);stroke(s,pts,w-.25,'rgb(255,0,0)',cobble,M(.35));}
      if(!winter&&cobble<.98&&w>2.2){
        for(const side of [-1,1])stroke(g,[[a.x+a.nx*side*.68,a.z+a.nz*side*.68],[b.x+b.nx*side*.68,b.z+b.nz*side*.68]],.28,'#876c51',.3*(1-cobble),M(.1));
        if(road.kind==='track'||road.kind==='lane'||road.rural)stroke(g,pts,.45,SEAS.grass,.35*(1-cobble),M(.12));
      }
    }
    flush();
    if(!winter)for(let d=r.range(0,4);d<path.len;d+=r.range(2.8,6.5)){
      const p=path.at(d),side=r.sign(),w=road.width*roadWidth(p.x+origin[0],p.z+origin[1]);
      const off=w/2+r.range(-.15,.7),x=p.x+p.nx*side*off,z=p.z+p.nz*side*off;
      if(!dryPoint(L,x,z,.3))continue;
      // Small stones and flat painted grass tufts, not dense blade geometry.
      g.fillStyle=r()<.45?'#ada58e':alpha(SEAS.grassDark,.4);g.beginPath();g.ellipse(X(x),Z(z),M(r.range(.08,.2)),M(r.range(.05,.16)),r()*Math.PI,0,Math.PI*2);g.fill();
      if(r()<.5){g.strokeStyle=alpha(SEAS.grass,.65);g.lineWidth=Math.max(1,M(.12));g.beginPath();g.moveTo(X(x-.18),Z(z));g.quadraticCurveTo(X(x),Z(z-.2),X(x+.2),Z(z+.05));g.stroke();}
    }
  }
  for(const p of L.paths){yield;const pts=p.pts||[p.a,p.b];stroke(g,pts,p.w+.55,'#b99c76',.3,M(.28));stroke(g,pts,p.w,winter?'#d6d0c8':'#c8af89',.85,M(.12));stroke(s,pts,p.w,'rgb(0,200,0)',1,M(.2));}
  flush();
}
export function dressRoadEdges(L,S){
  const rng=makeRng(hash(L.seed,'cozy-road-furniture'));
  const walks=L.paths.map(p=>({path:new Path(p.pts||[p.a,p.b]),w:p.w}));
  const clear=(x,z,r)=>dryPoint(L,x,z,r)&&walks.every(p=>p.path.nearest(x,z).d>p.w/2+r+.45)&&S.circleFree(x,z,r,{margin:.25,roadMargin:.1,ignoreTags:['garden']});
  // Remove older furniture placed in the now-authoritative door corridors.
  L.props=L.props.filter(p=>!['lamp','bench','flowerpots','crates','barrels'].includes(p.kind)||walks.every(w=>w.path.nearest(p.x,p.z).d>w.w/2+.65));
  L.fences=L.fences.filter(f=>!resample(f.pts,.5).some(([x,z])=>walks.some(w=>w.path.nearest(x,z).d<w.w/2+.25)));
  for(const road of L.roads){
    if(road.kind==='quay')continue;
    for(let d=rng.range(5,12);d<road.path.len;d+=rng.range(13,28)){
      const p=road.path.at(d);if(Math.hypot(p.x,p.z)>L.R*1.08)continue;
      const side=rng.sign(),off=road.width/2+rng.range(1.1,1.8),x=p.x+p.nx*side*off,z=p.z+p.nz*side*off;
      if(!clear(x,z,1))continue;
      const kind=rng()<.55?'bench':'lamp';if(kind==='lamp'&&!L.feat.lamps)continue;
      L.props.push({kind,x,z,rot:Math.atan2(-p.nx*side,-p.nz*side)});S.addCircle(x,z,1,'prop');
      if(rng()<.5){const pts=[-2.5,0,2.5].map(t=>{const q=road.path.at(d+t);return[q.x+q.nx*side*(off+.9),q.z+q.nz*side*(off+.9)];});if(resample(pts,.5).every(q=>clear(...q,.45)))L.fences.push({pts,kind:'fence'});}
    }
  }
}
