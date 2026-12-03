import * as THREE from 'three';

export interface ClipmapShaderOptions {
  sunDirection?: THREE.Vector3;
  sunColor?: THREE.ColorRepresentation;
  sunIntensity?: number;
  skyColor?: THREE.ColorRepresentation;
  groundColor?: THREE.ColorRepresentation;
  ambientIntensity?: number;
  seaLevel?: number;
  fogColor?: THREE.ColorRepresentation;
  fogDensity?: number;
  cloudSpeed?: number;
  cloudScale?: number;
  cloudDensity?: number;
  cloudDarkness?: number;
  seed?: number;
  hillHeight?: number;
  valleyDepth?: number;
  mountainStrength?: number;
  continentScale?: number;
}

const vertexShader = `
precision highp float;

out vec3 vWorldPosition;
out vec2 vUv;
out float vElevation;

uniform float uSeed;
uniform float uSeaLevel;
uniform float uHillHeight;
uniform float uValleyDepth;
uniform float uMountainStrength;
uniform float uContinentScale;

// 2D Simplex Noise in GLSL
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
           -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1;
  i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
  + i.x + vec3(0.0, i1.x, 1.0 ));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
    dot(x12.zw,x12.zw)), 0.0);
  m = m*m ;
  m = m*m ;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// 4-octave smooth fBm for rolling geography
float fbm(vec2 p) {
  float f = 0.0;
  float w = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    f += w * snoise(p);
    p = rot * p * 2.02;
    w *= 0.5;
  }
  return f;
}

// Evaluates continuous procedural terrain height at world coordinates
float getTerrainHeight(vec2 worldXZ) {
  vec2 seedOffset = vec2(sin(uSeed * 0.013) * 8192.0, cos(uSeed * 0.017) * 8192.0);
  vec2 p = worldXZ + seedOffset;

  // 1. Domain warping for natural coastal and valley shapes
  vec2 warp = vec2(
    snoise(p * 0.00045),
    snoise(p * 0.00045 + vec2(5.2, 1.3))
  ) * 220.0;
  vec2 wp = p + warp;

  // 2. Macro continental landmass shape (large continents, bays, straits)
  float scale = uContinentScale;
  float continent = fbm(wp * scale) * 0.85 + 0.35;

  // Continental shelf elevation
  float landElevation;
  if (continent < -0.05) {
    landElevation = -28.0 + (continent + 0.05) * 45.0;
  } else if (continent < 0.12) {
    float t = (continent + 0.05) / 0.17;
    float smoothT = t * t * (3.0 - 2.0 * t);
    landElevation = -12.0 * (1.0 - smoothT) + 3.0 * smoothT;
  } else {
    float t = continent - 0.12;
    landElevation = 3.0 + pow(t * 2.2, 1.25) * 40.0;
  }

  // 3. Enormous, gently rolling hills (matching reference images)
  // Broad wavelengths (~400m to 900m)
  float hillNoise = snoise(wp * 0.0016) * 0.65 + snoise(wp * 0.0034) * 0.35;
  float hills = (hillNoise * 0.5 + 0.5) * uHillHeight;

  // 4. Broad natural valleys
  float valleyNoise = snoise(wp * 0.0012 + vec2(12.3, 7.8));
  float valleys = (valleyNoise * 0.5 + 0.5) * uValleyDepth;

  // 5. Distant rolling plateaus/mountains
  float mtnMask = smoothstep(0.18, 0.55, continent);
  float mtnNoise = abs(snoise(wp * 0.00085));
  float mountains = pow(mtnNoise, 1.5) * 75.0 * uMountainStrength * mtnMask;

  // 6. Micro ground detail
  float micro = snoise(p * 0.018) * 1.5 + snoise(p * 0.045) * 0.6;

  float totalHeight = landElevation + hills - valleys + mountains + micro;
  return totalHeight;
}

void main() {
  vUv = uv;

  // Compute world position on XZ plane
  vec4 worldPos = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);

  // Evaluate terrain height
  float h = getTerrainHeight(worldPos.xz);

  // If this vertex is part of a downward skirt, drop it below ground
  if (position.y < -0.1) {
    worldPos.y = h + position.y; // position.y is negative skirt depth
  } else {
    worldPos.y = h;
  }

  vWorldPosition = worldPos.xyz;
  vElevation = h;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const fragmentShader = `
precision highp float;

in vec3 vWorldPosition;
in vec2 vUv;
in float vElevation;

out vec4 fragColor;

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform float uAmbientIntensity;
uniform float uSeaLevel;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudDensity;
uniform float uCloudDarkness;
uniform vec3 uCameraPosition;

// 2D Simplex noise for cloud shadows & micro bump
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
           -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1;
  i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
  + i.x + vec3(0.0, i1.x, 1.0 ));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
    dot(x12.zw,x12.zw)), 0.0);
  m = m*m ;
  m = m*m ;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Drifting cloud shadow projection
float getCloudShadow(vec2 worldXZ, float time) {
  vec2 wind = normalize(vec2(0.82, 0.57));
  vec2 p = (worldXZ + wind * time * uCloudSpeed) * uCloudScale;

  float n1 = snoise(p);
  float n2 = snoise(p * 2.1 + vec2(3.1, 7.4)) * 0.45;
  float cloudFbm = (n1 + n2) * 0.65;

  float cutoff = 1.0 - uCloudDensity;
  float shadowMask = smoothstep(cutoff - 0.18, cutoff + 0.18, cloudFbm);
  return 1.0 - shadowMask * uCloudDarkness;
}

void main() {
  // 1. Analytical per-pixel surface normal computed from screen-space derivatives
  vec3 dX = dFdx(vWorldPosition);
  vec3 dZ = dFdy(vWorldPosition);
  vec3 N = normalize(cross(dZ, dX));

  // Ensure normal points upward
  if (N.y < 0.0) N = -N;

  // Add micro procedural grass bump
  vec2 bumpCoord = vWorldPosition.xz * 0.35;
  float b1 = snoise(bumpCoord);
  vec2 bGrad = vec2(dFdx(b1), dFdy(b1)) * 3.5;
  N = normalize(N + vec3(-bGrad.x, 0.0, -bGrad.y) * 0.14);

  vec3 L = normalize(uSunDirection);
  vec3 V = normalize(uCameraPosition - vWorldPosition);

  // Slope: 0 = flat horizontal ground (N.y = 1), 1 = vertical cliff (N.y = 0)
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);

  // 2. Procedural Palette matching reference images
  vec3 cGrassLush = vec3(0.38, 0.68, 0.21);   // #61ae35 - lush vibrant green
  vec3 cGrassSun  = vec3(0.76, 0.88, 0.28);   // #c2e047 - warm golden-yellow sunlit slopes
  vec3 cMeadow    = vec3(0.28, 0.54, 0.17);   // #478a2b - rich valley hollows
  vec3 cBeach     = vec3(0.87, 0.80, 0.58);   // #dfcc94 - warm sandy coastline
  vec3 cRockCliff = vec3(0.52, 0.50, 0.46);   // #858075 - pale warm limestone cliffs

  // Beach factor near sea level
  float heightAboveSea = vWorldPosition.y - uSeaLevel;
  float beachFactor = 1.0 - smoothstep(0.8, 3.8, heightAboveSea);
  beachFactor *= (1.0 - smoothstep(0.35, 0.60, slope));
  beachFactor = clamp(beachFactor, 0.0, 1.0);

  // Sun-facing slope factor
  vec2 horizN = normalize(N.xz + vec2(1e-5));
  vec2 horizL = normalize(L.xz + vec2(1e-5));
  float sunFacing = clamp(dot(horizN, horizL), 0.0, 1.0);
  float warmSlope = sunFacing * smoothstep(0.06, 0.32, slope);

  // Valley meadow factor
  float valleyFactor = 1.0 - smoothstep(uSeaLevel + 5.0, uSeaLevel + 35.0, vWorldPosition.y);
  valleyFactor *= (1.0 - smoothstep(0.10, 0.28, slope));

  // Rock cliff factor (only steep slopes)
  float rockFactor = smoothstep(0.42, 0.65, slope);

  // Composite base vegetation color
  vec3 surfaceColor = mix(cGrassLush, cMeadow, valleyFactor * 0.7);
  surfaceColor = mix(surfaceColor, cGrassSun, warmSlope * 0.85);
  surfaceColor = mix(surfaceColor, cBeach, beachFactor);
  surfaceColor = mix(surfaceColor, cRockCliff, rockFactor);

  // 3. Lighting & Cloud Shadows
  float cloudShadow = getCloudShadow(vWorldPosition.xz, uTime);

  // Half-Lambert diffuse lighting for soft stylized shading
  float NdotL = dot(N, L);
  float diffuse = clamp((NdotL + 0.32) / 1.32, 0.0, 1.0);
  diffuse = smoothstep(0.0, 1.0, diffuse);

  // Direct sun + cloud shadow
  vec3 directLight = uSunColor * (diffuse * uSunIntensity * cloudShadow);

  // Sky hemisphere ambient light (warm ground bounce + cool sky bounce)
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambientLight = mix(uGroundColor, uSkyColor, hemi) * uAmbientIntensity;

  vec3 finalColor = surfaceColor * (directLight + ambientLight);

  // 4. Atmospheric distance haze / fog
  float dist = length(uCameraPosition - vWorldPosition);
  float fogFactor = 1.0 - exp(-dist * uFogDensity);
  fogFactor = clamp(fogFactor, 0.0, 0.88);

  finalColor = mix(finalColor, uFogColor, fogFactor);

  fragColor = vec4(finalColor, 1.0);
}
`;

export class ClipmapMaterial extends THREE.ShaderMaterial {
  constructor(options: ClipmapShaderOptions = {}) {
    const sunDir = options.sunDirection ? options.sunDirection.clone().normalize() : new THREE.Vector3(0.55, 0.75, 0.35).normalize();
    const sunColor = new THREE.Color(options.sunColor ?? 0xfff7e6);
    const skyColor = new THREE.Color(options.skyColor ?? 0x76b4f2);
    const groundColor = new THREE.Color(options.groundColor ?? 0x3d6625);
    const fogColor = new THREE.Color(options.fogColor ?? 0xbcd8f6);

    const uniforms = {
      uTime: { value: 0 },
      uSeed: { value: options.seed ?? 1337 },
      uSeaLevel: { value: options.seaLevel ?? 0.0 },
      uHillHeight: { value: options.hillHeight ?? 85.0 },
      uValleyDepth: { value: options.valleyDepth ?? 28.0 },
      uMountainStrength: { value: options.mountainStrength ?? 0.35 },
      uContinentScale: { value: options.continentScale ?? 0.00065 },
      uSunDirection: { value: sunDir },
      uSunColor: { value: sunColor },
      uSunIntensity: { value: options.sunIntensity ?? 1.35 },
      uSkyColor: { value: skyColor },
      uGroundColor: { value: groundColor },
      uAmbientIntensity: { value: options.ambientIntensity ?? 0.45 },
      uFogColor: { value: fogColor },
      uFogDensity: { value: options.fogDensity ?? 0.00028 },
      uCloudSpeed: { value: options.cloudSpeed ?? 14.0 },
      uCloudScale: { value: options.cloudScale ?? 0.0012 },
      uCloudDensity: { value: options.cloudDensity ?? 0.52 },
      uCloudDarkness: { value: options.cloudDarkness ?? 0.55 },
      uCameraPosition: { value: new THREE.Vector3() },
    };

    super({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
      wireframe: false,
    });
  }

  public update(deltaTime: number, camera: THREE.Camera, sunDirection?: THREE.Vector3): void {
    this.uniforms.uTime.value += deltaTime;
    this.uniforms.uCameraPosition.value.copy(camera.position);
    if (sunDirection) {
      this.uniforms.uSunDirection.value.copy(sunDirection).normalize();
    }
  }

  public setSeed(seed: number): void {
    this.uniforms.uSeed.value = seed;
  }

  public setParameters(params: {
    seaLevel?: number;
    hillHeight?: number;
    valleyDepth?: number;
    mountainStrength?: number;
    continentScale?: number;
  }): void {
    if (params.seaLevel !== undefined) this.uniforms.uSeaLevel.value = params.seaLevel;
    if (params.hillHeight !== undefined) this.uniforms.uHillHeight.value = params.hillHeight;
    if (params.valleyDepth !== undefined) this.uniforms.uValleyDepth.value = params.valleyDepth;
    if (params.mountainStrength !== undefined) this.uniforms.uMountainStrength.value = params.mountainStrength;
    if (params.continentScale !== undefined) this.uniforms.uContinentScale.value = params.continentScale;
  }
}
