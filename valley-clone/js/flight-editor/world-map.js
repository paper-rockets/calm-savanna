// Map samples the village world's current seed and height field in a worker.
import * as THREE from 'three';
export function createWorldMap(ctx,beforeJump){
  const widget=document.getElementById('world-map'),canvas=document.getElementById('map-canvas'),g=canvas.getContext('2d');
  const staticMap=document.createElement('canvas');staticMap.width=staticMap.height=256;const bg=staticMap.getContext('2d');
  // A cheap first-frame placeholder; sampling never falls back to the UI thread.
  bg.fillStyle='rgb(25,94,134)';bg.fillRect(0,0,256,256);
  let open=false,centerX=0,centerZ=0,span=16000,requestedSpan=16000;
  let lastLand=null,worldVersion=0,nextId=0,desired=null,active=null,lastAcceptedKey='',worker=null,failed=false;
  const button=document.getElementById('map-toggle-btn');
  function state(x=Math.round(ctx.camera.position.x/2000)*2000,z=Math.round(ctx.camera.position.z/2000)*2000){
    const land=ctx.getLand();
    if(land!==lastLand){lastLand=land;worldVersion++;}
    const stamps=land.stamps.map(s=>({...s})),tune=land.use?.tune?{...land.use.tune}:null,style=land.use?.style||null;
    const key=JSON.stringify([worldVersion,land.seed,land.mode,x,z,requestedSpan,stamps,tune,style]);
    return {key,worldVersion,seed:land.seed,mode:land.mode,continentData:land.t0||null,stamps,tune,style,centerX:x,centerZ:z,span:requestedSpan};
  }
  function unavailable(error){
    failed=true;active=null;worker?.terminate();worker=null;
    canvas.setAttribute('aria-busy','false');canvas.title='Map preview unavailable. The last preview is retained.';
    console.warn('World map preview:',error);ctx.say('Map preview unavailable; the world and flight remain usable.');
  }
  function dispatch(){
    if(failed||active||!desired||desired.key===lastAcceptedKey)return;
    active={...desired,id:++nextId};canvas.setAttribute('aria-busy','true');
    try{worker.postMessage(active);}catch(error){unavailable(error);}
  }
  try{
    worker=new Worker(new URL('./world-map-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data:m})=>{
      if(!active||m.id!==active.id)return;
      active=null;
      const target=desired,c=ctx.camera.position;
      // Recheck edits even if they happened since the most recent UI update.
      desired=!target||Math.abs(c.x-target.centerX)>requestedSpan*.3||Math.abs(c.z-target.centerZ)>requestedSpan*.3
        ?state():state(target.centerX,target.centerZ);
      // World, centre and zoom can change while the worker is preparing pixels.
      // Keep only the latest requested image and coalesce all intermediate jobs.
      if(m.key!==desired?.key){dispatch();return;}
      if(m.error){unavailable(m.error);return;}
      const image=bg.createImageData(256,256);image.data.set(m.pixels);bg.putImageData(image,0,0);
      centerX=m.centerX;centerZ=m.centerZ;span=m.span;lastAcceptedKey=m.key;
      canvas.setAttribute('aria-busy','false');canvas.title='Click to open the map, then choose a destination.';
      dispatch();
    };
    worker.onerror=event=>unavailable(event.message||'Worker failed');
    worker.onmessageerror=()=>unavailable('Invalid worker message');
  }catch(error){unavailable(error);}
  function paint(){if(failed)return;desired=state();dispatch();}
  button.onclick=()=>{open=!open;widget.classList.toggle('map-open',open);button.setAttribute('aria-expanded',String(open));button.title=open?'Close map':'Open world map';paint();};
  document.getElementById('map-range').onchange=e=>{requestedSpan=+e.target.value;paint();};
  canvas.onclick=e=>{if(!open){button.click();return;}if(!lastAcceptedKey){ctx.say(failed?'Map preview is unavailable.':'Map preview is preparing; choose a destination when it appears.');return;}beforeJump();const rect=canvas.getBoundingClientRect(),x=centerX+((e.clientX-rect.left)/rect.width-.5)*span,z=centerZ+((e.clientY-rect.top)/rect.height-.5)*span,y=Math.max(0,ctx.getLand().height(x,z));(ctx.travel||ctx.glide)(new THREE.Vector3(x,y,z),new THREE.Vector3(x,y+220,z+300));ctx.say('Map jump: '+Math.round(x)+', '+Math.round(z));};
  const direction=new THREE.Vector3();
  let timer=0;function update(dt){timer+=dt;if(timer<.25)return;timer=0;const c=ctx.camera.position;
    // Only re-centre after useful travel, while still noticing edited land/tuning.
    const target=desired||{centerX,centerZ};
    if(lastLand!==ctx.getLand()||!desired||Math.abs(c.x-target.centerX)>requestedSpan*.3||Math.abs(c.z-target.centerZ)>requestedSpan*.3)paint();
    else if(!failed){const current=state(target.centerX,target.centerZ);
      if(current.key!==desired.key){desired=current;dispatch();}}
    g.clearRect(0,0,256,256);g.drawImage(staticMap,0,0);g.strokeStyle='#fff3cc';g.fillStyle='#fff3cc';g.font='600 12px system-ui';g.fillText('N',123,17);
    for(const s of ctx.villages.specs){const x=(s.x-centerX)/span*256+128,z=(s.z-centerZ)/span*256+128;if(x<0||x>256||z<0||z>256)continue;g.fillStyle='#eadbbc';g.fillRect(x-2,z-2,4,4);if(open){g.fillStyle='#fff3cc';g.font='9px system-ui';g.fillText(s.name||'Village',x+4,z);}}
    const x=(c.x-centerX)/span*256+128,z=(c.z-centerZ)/span*256+128,dir=ctx.camera.getWorldDirection(direction);g.save();g.translate(x,z);g.rotate(Math.atan2(dir.x,-dir.z));g.beginPath();g.moveTo(0,-7);g.lineTo(5,5);g.lineTo(0,2);g.lineTo(-5,5);g.closePath();g.fillStyle='#fffaf0';g.strokeStyle='#513821';g.lineWidth=1.5;g.fill();g.stroke();g.restore();
  }
  return {update,paint,get open(){return open;},get bounds(){return {centerX,centerZ,span};},get pending(){return !!active;},get unavailable(){return failed;}};
}
