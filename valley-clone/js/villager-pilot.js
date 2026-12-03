// Own procedural villagers for the three-person quality trial; no imported geometry or textures.
import * as THREE from 'three';
const PILOTS=new Set(['Farmer','Woman, long hair','Boy']);
export const isVillagerPilot=shape=>!!shape&&PILOTS.has(shape.name);
const BUILD={adult:{k:1,head:.80},kid:{k:.75,head:1}};
const TAU=Math.PI*2;
function mesh(parent,geometry,col,p=[0,0,0],r=[0,0,0],scale=[1,1,1]){
  const o=new THREE.Mesh(geometry);o.userData={col,line:false};o.position.fromArray(p);o.rotation.set(...r);o.scale.fromArray(scale);parent.add(o);return o;
}
function pivot(parent,p,kind){const o=new THREE.Group();o.position.fromArray(p);o.userData={axis:'x',kind};parent.add(o);return o;}
function skin(o,to,band){o.userData.skinTo=to;o.userData.skinBand=band;return o;}
function geometry(p,ix){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g;}
// Ring profile [y,x radius,z radius,x centre,z centre,fold]. Profiles are always bottom-to-top.
// Squared ellipses soften the cloth planes while preserving rounded shoulders and limbs.
function loft(rings,n,caps=true,pleats=0,squareness=1){
  const p=[],ix=[];
  for(const [y,rx,rz,x=0,z=0,fold=0] of rings)for(let i=0;i<n;i++){
    const a=TAU*i/n,c=Math.cos(a),s=Math.sin(a),f=1+fold*Math.cos(a*pleats+.4);
    p.push(x+Math.sign(c)*Math.pow(Math.abs(c),squareness)*rx*f,y,z+Math.sign(s)*Math.pow(Math.abs(s),squareness)*rz*f);
  }
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=(j+1)*n+i,c=j*n+(i+1)%n,d=(j+1)*n+(i+1)%n;ix.push(a,b,c,c,b,d);}
  if(caps)for(const j of [0,rings.length-1]){const r=rings[j],k=p.length/3;p.push(r[3]||0,r[0],r[4]||0);for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;ix.push(...(j===0?[k,a,b]:[k,b,a]));}}
  return geometry(p,ix);
}
function ball(n=8,h=4){return new THREE.SphereGeometry(1,n,h);}
function disk(rx,ry,n=8){const p=[0,0,0],ix=[];for(let i=0;i<n;i++){const a=i*TAU/n;p.push(Math.cos(a)*rx,Math.sin(a)*ry,0);}for(let i=0;i<n;i++)ix.push(0,i+1,(i+1)%n+1);return geometry(p,ix);}
function panel(points,ix){const fixed=[...ix];for(let i=0;i<fixed.length;i+=3){const a=points[fixed[i]],b=points[fixed[i+1]],c=points[fixed[i+2]];if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0)[fixed[i+1],fixed[i+2]]=[fixed[i+2],fixed[i+1]];}return geometry(points.flat(),fixed);}
function strip(points,width){const p=[],ix=[];for(let i=0;i<points.length;i++){const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;const q=points[i];p.push(q[0]-dy/d*width/2,q[1]+dx/d*width/2,q[2],q[0]+dy/d*width/2,q[1]-dx/d*width/2,q[2]);if(i){const k=i*2;ix.push(k-2,k-1,k,k,k-1,k+1);}}return geometry(p,ix);}
function tube(points,r,n=6){
  const p=[],ix=[],up=new THREE.Vector3(0,1,0);
  for(let j=0;j<points.length;j++){
    const a=new THREE.Vector3(...points[Math.max(0,j-1)]),b=new THREE.Vector3(...points[Math.min(points.length-1,j+1)]),t=b.sub(a).normalize();
    const x=new THREE.Vector3().crossVectors(t,up);if(x.lengthSq()<.01)x.set(1,0,0);else x.normalize();const z=new THREE.Vector3().crossVectors(t,x).normalize();
    for(let i=0;i<n;i++){const a=i*TAU/n,c=Math.cos(a)*r,s=Math.sin(a)*r;p.push(points[j][0]+x.x*c+z.x*s,points[j][1]+x.y*c+z.y*s,points[j][2]+x.z*c+z.z*s);}
  }
  for(let j=0;j<points.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+i,d=(j+1)*n+(i+1)%n;ix.push(a,b,c,b,d,c);}return geometry(p,ix);
}
const HEAD=[[0,.055,.042],[.028,.124,.087],[.072,.177,.134],[.139,.220,.179],[.236,.237,.204],[.335,.225,.198],[.416,.179,.162],[.477,.083,.081],[.49,.012,.012]];
function headGeometry(near,kid=false){
  const rings=(near?HEAD:[HEAD[0],HEAD[2],HEAD[4],HEAD[6],HEAD[8]]).map(r=>[...r]);
  if(kid)for(const r of rings)if(r[0]<.15)r[1]*=.83+.17*Math.min(1,r[0]/.15);
  const g=loft(rings,near?12:7),p=g.attributes.position,col=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),v=z>.105?Math.exp(-(((Math.abs(x)-.145)/.043)**2)-((y-.174)/.061)**2):0;col.push(1,1-.085*v,1-.145*v);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));return g;
}
function front(x,y){let a=HEAD[0],b=HEAD[1];for(let i=1;i<HEAD.length;i++)if(y<=HEAD[i][0]){a=HEAD[i-1];b=HEAD[i];break;}const t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0]))),rx=a[1]+(b[1]-a[1])*t,rz=a[2]+(b[2]-a[2])*t;return rz*Math.sqrt(Math.max(.01,1-(x/rx)**2))*.976;}
function face(parent,near){
  for(const s of [-1,1]){
    const x=s*.076,y=.234,z=front(x,y);
    if(near){mesh(parent,ball(8,4),0x30241b,[x,y,z+.003],[0,s*.27,0],[.016,.034,.011]);
      mesh(parent,strip([[s*.051,.29,front(s*.051,.29)+.009],[s*.073,.296,front(s*.073,.296)+.009],[s*.100,.289,front(s*.100,.289)+.009]],.012),'hair');
    }else mesh(parent,disk(.019,.032,6),0x30241b,[x,y,z+.005],[0,s*.3,0]);
  }
  mesh(parent,ball(near?7:4,near?4:2),'skin',[0,.188,front(0,.188)+.009],[.3,0,0],[.015,.021,.023]);
  const smile=[],steps=near?8:3;for(let i=0;i<=steps;i++){const x=-.041+i*.082/steps,y=.123+.013*(x/.041)**2;smile.push([x,y,front(x,y)+.006]);}
  mesh(parent,strip(smile,near?.007:.009),0x97533e);
}
// Closed chunky hair pieces with tapered pointed ends and rounded front planes.
function wedge(parent,outline,depth=.042,col='hair'){
  let area=0;for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length];area+=a[0]*b[1]-b[0]*a[1];}if(area<0)outline=[...outline].reverse();
  const n=outline.length,p=[],ix=[],c=[0,0,0];for(const q of outline)for(let k=0;k<3;k++)c[k]+=q[k]/n;
  for(const q of outline)p.push(...q);for(const q of outline)p.push(q[0],q[1],q[2]-depth);
  const a=p.length/3;p.push(c[0],c[1],c[2]+depth*.36);const b=p.length/3;p.push(c[0],c[1],c[2]-depth*1.04);
  for(let i=0;i<n;i++){const j=(i+1)%n;ix.push(a,i,j,b,n+j,n+i,i,n+i,j,j,n+i,n+j);}
  return mesh(parent,geometry(p,ix),col);
}
function scalp(parent,near){
  const n=near?12:8,rows=near?4:2,p=[],ix=[];
  const profile=y=>{if(y>=.49)return [.018,.018];let a=HEAD[0],b=HEAD[1];for(let k=1;k<HEAD.length;k++)if(y<=HEAD[k][0]){a=HEAD[k-1];b=HEAD[k];break;}const t=(y-a[0])/(b[0]-a[0]);return [a[1]+(b[1]-a[1])*t+.026,a[2]+(b[2]-a[2])*t+.026];};
  for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){const a=TAU*i/n,front=Math.max(0,Math.sin(a)),edge=.118+front*.224+.010*Math.sin(a*3),t=j/rows,y=.52*(1-t)+edge*t,[rx,rz]=profile(y);p.push(Math.cos(a)*rx,y,Math.sin(a)*rz-.003);}
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+i,d=(j+1)*n+(i+1)%n;ix.push(a,b,c,b,d,c);}
  const top=p.length/3;p.push(0,.525,-.003);for(let i=0;i<n;i++)ix.push(top,(i+1)%n,i);
  mesh(parent,geometry(p,ix),'hair');
}
function hair(parent,near,woman,kid){
  scalp(parent,near);
  wedge(parent,[[-.206,.401,.13],[-.024,.50,.108],[-.024,.386,.210],[-.127,.263,.211],[-.188,.322,.193]]);
  wedge(parent,[[.002,.493,.127],[.188,.431,.102],[.214,.331,.172],[.108,.283,.216],[.051,.349,.224]]);
  if(near){wedge(parent,[[-.026,.517,.103],[.061,.498,.131],[.105,.397,.192],[.022,.326,.225],[-.008,.365,.224]],.045);
    for(const s of [-1,1])wedge(parent,[[s*.177,.395,.045],[s*.236,.316,.085],[s*.228,.186,.091],[s*.209,.154,.092],[s*.177,.253,.122]],.064);}
  if(woman){
    // A connected, closed rear mass covers the nape; separate locks only alter its silhouette.
    mesh(parent,loft(near?[[-.175,.175,.101,0,-.119],[-.082,.225,.135,0,-.112],[.092,.247,.165,0,-.087],[.286,.244,.187,0,-.057],[.407,.19,.17,0,-.025]]:[[-.175,.18,.108,0,-.119],[.07,.242,.16,0,-.088],[.30,.237,.188,0,-.057],[.407,.19,.17,0,-.025]],near?12:6,true,4),'hair');
    for(const side of [-1,1])wedge(parent,[[side*.165,.335,.125],[side*.253,.245,.067],[side*.262,.045,.085],[side*.217,-.11,.112],[side*.167,.112,.164]],.058);
    if(near){for(const x of [-.12,.012,.136])wedge(parent,[[x-.061,.10,-.205],[x+.058,.11,-.214],[x+.071,-.106,-.205],[x+.026,-.21,-.191],[x-.058,-.102,-.196]],.055);
      mesh(parent,ball(6,3),'accent',[.224,.01,-.049],[0,0,.25],[.028,.018,.024]);}
  }else if(near){for(const s of [-1,1])wedge(parent,[[s*.198,.271,-.084],[s*.23,.182,-.037],[s*.173,.081,-.058],[s*.133,.145,-.110]],.053);
    if(kid)wedge(parent,[[-.20,.423,.001],[-.22,.476,-.048],[-.096,.498,.0],[-.137,.368,.12]],.06);}
}
function straw(parent,near){
  const n=near?14:6,p=[],ix=[],profile=[[.208,.366],[.337,.343],[.425,.326],[.427,.342],[.337,.361],[.207,.383]];
  for(const [r,y] of profile)for(let i=0;i<n;i++){const a=i*TAU/n,drop=.014*Math.sin(a*2+.6);p.push(Math.cos(a)*r,y+drop,Math.sin(a)*r*.88);}
  for(let j=0;j<profile.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=(j+1)*n+i,c=j*n+(i+1)%n,d=(j+1)*n+(i+1)%n;ix.push(a,b,c,c,b,d);}mesh(parent,geometry(p,ix),'hat',[0,0,0],[-.04,0,.028]);
  mesh(parent,loft([[.356,.264,.246],[.438,.255,.239],[.594,.176,.164],[.628,.124,.118]],near?10:5),'hat',[0,0,0],[-.04,0,.028]);
  mesh(parent,loft([[.398,.263,.247],[.439,.260,.244]],near?10:5),'accent',[0,0,0],[-.04,0,.028]);
}
function cap(parent,near){
  mesh(parent,loft([[.387,.254,.235],[.432,.257,.238],[.54,.205,.194],[.597,.061,.080]],near?12:6),'hat',[.02,0,-.055],[.12,0,-.13]);
  mesh(parent,loft([[.398,.137,.094,0,.176],[.416,.148,.103,0,.176]],near?8:4),'hat',[.02,0,-.035],[.12,0,-.13]);
  if(near)mesh(parent,strip([[-.11,.446,.134],[-.063,.51,.119],[.025,.552,-.016]],.007),'accent');
}
function shoes(knee,s,near){
  const n=near?8:4;
  mesh(knee,loft(near?[[-.397,.077,.129,0,.035],[-.366,.081,.145,0,.035],[-.315,.077,.132,0,.031],[-.268,.072,.086,0,.007],[-.197,.073,.070,0,-.007],[-.17,.071,.069,0,-.008]]:[[-.396,.075,.128,0,.03],[-.318,.075,.13,0,.027],[-.19,.074,.069,0,-.006]],n),'shoes',[s*.012,0,0],[0,s*.075,0]);
  if(near){mesh(knee,loft([[-.404,.089,.152,0,.035],[-.377,.089,.152,0,.035]],8),'shoes',[s*.012,0,0],[0,s*.075,0]);
    mesh(knee,loft([[-.213,.081,.079,0,-.007],[-.167,.081,.079,0,-.008]],8),'shoes',[s*.012,0,0],[0,s*.075,0]);
    mesh(knee,strip([[-.036,-.284,.088],[0,-.276,.096],[.037,-.284,.088]],.009),'accent',[s*.012,0,0]);}
}
function hands(elbow,s,near){
  const x=s*.032;
  mesh(elbow,loft(near?[[-.332,.020,.020,x,.031],[-.312,.036,.021,x,.028],[-.267,.041,.025,x,.017],[-.198,.034,.034,x,.016]]:[[-.328,.025,.022,x,.026],[-.266,.039,.024,x,.02],[-.198,.034,.034,x,.016]],near?8:3),'skin');
  if(near){mesh(elbow,ball(6,3),'skin',[x-s*.045,-.254,.038],[.1,0,s*.32],[.019,.044,.020]);
    for(let i=0;i<3;i++)mesh(elbow,strip([[x-.022+i*.016,-.292,.050],[x-.019+i*.016,-.311,.046]],.0027),0xad7455);}
}
function collar(spine,near){
  mesh(spine,loft([[.435,.071,.064],[.476,.061,.056]],near?10:5),'shirt');
  for(const s of [-1,1])mesh(spine,panel([[s*.058,.463,.07],[s*.118,.40,.137],[s*.032,.385,.153]],[0,1,2]),'shirt');
}
function bandana(spine,near){
  mesh(spine,loft([[.424,.106,.098],[.472,.083,.078]],near?10:5),'accent');
  wedge(spine,[[-.102,.432,.128],[.088,.438,.136],[.128,.383,.174],[.008,.315,.180],[-.121,.383,.172]],.019,'accent');
}
function straps(spine,near){
  for(const s of [-1,1]){
    mesh(spine,strip([[s*.103,.057,.153],[s*.112,.24,.160],[s*.115,.385,.165],[s*.097,.445,.114]],.038),'lower');
    if(near)mesh(spine,strip([[s*.097,.451,.045],[s*.097,.435,-.112],[s*.11,.24,-.164],[s*.112,.03,-.151]],.035),'lower');
    mesh(spine,disk(near?.013:.014,near?.013:.014,near?8:4),'hat',[s*.108,.219,.166]);
  }
}
function bib(spine,near){
  const p=[],ix=[],rows=near?4:2,cols=near?6:3;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const t=j/rows,u=i/cols-.5,x=u*(.31-.08*t),y=.025+t*.246,z=.15+.012*Math.cos(u*Math.PI*2)-.014*t;
    p.push(x,y,z);if(i&&j){const a=(j-1)*(cols+1)+i-1,c=j*(cols+1)+i-1;ix.push(a,a+1,c,c,a+1,c+1);}
  }
  mesh(spine,geometry(p,ix),'lower');
  if(near){mesh(spine,panel([[-.067,.1,.168],[.065,.1,.168],[.067,.179,.158],[-.064,.179,.158],[0,.072,.175]],[0,1,4,0,3,2,0,2,1]),'lower');
    mesh(spine,strip([[-.062,.179,.164],[.062,.179,.164]],.007),'accent');}
  straps(spine,near);
}
function vest(parent,near){
  const rings=near?[[.032,.188,.153,.18],[.18,.209,.170,.20],[.33,.246,.171,.26],[.438,.178,.129,.40]]:[[.032,.188,.154,.18],[.30,.246,.171,.26],[.438,.178,.130,.40]],n=near?12:6,p=[],ix=[],len=rings.length;
  for(const inset of [0,.009])for(const [y,rx,rz,cut] of rings)for(let i=0;i<=n;i++){const a=Math.PI/2+cut+(TAU-2*cut)*i/n;p.push(Math.cos(a)*(rx-inset),y,Math.sin(a)*(rz-inset));}
  const layer=len*(n+1);
  for(let j=0;j<len-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=(j+1)*(n+1)+i,c=a+1,d=b+1;ix.push(a,b,c,c,b,d,layer+a,layer+c,layer+b,layer+c,layer+d,layer+b);}
  for(let j=0;j<len-1;j++)for(const i of [0,n]){const a=j*(n+1)+i,b=(j+1)*(n+1)+i;if(i===0)ix.push(a,layer+a,b,b,layer+a,layer+b);else ix.push(a,b,layer+a,b,layer+b,layer+a);}
  for(const j of [0,len-1])for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1;if(j===0)ix.push(a,b,layer+a,b,layer+b,layer+a);else ix.push(a,layer+a,b,b,layer+a,layer+b);}
  mesh(parent,geometry(p,ix),'accent');
  if(near){for(const side of [-1,1])mesh(parent,panel([[side*.09,.10,.167],[side*.165,.11,.157],[side*.17,.19,.16],[side*.09,.184,.182]],[0,1,2,0,2,3]),'accent');}
}
function apron(root,near){
  const p=[],ix=[],cols=near?8:4,rows=near?5:2;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const t=j/rows,u=i/cols-.5,x=u*(.412-.145*t),y=.275+.615*t,z=.205-.059*t+.024*(1-4*u*u)+.007*Math.cos(u*7*Math.PI)*(1-t);
    p.push(x,y,z);if(j&&i){const a=(j-1)*(cols+1)+i-1,c=j*(cols+1)+i-1;ix.push(a,a+1,c,c,a+1,c+1);}
  }
  mesh(root,geometry(p,ix),'accent');
  mesh(root,loft([[.876,.180,.142],[.921,.175,.140]],near?12:6),'accent');
  if(near){mesh(root,panel([[.09,.91,.157],[.158,.947,.160],[.174,.886,.164],[.091,.91,.17],[.040,.946,.165],[.034,.885,.164]],[0,1,2,3,5,4]),'accent');
    mesh(root,strip([[.095,.91,.17],[.118,.761,.203],[.122,.582,.224]],.028),'accent');
    mesh(root,panel([[-.079,.476,.237],[.086,.477,.238],[.093,.586,.222],[-.084,.587,.222],[.006,.452,.239]],[0,1,4,0,3,2,0,2,1]),'accent');}
}
function basket(elbow,near){
  mesh(elbow,loft([[-.435,.102,.074,0,.067],[-.35,.135,.093,0,.067],[-.321,.13,.091,0,.067]],near?8:4),'item');
  const arc=[],n=near?6:3;for(let i=0;i<=n;i++){const a=i*Math.PI/n;arc.push([0,-.325+Math.sin(a)*.092,.067+Math.cos(a)*.082]);}mesh(elbow,tube(arc,.009,near?4:3),'item');
  if(near)for(const y of [-.41,-.378,-.347])mesh(elbow,loft([[y,.118,.084,0,.067],[y+.008,.120,.086,0,.067]],6,false),'item');
}
function far(shape,b){
  const root=new THREE.Group();root.userData={pilot:true,scale:b.k};const woman=shape.name==='Woman, long hair';
  mesh(root,loft(woman?[[.23,.29,.18],[.88,.17,.13],[1.28,.23,.13]]:[[.86,.18,.14],[1.17,.25,.15],[1.31,.075,.067]],4),woman?'lower':'shirt');
  for(const s of [-1,1]){mesh(root,new THREE.BoxGeometry(.14,.76,.13),woman?'skin':'lower',[s*.091,.4,.015]);mesh(root,loft([[.70,.05,.045,s*.26,.01],[1.25,.08,.071,s*.22,0]],3),'shirt');}
  mesh(root,loft([[1.36,.06,.04],[1.54,.195,.17],[1.75,.055,.055]],4),'skin');
  mesh(root,loft([[1.59,.2,.174],[1.77,.06,.058]],3),'hair');
  if(shape.name==='Farmer'){mesh(root,new THREE.CylinderGeometry(.13,.19,.16,4),'hat',[0,1.8,0]);mesh(root,new THREE.CylinderGeometry(.34,.34,.02,4),'hat',[0,1.72,0]);}
  else if(shape.name==='Boy')mesh(root,new THREE.CylinderGeometry(.07,.19,.13,4),'hat',[.018,1.77,-.02]);
  return root;
}
export function buildVillagerPilot(detail,shape,work=false){
  if(!isVillagerPilot(shape))throw new Error('Unsupported villager pilot '+(shape&&shape.name));
  const b=BUILD[shape.build]||BUILD.adult,near=detail===true,woman=shape.name==='Woman, long hair',kid=shape.name==='Boy';
  if(detail==='far')return far(shape,b);
  const root=new THREE.Group();root.userData={pilot:true,scale:b.k};const spine=pivot(root,[0,.85,0],'spine');
  // A continuous generous shoulder slope reaches the short neck; no flat shoulder cap or separate ball joint.
  const body=near?[[.014,.156,.119],[.09,.163,.124],[.22,.184,.132],[.33,.220,.134],[.394,.226,.125],[.447,.149,.104],[.472,.069,.063]]:[[.014,.155,.119],[.20,.182,.132],[.385,.223,.129],[.47,.07,.063]];
  mesh(spine,loft(body,near?10:5,true,0,.85),woman?'lower':'shirt');
  mesh(spine,loft([[.46,.05,.046],[.521,.052,.046]],near?8:4),'skin');
  mesh(root,loft([[.777,.169,.136],[.842,.181,.145],[.896,.165,.132]],near?10:5,true,0,.85),'lower');
  for(const s of [-1,1]){
    const suffix=s>0?'A':'B',leg=pivot(root,[s*.085,.8,0],'leg'+suffix),knee=pivot(leg,[0,-.4,0],'knee'+suffix);
    const lower=near?[[-.616,.057,.055,s*.010,0],[-.52,.067,.066,s*.008,.006],[-.412,.074,.073,s*.005,.015],[-.30,.085,.085,s*.003,.008],[-.12,.099,.093],[.045,.093,.088]]:[[-.62,.058,.054,s*.009,0],[-.39,.075,.071,s*.004,.011],[-.10,.099,.09],[.045,.093,.087]];
    if(kid)for(const r of lower){const t=Math.max(0,Math.min(1,(r[0]+.38)/.09));r[1]*=1-t*.30;r[2]*=1-t*.30;}
    skin(mesh(leg,loft(lower,near?8:4,true,0,.9),woman||kid?'skin':'lower'),'knee'+suffix,[-.46,-.34]);
    if(kid)mesh(leg,loft([[-.286,.102,.090],[near?-.23:-.14,.107,.094],[.04,.102,.094]],near?10:4,true,3,.88),'lower');
    if(near&&!woman&&!kid)skin(mesh(leg,loft([[-.631,.077,.073,s*.01,0],[-.573,.078,.074,s*.01,0]],8),'lower'),'knee'+suffix,[-.46,-.34]);
    if(near&&kid)mesh(leg,loft([[-.309,.122,.113],[-.247,.122,.113]],10),'lower');
    shoes(knee,s,near);
  }
  if(woman){
    mesh(root,loft(near?[[.19,.312,.204,0,.006,.065],[.25,.305,.205,0,.006,.07],[.40,.277,.188,0,.004,.055],[.58,.233,.171,0,.003,.04],[.77,.198,.153,0,0,.02],[.921,.177,.139]]:[[.20,.31,.20],[.44,.27,.19],[.72,.20,.155],[.92,.178,.14]],near?20:8,true,7,.94),'lower');
    collar(spine,near);apron(root,near);
  }else if(kid){
    collar(spine,near);
    vest(spine,near);
  }else{collar(spine,near);bib(spine,near);bandana(spine,near);}
  for(const s of [-1,1]){
    const suffix=s>0?'A':'B',arm=pivot(spine,[s*.21,.37,0],'arm'+suffix),elbow=pivot(arm,[0,-.27,0],'elbow'+suffix);
    const armR=near?[[-.487,.031,.033,s*.032,.016],[-.435,.050,.047,s*.031,.02],[-.36,.060,.055,s*.023,.014],[-.274,.061,.055,s*.012,.01],[-.16,.075,.068,s*.004,.004],[-.04,.085,.075],[.053,.046,.05]]:[[-.487,.033,.035,s*.032,.016],[-.32,.06,.055,s*.019,.012],[-.10,.081,.07],[.05,.047,.048]];
    skin(mesh(arm,loft(armR,near?8:4),woman?'shirt':'skin'),'elbow'+suffix,[-.32,-.22]);
    if(!woman)mesh(arm,loft(near?[[-.226,.085,.077,s*.007,.005],[-.18,.091,.082,s*.006,.004],[-.04,.094,.081],[.042,.077,.069],[.08,.03,.035]]:[[-.22,.087,.077,s*.007,.005],[-.02,.092,.08],[.075,.035,.035]],near?10:4),'shirt');
    if(near)skin(mesh(arm,loft(woman?[[-.482,.055,.054,s*.032,.016],[-.408,.070,.066,s*.030,.019]]:[[-.252,.105,.094,s*.007,.005],[-.18,.105,.094,s*.007,.005]],10),'shirt'),'elbow'+suffix,[-.32,-.22]);
    hands(elbow,s,near);if(!woman&&!kid&&s>0)basket(elbow,near);
  }
  const hp=pivot(spine,[0,.51,0],'head'),head=new THREE.Group();head.scale.set(kid?1.16:.65,kid?1:.80,kid?1.05:.72);if(kid)head.position.y=-.065;hp.add(head);
  mesh(head,headGeometry(near,kid),'skin');
  for(const s of [-1,1])mesh(head,ball(near?8:4,near?4:2),'skin',[s*.224,.229,-.004],[0,0,s*.17],[.043,.057,.033]);
  face(head,near);hair(head,near,woman,kid);if(!woman&&!kid)head.traverse(o=>{if(o.isMesh&&o.userData.col==='hair'){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y>.385){p.setY(i,.385+(y-.385)*.54);p.setX(i,p.getX(i)*.92);p.setZ(i,p.getZ(i)*.92);}}o.geometry.computeVertexNormals();}});if(!woman){if(kid)cap(head,near);else straw(head,near);}
  return root;
}


