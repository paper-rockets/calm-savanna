import * as THREE from 'three';

// Ground mist, as Trees Terrains' "Ground Mist" (weather.js initGroundFog): up to 3 big drifting-noise planes that follow the camera,
// tinted by the fog colour. Settings: p.fogPlane (on/off), p.fogMistOpacity, p.fogMistHeight (metres), p.fogMistLayers (1-3).
export function createGroundMist(scene, p) {
  const uniforms = { uTime: { value: 0 } };
  const geo = new THREE.PlaneGeometry(3500, 3500); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: p.fogMistOpacity, depthWrite: false });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = 'varying vec3 vWorldPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = `uniform float uTime;
      varying vec3 vWorldPos;
      vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
      float snoise(vec2 v){
        const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy) );
        vec2 x0 = v -   i + dot(i, C.xx);
        vec2 i1; i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m ; m = m*m ;
        vec3 x = 2.0 * fract(p * C.www) - 1.0; vec3 h = abs(x) - 0.5; vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
        vec3 g; g.x  = a0.x  * x0.x  + h.x  * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }
    ` + shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec2 uv = vWorldPos.xz * 0.002;
      float yOffset = vWorldPos.y * 0.2;
      float n1 = snoise(uv + vec2(uTime * 0.02 + yOffset, uTime * 0.015));
      float n2 = snoise(uv * 2.0 - vec2(uTime * 0.015 - yOffset, -uTime * 0.02));
      float noiseAlpha = smoothstep(-0.2, 0.8, n1 + n2 * 0.5);
      float dist = length(vWorldPos.xz - cameraPosition.xz);
      float edgeFade = 1.0 - smoothstep(1000.0, 1600.0, dist);
      float camNearFade = smoothstep(6.0, 24.0, length(vWorldPos - cameraPosition));
      gl_FragColor.a *= noiseAlpha * edgeFade * camNearFade;`);
  };
  const group = new THREE.Group(), planes = [];
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, mat); m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = 2; group.add(m); planes.push(m); }
  group.name = 'ground_mist';
  scene.add(group);
  let time = 0;
  function apply() {
    group.visible = !!p.fogPlane && p.fogMistOpacity > 0.001;
    const count = Math.round(p.fogMistLayers) || 1;
    planes.forEach((m, i) => { m.visible = i < count; m.position.y = p.fogMistHeight + i * 10; });
    mat.opacity = p.fogMistOpacity;
  }
  function update(dt, camera, fogColor) {
    if (!group.visible) return;
    time += dt; uniforms.uTime.value = time;
    group.position.x = camera.position.x; group.position.z = camera.position.z;
    mat.color.lerp(fogColor, 0.05);
  }
  apply();
  return { group, apply, update };
}
