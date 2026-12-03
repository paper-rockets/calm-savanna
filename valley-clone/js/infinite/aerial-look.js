// Aerial look for the big world, made to be reused by the flight game (one file, only needs three.js).
//  1. HEIGHT HAZE: every built-in material's fog is replaced by real air: thick near the sea, thin up high,
//     summed along the line of sight. From a plane the ground straight below is a little hazy and the far land
//     fades into the sky, and the haze glows warm towards the sun. The old linear fog stays only as the
//     "end of the land" curtain (by flat distance, so it never shows from above).
//  2. SKY DOME: the sky is a colour by DIRECTION (not a flat screen picture), so its horizon colour is exactly
//     the haze colour at every height and tilt: no band between the far land and the sky. Sun disc and glow.
//  3. GROUND DETAIL: one small smooth noise picture gives far grass gentle patches and far woods a lumpy
//     tree-crown look, so land seen from high up is never a smooth smear. Mipmaps fade it out by themselves.
// Must be imported before the first frame is drawn (it edits three's shared shader pieces).
import * as THREE from 'three';

// ---------------------------------------------------------------- 1. height haze
// shared by reference (a typed array is not copied when three copies material uniforms)
export const FOG_A = new Float32Array([0, 1 / 900, 0, 1]);    // density per metre at baseHeight, falloff per metre, baseHeight, max haze
export const FOG_B = new Float32Array([0, 1, 0, 0]);          // sun direction xyz, sun glow strength
export const FOG_C = new Float32Array([1, 1, 1, 0]);          // sun-side haze colour (linear rgb)
// Match fully fogged far land to the procedural sky by viewing angle.
const FOG_SKY_MID = new Float32Array([1, 1, 1, 0.025]);
const FOG_SKY_TOP = new Float32Array([1, 1, 1, 0.7]);
const FOG_SKY_HORIZON = new Float32Array([1, 1, 1, 0]); // w = sky visible; off unless an editor binds it
const FOG_SKY_LOOK = new Float32Array([0.003, 0, 0, 1]); // flat veil, glow, dusk, gradient on
for (const name in THREE.ShaderLib) {
  const u = THREE.ShaderLib[name].uniforms;
  if (u && u.fogColor) {
    u.vgFogA = { value: FOG_A }; u.vgFogB = { value: FOG_B }; u.vgFogC = { value: FOG_C };
    u.vgFogSkyMid = { value: FOG_SKY_MID }; u.vgFogSkyTop = { value: FOG_SKY_TOP };
    u.vgFogSkyHorizon = { value: FOG_SKY_HORIZON }; u.vgFogSkyLook = { value: FOG_SKY_LOOK };
  }
}
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth;
varying vec3 vFogRay;
#endif`;
SC.fog_vertex = `#ifdef USE_FOG
vFogDepth = - mvPosition.z;
vFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif`;
SC.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
varying float vFogDepth;
varying vec3 vFogRay;
uniform vec4 vgFogA;
uniform vec4 vgFogB;
uniform vec4 vgFogC;
uniform vec4 vgFogSkyMid;
uniform vec4 vgFogSkyTop;
uniform vec4 vgFogSkyHorizon;
uniform vec4 vgFogSkyLook;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
#endif`;
// custom shaders without the vgFog uniforms read 0 density and keep plain three fog
SC.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
#else
float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
#endif
vec3 fogTint = fogColor;
if ( vgFogA.x > 0.0 ) {
  float rayLen = length( vFogRay );
  vec3 rayDir = vFogRay / max( rayLen, 1e-3 );
  float fx = vgFogA.y * vFogRay.y;
  float shape = abs( fx ) > 1e-3 ? ( 1.0 - exp( - fx ) ) / fx : 1.0 - 0.5 * fx;
  float depth = vgFogA.x * rayLen * exp( - vgFogA.y * ( cameraPosition.y - vgFogA.z ) ) * shape;
  float sunK = pow( max( dot( rayDir, vgFogB.xyz ), 0.0 ), 6.0 ) * vgFogB.w;
  fogTint = mix( fogColor, vgFogC.rgb, sunK );
  #ifndef FOG_EXP2
  fogFactor = smoothstep( fogNear, fogFar, length( vFogRay.xz ) );
  #endif
  fogFactor = max( fogFactor, min( 1.0 - exp( - depth ), vgFogA.w ) );
  fogTint = linearToOutputTexel( vec4( fogTint, 1.0 ) ).rgb;
}
// Only the far, mostly opaque fog changes: nearby land retains its current lighting.
if (vgFogSkyHorizon.w > 0.5) {
  float skyY = vFogRay.y / max(length(vFogRay), 0.001);
  float skyAlt = clamp((skyY - vgFogSkyLook.x) / (1.0 - vgFogSkyLook.x), 0.0, 1.0);
  float skyMidHeight = max(vgFogSkyMid.w, 0.01);
  vec3 skyLower = mix(vgFogSkyHorizon.rgb, vgFogSkyMid.rgb, pow(smoothstep(0.0, skyMidHeight, skyAlt), vgFogSkyTop.w));
  vec3 skyGradient = mix(skyLower, vgFogSkyTop.rgb, pow(smoothstep(skyMidHeight, 1.0, skyAlt), vgFogSkyTop.w));
  vec3 skyTwoStop = mix(vgFogSkyHorizon.rgb, vgFogSkyTop.rgb, pow(clamp(skyAlt * 1.5, 0.0, 1.0), 0.6));
  vec3 skyFog = mix(skyTwoStop, skyGradient, vgFogSkyLook.w);
  float skyGlow = exp(-max(skyY, 0.0) / skyMidHeight) * smoothstep(-0.003, 0.003, skyY);
  float skySunSide = dot(normalize(vFogRay.xz + 1e-5), normalize(vgFogB.xz + 1e-5)) * 0.5 + 0.5;
  skyGlow *= mix(0.15, 1.0, skySunSide * skySunSide); // same sun-side glow as the sky dome (sky.js)
  skyFog += skyGlow * vgFogSkyHorizon.rgb * vgFogSkyLook.y * mix(1.0, 1.8, vgFogSkyLook.z);
  fogTint = mix(fogTint, skyFog, smoothstep(0.6, 1.0, fogFactor));
}
gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
#endif`;

// ---------------------------------------------------------------- 2. sky dome
const SKY_U = {
  uTop: { value: new THREE.Color('#72a3c8') }, uMid: { value: new THREE.Color('#d2e1e5') }, uHorizon: { value: new THREE.Color('#c6d9df') },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff8eb') }, uSunK: { value: 1 }, uDip: { value: 0 },
  uSuper: { value: 0 }, uGlow: { value: new THREE.Vector3() },
};
function makeSkyDome() {
  const m = new THREE.ShaderMaterial({
    uniforms: SKY_U, depthWrite: false, depthTest: false, side: THREE.BackSide, fog: false, toneMapped: false,
    vertexShader: `varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop, uMid, uHorizon, uSunDir, uSunCol, uGlow; uniform float uSunK, uDip, uSuper; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float e = d.y + uDip;                                 // the real horizon sinks a little as you climb
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.10, e));
        c = mix(c, uTop, smoothstep(0.06, 0.62, e));
        float s = max(dot(d, uSunDir), 0.0);
        if(uSuper>0.5){
          c=mix(uHorizon,uTop,pow(clamp(e,0.0,1.0),0.5));
          c+=uGlow*pow(s,6.0)*exp(-abs(e)*6.0);
          c+=uSunCol*uSunK*(smoothstep(0.9996,0.9998,s)*5.0+pow(s,180.0)*0.25);
        }else c += uSunCol * uSunK * (pow(s, 900.0) * 6.0 + pow(s, 60.0) * 0.18 + pow(s, 8.0) * 0.10 * (1.0 - smoothstep(0.0, 0.5, e)));
        gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'sky_dome';
  return dome;
}

// ---------------------------------------------------------------- 3. ground detail
// tileable smooth value noise: R = small blobs (tree crowns / grass clumps), G = broad patches
function noiseTexture(N = 256) {
  const lattice = (f, salt) => {
    const g = new Float32Array(f * f);
    let s = 0x9e3779b9 ^ salt;
    for (let i = 0; i < g.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; g[i] = (s >>> 0) / 4294967296; }
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const at = (a, b) => g[((b % f + f) % f) * f + ((a % f + f) % f)];
      return (at(xi, yi) * (1 - su) + at(xi + 1, yi) * su) * (1 - sv) + (at(xi, yi + 1) * (1 - su) + at(xi + 1, yi + 1) * su) * sv;
    };
  };
  const a = lattice(32, 1), b = lattice(64, 2), c = lattice(8, 3), d = lattice(16, 4);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    const r = a(x * 32 / N, y * 32 / N) * 0.7 + b(x * 64 / N, y * 64 / N) * 0.3;
    const gg = c(x * 8 / N, y * 8 / N) * 0.65 + d(x * 16 / N, y * 16 / N) * 0.35;
    data[k] = Math.round(255 * Math.min(1, Math.max(0, (r - 0.5) * 1.6 + 0.5)));
    data[k + 1] = Math.round(255 * Math.min(1, Math.max(0, (gg - 0.5) * 1.6 + 0.5)));
    data[k + 2] = 128; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export const AERIAL_NOISE = { value: noiseTexture() };
// base = colour before any grass painting (to tell woods from meadow), c = colour so far, grassW = how much grass
export const AERIAL_DETAIL_GLSL = `
uniform sampler2D uAerialNoise;
vec3 vgAerialDetail(vec3 base, vec3 c, vec2 wp, float dist, float grassW){
  if (grassW < 0.01) return c;
  float lum = dot(base, vec3(.2126, .7152, .0722));
  float wood = (1.0 - smoothstep(0.17, 0.22, lum)) * step(base.b * 1.2, base.g);   // forest floor colours sit near 0.13-0.15
  float k = smoothstep(70.0, 260.0, dist) * grassW;          // near the ground the painted grass and real trees take over
  if (k < 0.001) return c;
  mat2 R = mat2(.8, .6, -.6, .8), R2 = mat2(.28, .96, -.96, .28);
  float crown = texture2D(uAerialNoise, wp / 170.0).r - 0.5;
  float clump = texture2D(uAerialNoise, R * wp / 760.0 + .31).r - 0.5;
  float broad = texture2D(uAerialNoise, R2 * wp / 3600.0 + .67).g - 0.5;
  float meadowT = 1.0 + crown * 0.10 + clump * 0.18 + broad * 0.16;
  float woodT = 1.0 + crown * 0.95 + clump * 0.30 + broad * 0.12;
  float t = mix(meadowT, woodT, wood);
  vec3 tint = mix(vec3(1.0), vec3(0.86, 1.0, 1.06), wood * clamp(-crown * 2.0, 0.0, 1.0));   // crown shadows go cool
  tint = mix(tint, vec3(1.05, 1.0, 0.9), (1.0 - wood) * clamp(broad * 2.0, 0.0, 1.0));       // sunny dry meadow patches go warm
  tint *= mix(1.0, 0.82, wood);                                  // a closed canopy reads darker than its floor
  return mix(c, c * t * tint, k);
}`;

// ---------------------------------------------------------------- ground atlas
// A camera-following picture of what the far ground is (fields, rivers, roads), drawn over the coarse ground by
// every ground material, so field edges stay sharp and rivers and roads stay unbroken however far away.
// Stored PREMULTIPLIED in linear light (rgb * cover, cover), so soft edges blend correctly at every mip level.
// uGroundRect = (minX, minZ, 1/size, 1/size); z = 0 means "no atlas yet".
export const GROUND_ATLAS = { uGround: { value: null }, uGroundRect: { value: new THREE.Vector4() } };
export const GROUND_ATLAS_GLSL = `
uniform sampler2D uGround; uniform vec4 uGroundRect;
vec4 vgGroundAtlasSample(vec2 wp){
  if (uGroundRect.z <= 0.0) return vec4(0.0);
  vec2 uv = (wp - uGroundRect.xy) * uGroundRect.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec4(0.0);
  vec2 rim = min(uv, 1.0 - uv);
  return texture2D(uGround, uv) * smoothstep(0.0, 0.05, min(rim.x, rim.y));
}
vec3 vgGroundAtlas(vec3 c, vec2 wp, float k){
  if (k <= 0.001) return c;
  vec4 g = vgGroundAtlasSample(wp);
  if (g.a < 0.004) return c;
  return mix(c, g.rgb / g.a, g.a * k);
}`;

// ---------------------------------------------------------------- the one call per frame
const _c = new THREE.Color();
export class AerialLook {
  // scene: gets the sky dome. Keep scene.fog as a THREE.Fog (its near/far = the end-of-land curtain).
  constructor(scene) {
    this.scene = scene;
    this.dome = makeSkyDome();
    scene.add(this.dome);
    scene.background = null;
    this.scaleHeight = 750;           // the air thins by e every this many metres up
    this.sunGlow = 0.55;
  }
  // t = the time-of-day colours (top, bot, fog, sun as css strings); sunDir = unit vector to the sun
  setDay(t, sunDir, weather = 'clear') {
    SKY_U.uTop.value.set(t.top); SKY_U.uMid.value.set(t.bot); SKY_U.uHorizon.value.set(t.fog);
    SKY_U.uSunCol.value.set(t.sun); SKY_U.uSunDir.value.copy(sunDir);
    const dull = weather === 'rain' || weather === 'overcast' ? 0.15 : weather === 'mist' ? 0.5 : 1;
    const up = THREE.MathUtils.smoothstep(sunDir.y, -0.05, 0.08);
    SKY_U.uSunK.value = dull * up;
    this.superLook=t.superLook||null;
    SKY_U.uSuper.value=this.superLook?1:0;
    SKY_U.uGlow.value.set(...(this.superLook?.glow||[0,0,0]));
    if(this.superLook)SKY_U.uSunK.value=this.superLook.sunOn+this.superLook.moonOn*0.15;
    this.sunGlow = 0.55 * dull * up;
    _c.set(t.fog).lerp(new THREE.Color(t.sun), 0.55);
    FOG_C[0] = _c.r; FOG_C[1] = _c.g; FOG_C[2] = _c.b;
    FOG_B[0] = sunDir.x; FOG_B[1] = sunDir.y; FOG_B[2] = sunDir.z;
  }
  // amount 0..1 (the haze slider), weather thickens it, edge = metres to the end of the land (curtain)
  update(camera, amount = 0.55, weather = 'clear', edge = 16000) {
    const thick = weather === 'mist' ? 2.4 : weather === 'rain' ? 1.9 : weather === 'overcast' ? 1.35 : 1;
    const a = Math.min(1, Math.max(0, amount));
    FOG_A[0] = (0.00002 + a * 0.00012) * thick;   // half the old haze: it veiled even the ground under the camera
    if(this.superLook)FOG_A[0]=(0.00002+a*0.17/this.superLook.haze);
    FOG_A[1] = 1 / this.scaleHeight; FOG_A[2] = 0; FOG_A[3] = 1;
    FOG_B[3] = this.sunGlow;
    const fog = this.scene.fog;
    if (fog) { fog.near = edge * 0.68; fog.far = edge * 0.98; }
    this.dome.position.copy(camera.position);
    this.dome.scale.setScalar(camera.far * 0.5);
    // the horizon sinks by about sqrt(2h/R) (R = Earth radius, made 4x smaller so a flight shows it)
    SKY_U.uDip.value = Math.sqrt(2 * Math.max(0, camera.position.y) / 1.6e6);
    this.dome.updateMatrixWorld();
  }
  // Shared typed-array uniforms follow the sky's actual blended colours, including saved palettes.
  setSkyGradient(u, visible) {
    const mid=u.uMid.value,top=u.uZenith.value,horizon=u.uHorizon.value;
    FOG_SKY_MID[0]=mid.r;FOG_SKY_MID[1]=mid.g;FOG_SKY_MID[2]=mid.b;FOG_SKY_MID[3]=u.uGradientMidOffset.value;
    FOG_SKY_TOP[0]=top.r;FOG_SKY_TOP[1]=top.g;FOG_SKY_TOP[2]=top.b;FOG_SKY_TOP[3]=u.uGradientPower.value;
    FOG_SKY_HORIZON[0]=horizon.r;FOG_SKY_HORIZON[1]=horizon.g;FOG_SKY_HORIZON[2]=horizon.b;FOG_SKY_HORIZON[3]=visible?1:0;
    FOG_SKY_LOOK[1]=u.uHorizonGlow.value;FOG_SKY_LOOK[2]=u.uDuskFactor.value;FOG_SKY_LOOK[3]=u.uGradientSkyEnabled.value;
  }
  off() { FOG_A[0] = 0; }
}
