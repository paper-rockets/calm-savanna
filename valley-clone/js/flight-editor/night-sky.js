import * as THREE from 'three';
import { PAINTED_SAVANNA, WANDERLUST_NIGHT, paintedMoonDirection } from '../infinite/savanna-lighting.js';

// Night sky extras from Wanderlust-II: 3D moon with soft glow, photographic Milky Way sphere, aurora curtain.
// Everything follows the camera and is sized from camera.far (the sky dome is scaled the same way), so a short view distance never clips it.
// Only the moon, Milky Way photo and aurora live here; stars and the procedural Milky Way band are in sky.js.

const MOON_BASE_RADIUS = 450, MOON_DISTANCE = 20000;
const paintedMoon = PAINTED_SAVANNA && !WANDERLUST_NIGHT;

export function createNightSky(scene, p) {
  const group = new THREE.Group();
  group.name = 'night_sky';
  scene.add(group);

  // ---- moon + glow
  const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_BASE_RADIUS, 32, 32), new THREE.MeshBasicMaterial({ color: p.moonColor, fog: false, toneMapped: false }));
  moon.frustumCulled = false;
  if (WANDERLUST_NIGHT) {
    // Savanna 2 (Savanna Parallax 3D night.js): a cream full moon with a few soft darker craters, drawn on the face that
    // turns to the viewer (view-space normal), so they never turn away. Only the colour changes; no extra pass.
    moon.material.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec2 vMoonP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMoonP = normalize(normalMatrix * normal).xy;');
      sh.fragmentShader = `varying vec2 vMoonP;
        float moonSpot(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r * 0.4, r, length(p - c)); }
        ` + sh.fragmentShader.replace('#include <opaque_fragment>', `
        float craters = 0.24 * (moonSpot(vMoonP, vec2(-0.3, 0.25), 0.45) + moonSpot(vMoonP, vec2(0.25, -0.2), 0.35) + moonSpot(vMoonP, vec2(0.35, 0.45), 0.25) + moonSpot(vMoonP, vec2(-0.45, -0.35), 0.2));
        outgoingLight *= (1.0 - craters) * vec3(1.0, 0.99, 1.02);
        #include <opaque_fragment>`);
    };
    moon.material.customProgramCacheKey = () => 'moon-craters-v1';
  }
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(p.moonGlowColor) }, uIntensity: { value: p.moonGlow }, uPainted: { value: paintedMoon ? 1 : 0 }, uWanderlust: { value: WANDERLUST_NIGHT ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform vec3 uColor; uniform float uIntensity, uPainted, uWanderlust; varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float legacy = pow(clamp(1.0 - d, 0.0, 1.0), 2.8);
        float inner = 0.72 * exp(-32.0 * d * d);
        float outer = 0.14 * exp(-7.0 * d * d);
        float haze = (inner + outer) * (1.0 - smoothstep(0.65, 1.0, d));
        float a = mix(legacy, haze, uPainted) * uIntensity;
        gl_FragColor = vec4(uColor * mix(a, 1.0, max(uPainted, uWanderlust)), a);
      }`,
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(MOON_BASE_RADIUS * 5, MOON_BASE_RADIUS * 5), haloMat);
  halo.frustumCulled = false; halo.renderOrder = -999;
  moon.add(halo);
  group.add(moon);

  // ---- photographic Milky Way (equirectangular picture on a sphere around the camera, added on top of the sky)
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  let ready = false;
  new THREE.TextureLoader().load('assets/sky/milkyway_equirect.jpg', t => { tex.image = t.image; tex.needsUpdate = true; ready = true; }, undefined, () => console.warn('Milky Way picture did not load'));
  const mwMat = new THREE.ShaderMaterial({
    uniforms: { tMap: { value: tex }, uOpacity: { value: 0 }, uBrightness: { value: 2 }, uContrast: { value: 1 }, uSat: { value: 1 }, uHue: { value: 0 }, uWanderlust: { value: WANDERLUST_NIGHT ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform sampler2D tMap;uniform float uOpacity,uBrightness,uContrast,uSat,uHue,uWanderlust;varying vec2 vUv;
      void main(){
        vec3 c=texture2D(tMap,vUv).rgb*uBrightness;
        c=(c-0.5)*uContrast+0.5;
        float l=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(l),c,uSat);
        float ch=cos(radians(uHue)),sh=sin(radians(uHue)),w=0.57735,d=dot(c,vec3(w))*(1.0-ch);
        c=vec3(c.x*ch+(c.y-c.z)*w*sh+d,c.y*ch+(c.z-c.x)*w*sh+d,c.z*ch+(c.x-c.y)*w*sh+d);
        // Keep the photo's dark background and dust lanes dark through the shared exposure pass.
        c = mix(c, max(c - 0.002, 0.0) * 0.46, uWanderlust);
        gl_FragColor=vec4(clamp(c,0.0,10.0)*uOpacity,1.0);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const milky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mwMat);
  milky.frustumCulled = false; milky.renderOrder = -999; milky.visible = false;
  group.add(milky);

  // ---- aurora curtain (cylinder 12000 wide, 5000 tall before scaling)
  const auroraMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uIntensity: { value: 1 } },
    vertexShader: 'varying vec3 vLocal;void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform float uTime,uOpacity,uIntensity;varying vec3 vLocal;
      void main(){
        float px=vLocal.x/12000.0,pz=vLocal.z/12000.0,py=(vLocal.y+2500.0)/5000.0;
        float vFade=smoothstep(0.0,0.2,py)*smoothstep(1.0,0.8,py);
        float t=uTime*0.4;
        float w1=sin(px*9.0+t)*0.5+0.5,w2=sin(pz*7.0-t*1.3)*0.5+0.5,w3=sin(px*11.0+pz*8.0-t*0.8)*0.5+0.5;
        float ribbon=pow(w1*(w2*0.7+0.3)*w3,2.0);
        vec3 col=mix(vec3(0.0,1.0,0.3),vec3(0.0,0.4,1.0),w2)*ribbon*vFade*uIntensity;
        gl_FragColor=vec4(col*uOpacity,1.0);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const aurora = new THREE.Mesh(new THREE.CylinderGeometry(12000, 12000, 5000, 64, 1, true), auroraMat);
  aurora.frustumCulled = false; aurora.renderOrder = -998; aurora.visible = false;
  group.add(aurora);

  const dir = new THREE.Vector3();
  let auroraTime = 0;
  function update(camera, night, dt) {
    const far = camera.far, cam = camera.position;
    group.visible = night > 0.01;
    if (!group.visible) return;
    // moon: fixed place in the sky (azimuth + height), size kept by scaling distance and radius together
    const k = far * 0.45 / MOON_DISTANCE;
    if (PAINTED_SAVANNA) paintedMoonDirection(p, dir);
    else {
      const az = THREE.MathUtils.degToRad(p.moonAzimuth);
      dir.set(Math.cos(az) * MOON_DISTANCE, p.moonHeight, Math.sin(az) * MOON_DISTANCE).normalize();
    }
    moon.position.copy(cam).addScaledVector(dir, far * 0.45);
    moon.scale.setScalar(k * p.moonSize * (paintedMoon ? 1.2 : 1));
    moon.rotation.y += dt * p.moonSpin;
    moon.material.color.set(p.moonColor).multiplyScalar(p.moonBrightness * (paintedMoon ? 0.80 : 1));
    halo.quaternion.copy(moon.quaternion).invert().multiply(camera.quaternion);
    halo.scale.setScalar(p.moonGlowRadius / 1.44 * (paintedMoon ? 1.85 : 1));
    halo.visible = p.moonGlow > 0.01;
    haloMat.uniforms.uIntensity.value = p.moonGlow * night * (paintedMoon ? 0.16 : 1); haloMat.uniforms.uColor.value.set(p.moonGlowColor);
    moon.visible = p.moonOn;
    // Milky Way photo
    const u = mwMat.uniforms;
    u.uOpacity.value = night * p.mwOpacity; u.uBrightness.value = p.mwBrightness; u.uContrast.value = p.mwContrast; u.uSat.value = p.mwSaturation; u.uHue.value = p.mwHue;
    milky.visible = ready && u.uOpacity.value > 0.01;
    milky.position.copy(cam); milky.scale.setScalar(far * 0.47);
    milky.rotation.set(THREE.MathUtils.degToRad(p.mwTiltX), THREE.MathUtils.degToRad(p.mwTiltY), THREE.MathUtils.degToRad(p.mwTiltZ));
    // aurora
    auroraTime += dt * p.auroraSpeed;
    auroraMat.uniforms.uTime.value = auroraTime; auroraMat.uniforms.uOpacity.value = night * p.auroraOpacity; auroraMat.uniforms.uIntensity.value = p.auroraIntensity;
    aurora.visible = auroraMat.uniforms.uOpacity.value > 0.01;
    const sc = far * 0.45 / 12000;
    aurora.scale.setScalar(sc); aurora.position.set(cam.x, cam.y + p.auroraAltitude * sc, cam.z);
  }
  return { group, moon, update };
}
