// Island sandbox ground colours for the main game: darker olive grass with dry and wooded patches, limestone rock with block
// and joint texture. Same shader patch the sandbox uses, without its building-contact shading. Off with ?look=classic.
import { ISLAND_LOOK } from './island-look.js';
import { COAST_PAINT_GLSL,COAST_PAINT_UNIFORMS } from './coast-paint.js';
const terrainPaint = `
 float ipSand=clamp(vgMx.z,0.,1.);
 float ipSlopeAt=-.32*uValleyDepth;   // matches ground-material.js vgSlopeAt (owner 2026-11-15)
 float ipSlopeRock=1.-smoothstep(.48+ipSlopeAt,.88+ipSlopeAt,normalize(vWnor).y);
 float ipShoreRock=(1.-smoothstep(2.2,5.5,vWpos.y))*smoothstep(.14,.34,1.-normalize(vWnor).y);
 float ipRock=vgValleyEdge(clamp(max(vMix.y,max(ipSlopeRock,ipShoreRock)*(1.-ipSand)),0.,1.),vWpos);
 float ipBroad=vgRockNoise(vWpos.xz/190.+vec2(5.4,-8.1));
 float ipFine=vgRockNoise(vWpos.xz/36.+vec2(vWpos.y*.013));
 float ipDry=smoothstep(.32,.72,vgRockNoise(vWpos.xz/330.+vec2(8.2,3.1)));
 float ipWood=1.-smoothstep(.12,.24,dot(vColor.rgb,vec3(.2126,.7152,.0722)));
 vec3 ipGrass=mix(vec3(.11,.23,.115),vec3(.32,.34,.13),ipDry);
 ipGrass=mix(ipGrass,vec3(.065,.15,.105),ipWood*.62);
 ipGrass*=mix(.72,1.25,ipBroad)*mix(.96,1.04,ipFine);
 float ipCrop=vgCropPx>=0.?vgCropPx:step(vField.z,-.0001);
 ipGrass=mix(ipGrass,mix(vec3(.28,.25,.12),vec3(.38,.32,.14),ipBroad),ipCrop*.76);
 diffuseColor.rgb=mix(diffuseColor.rgb,ipGrass,(1.-ipRock)*(1.-ipSand)*.72*ISLAND_GRASS);
 float ipJoint=1.-smoothstep(.015,.052,abs(vgRockNoise(vec2(vWpos.x*.022,vWpos.y*.032+vWpos.z*.014))-.49));
 vec3 ipStone=mix(vec3(.42,.40,.34),vec3(.72,.63,.49),ipBroad);
 if(ipRock>.08 && vCoastWeight<.3){vec3 ipAxis=pow(abs(vWnor),vec3(5.));ipAxis/=max(.001,ipAxis.x+ipAxis.y+ipAxis.z);
 // The island is limestone throughout. Sample its actual packed colour/height
 // layer at a readable cliff scale, then break repetition with a turned second copy.
 vec3 ipQ=vWpos;ipQ.xz+=(vec2(vgRockNoise(vWpos.xz/21.),vgRockNoise(vWpos.xz/29.+13.))-.5)*3.;
 vec4 ipA=texture(uDetail,vec3(ipQ.zy/8.5,uLcL))*ipAxis.x+texture(uDetail,vec3(ipQ.xz/8.5+.31,uLcL))*ipAxis.y+texture(uDetail,vec3(ipQ.xy/8.5,uLcL))*ipAxis.z;
 mat2 ipTurn=mat2(.82,.57,-.57,.82);
 vec4 ipB=texture(uDetail,vec3(ipTurn*ipQ.zy/21.7+.17,uLcL))*ipAxis.x+texture(uDetail,vec3(ipTurn*ipQ.xz/21.7+.53,uLcL))*ipAxis.y+texture(uDetail,vec3(ipTurn*ipQ.xy/21.7+.71,uLcL))*ipAxis.z;
 vec4 ipSample=mix(ipA,ipB,.24);
 vec3 ipTexture=pow(ipSample.rgb,vec3(2.2));
 ipTexture=clamp((ipTexture-vec3(.5))*1.32+vec3(.5),vec3(.08),vec3(1.3));
 // The picture is a side-on cliff face: seen from above on flat rock patches it turns into dark hatching that flickers with the
 // view angle. So flat patches take only a calm version of it; walls keep the full strength.
 float ipFlat=smoothstep(.12,.45,ipAxis.y);
 float ipDist=1.-smoothstep(120.,420.,length(vViewPosition));
 float ipTex=mix(.84,.1,ipFlat);
 ipStone=mix(ipStone,ipTexture*vec3(1.05,.99,.91),ipTex);
 float ipBlock=smoothstep(.34,.62,ipSample.a);
 ipStone*=mix(1.,mix(.54,1.16,ipBlock),mix(1.,.12,ipFlat)*mix(.6,1.,ipDist));}
 float ipFracture=1.-smoothstep(.015,.045,abs(vgRockNoise(vec2(vWpos.x*.17+vWpos.z*.12,vWpos.y*.19))-.52));
 ipStone*=1.-ipFracture*.12*(1.-smoothstep(600.,1300.,length(vViewPosition)));
 ipStone*=mix(.93,1.07,ipFine)*(1.-ipJoint*.12);
 // Exposed faces and rounded boulders share one neutral grey paint with fine grain.
 vec3 ipStoneGray=vgCoastPaint(vWpos);
 float ipMossNoise=vgRockNoise(vWpos.xz/31.+vec2(vWpos.y*.018,-vWpos.y*.011));
 float ipMoss=(1.-smoothstep(.35,.75,ipSlopeRock))*(1.-smoothstep(90.,170.,vWpos.y))*smoothstep(.48,.78,ipMossNoise);
 // inland stone warm grey-beige; neutral grey read as cold blue next to the grass (owner 2026-11-15). Coast keeps its grey.
 ipStone=mix(ipStone,mix(vec3(.50,.45,.37),ipStoneGray,clamp(vCoastWeight,0.,1.)),mix(.88,1.,clamp(vCoastWeight,0.,1.)));
 ipStone=mix(ipStone,vec3(.22,.27,.19),ipMoss*.16);
 diffuseColor.rgb=mix(diffuseColor.rgb,ipStone,ipRock*.94);
 // Compose coastal materials once: stacking separate rock/sand repaints
 // saturated their weights and exposed flat polygon patches at the joins.
 float ipCoastBlend=clamp((vBeach+vCoastWeight)*1.5,0.,1.)*(1.-ipCrop);
 vec3 ipSandTone=uCoastSand*(.99+.02*ipFine);
 ipSandTone*=mix(.93,1.,smoothstep(.05,.65,vWpos.y));
 vec3 ipCoastDry=mix(ipGrass,ipSandTone,clamp(ipSand,0.,1.));
 vec3 ipCoastStone=mix(ipStoneGray,ipGrass,ipMoss*.22);
 vec3 ipCoastColour=mix(ipCoastDry,ipCoastStone,ipRock);
 diffuseColor.rgb=mix(diffuseColor.rgb,ipCoastColour,ipCoastBlend);
 diffuseColor.rgb*=vgCloudShade(vWpos.xz);
 vgRockPx=max(vgRockPx,ipRock);
`;
// how far the grass is repainted toward the sandbox olive: 0 = not at all, 1 = fully (add ?grass=0.5 to the address)
const grassParam = /[?&]grass=([\d.]+)/.exec(location.search);
const GRASS = grassParam ? Math.min(1, Math.max(0, +grassParam[1])) : .5;
export function installIslandPaint(I) {
  if (!ISLAND_LOOK) return;
  const ground = I.terrain.material, compile = ground.onBeforeCompile, key = ground.customProgramCacheKey;
  ground.onBeforeCompile = function (sh, r) {
    compile.call(this, sh, r);
    Object.assign(sh.uniforms,COAST_PAINT_UNIFORMS);
    const at = sh.fragmentShader.includes('/*vgValleyDepth*/') ? '/*vgValleyDepth*/' : '#include <lights_toon_fragment>';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>','#include <common>\n'+COAST_PAINT_GLSL)
      .replace(/diffuseColor\.rgb\s*\*=\s*vgCloudShade\(vWpos\.xz\);/g, '')
      .replace('rockCol = pow(rk.rgb, vec3(2.2))*vgRockTone(wq);', 'rockCol = mix(vec3(.66,.59,.43),pow(rk.rgb, vec3(2.2))*vgRockTone(wq),.72);')
      .replace('#include <opaque_fragment>','outgoingLight=vgCoastLight(outgoingLight,diffuseColor.rgb,vCoastWeight*ipRock);\n#include <opaque_fragment>')
      // before the valley island's rock dabs and hill shade (valley-ground.js), so those go over this paint
      .replace(at, terrainPaint.replace(/ISLAND_GRASS/g, GRASS.toFixed(3)) + '\n' + at);
  };
  ground.customProgramCacheKey = function () { return key.call(this) + '-island-paint-coast-v7-continuous' + GRASS; };
  ground.needsUpdate = true;
}
