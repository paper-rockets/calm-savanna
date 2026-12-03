import * as THREE from 'three';

export interface WaterOptions {
  seaLevel?: number;
  size?: number;
  segments?: number;
  shallowColor?: THREE.ColorRepresentation;
  deepColor?: THREE.ColorRepresentation;
  sunDirection?: THREE.Vector3;
  sunColor?: THREE.ColorRepresentation;
  skyColor?: THREE.ColorRepresentation;
  fogColor?: THREE.ColorRepresentation;
  fogDensity?: number;
  waveSpeed?: number;
  waveStrength?: number;
  waveScale?: number;
  cloudSpeed?: number;
  cloudScale?: number;
  cloudDensity?: number;
  cloudDarkness?: number;
}

export interface WaterShaderUniforms {
  [uniform: string]: THREE.IUniform;
  uTime: { value: number };
  uSunDirection: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uWaveSpeed: { value: number };
  uWaveStrength: { value: number };
  uWaveScale: { value: number };
  uCloudSpeed: { value: number };
  uCloudScale: { value: number };
  uCloudDensity: { value: number };
  uCloudDarkness: { value: number };
  uCameraPosition: { value: THREE.Vector3 };
}

const waterVertexShader = `
precision highp float;

out vec3 vWorldPosition;
out vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const waterFragmentShader = `
precision highp float;

in vec3 vWorldPosition;
in vec2 vUv;

out vec4 fragColor;

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uWaveSpeed;
uniform float uWaveStrength;
uniform float uWaveScale;
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudDensity;
uniform float uCloudDarkness;
uniform vec3 uCameraPosition;

// Fast noise for water & cloud shadows
// Whole-number hash: bit-exact on every graphics chip. The old float hash blew tiny rounding
// differences up into a different value, so on phone chips the four corners of a noise cell did not
// agree with the neighbouring cell and the noise showed straight steps along its grid lines.
float hash21(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return float(h >> 8) * (1.0 / 16777216.0);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Procedural cloud shadows (matched with terrain)
float getCloudShadow(vec2 worldXZ, float time) {
  vec2 windDir = normalize(vec2(0.85, 0.52));
  vec2 p = (worldXZ + windDir * time * uCloudSpeed) * uCloudScale;

  float n1 = valueNoise2D(p);
  float n2 = valueNoise2D(p * 2.15 + vec2(4.2, 8.7)) * 0.45;
  float n3 = valueNoise2D(p * 4.41 + vec2(1.8, 3.4)) * 0.22;
  float cloudFbm = (n1 + n2 + n3) / 1.67;

  float cutoff = 1.0 - uCloudDensity;
  float softness = 0.16;
  float shadowMask = smoothstep(cutoff - softness, cutoff + softness, cloudFbm);

  return 1.0 - shadowMask * uCloudDarkness;
}

// Procedural wave normal calculation
vec3 getWaterNormal(vec2 worldXZ, float time) {
  float t = time * uWaveSpeed;
  vec2 p = worldXZ * uWaveScale;

  // Multi-directional sine/cosine wave superposition
  vec2 w1 = vec2(0.707, 0.707);
  vec2 w2 = vec2(-0.866, 0.500);
  vec2 w3 = vec2(0.350, -0.937);

  float phase1 = dot(p, w1) * 2.2 + t * 1.5;
  float phase2 = dot(p, w2) * 3.4 - t * 1.8;
  float phase3 = dot(p, w3) * 6.5 + t * 2.7;

  vec2 dH = (
    w1 * cos(phase1) * 0.45 +
    w2 * cos(phase2) * 0.32 +
    w3 * cos(phase3) * 0.18
  ) * uWaveStrength;

  return normalize(vec3(-dH.x, 1.0, -dH.y));
}

void main() {
  vec3 N = getWaterNormal(vWorldPosition.xz, uTime);
  vec3 L = normalize(uSunDirection);
  vec3 V = normalize(uCameraPosition - vWorldPosition);

  // Cloud shadow factor
  float cloudShadow = getCloudShadow(vWorldPosition.xz, uTime);

  // Fresnel reflection curve (Schlick approximation)
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.0);

  // Base water color gradient: shallow turquoise (#2ebad8) to deep ocean blue (#134475)
  // Distance and viewing angle influence visual ocean depth
  float depthEst = clamp(fresnel * 0.5 + 0.2, 0.0, 1.0);
  vec3 waterBodyColor = mix(uShallowColor, uDeepColor, depthEst);

  // Ambient sky reflection on water surface
  vec3 reflectedSky = uSkyColor * 1.15;

  // Directional sun specular glint (Blinn-Phong)
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float specular = pow(NdotH, 96.0) * 1.7 * cloudShadow;
  vec3 sunGlint = uSunColor * specular;

  // Combine subsurface water color and surface sky reflection
  vec3 surfaceColor = mix(waterBodyColor, reflectedSky, fresnel);
  surfaceColor += sunGlint;

  // Add subtle turquoise subsurface scattering glow
  float sss = pow(max(dot(V, -L), 0.0), 3.0) * 0.22 * cloudShadow;
  surfaceColor += uShallowColor * sss;

  // Atmospheric distance fog
  float dist = length(uCameraPosition - vWorldPosition);
  float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.25));
  fogFactor = clamp(fogFactor, 0.0, 1.0);

  // Solar inscattering in fog
  float sunHaze = pow(max(dot(-V, L), 0.0), 4.0) * 0.35;
  vec3 horizonFog = mix(uFogColor, uSunColor * 1.05, sunHaze);

  vec3 finalColor = mix(surfaceColor, horizonFog, fogFactor);

  // High opacity water with slight depth alpha
  fragColor = vec4(finalColor, 0.94);
}
`;

export class WaterMaterial extends THREE.ShaderMaterial {
  declare uniforms: WaterShaderUniforms;

  constructor(options: WaterOptions = {}) {
    const sunDir = options.sunDirection?.clone().normalize() ?? new THREE.Vector3(0.58, 0.68, 0.45).normalize();
    const sunColor = new THREE.Color(options.sunColor ?? '#fff5dd');
    const skyColor = new THREE.Color(options.skyColor ?? '#69a9ec');
    const shallowColor = new THREE.Color(options.shallowColor ?? '#2ebad8'); // Pleasant turquoise shallows
    const deepColor = new THREE.Color(options.deepColor ?? '#134475'); // Rich deep ocean blue
    const fogColor = new THREE.Color(options.fogColor ?? '#c7e3fc');

    const uniforms: WaterShaderUniforms = {
      uTime: { value: 0.0 },
      uSunDirection: { value: sunDir },
      uSunColor: { value: sunColor },
      uSkyColor: { value: skyColor },
      uShallowColor: { value: shallowColor },
      uDeepColor: { value: deepColor },
      uFogColor: { value: fogColor },
      uFogDensity: { value: options.fogDensity ?? 0.00038 },
      uWaveSpeed: { value: options.waveSpeed ?? 0.85 },
      uWaveStrength: { value: options.waveStrength ?? 0.045 },
      uWaveScale: { value: options.waveScale ?? 0.085 },
      uCloudSpeed: { value: options.cloudSpeed ?? 14.0 },
      uCloudScale: { value: options.cloudScale ?? 0.0014 },
      uCloudDensity: { value: options.cloudDensity ?? 0.52 },
      uCloudDarkness: { value: options.cloudDarkness ?? 0.62 },
      uCameraPosition: { value: new THREE.Vector3() },
    };

    super({
      glslVersion: THREE.GLSL3,
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms,
      transparent: true,
      depthWrite: true,
    });
  }

  public update(deltaTime: number, camera: THREE.Camera, sunDirection?: THREE.Vector3): void {
    this.uniforms.uTime.value += deltaTime;
    this.uniforms.uCameraPosition.value.copy(camera.position);

    if (sunDirection) {
      this.uniforms.uSunDirection.value.copy(sunDirection).normalize();
    }
  }
}

export class WaterMesh extends THREE.Mesh {
  private seaLevel: number;
  public declare material: WaterMaterial;

  constructor(options: WaterOptions = {}) {
    const size = options.size ?? 14000;
    const segments = options.segments ?? 64;
    const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    // Rotate to horizontal plane (facing +Y)
    geometry.rotateX(-Math.PI / 2);

    const material = new WaterMaterial(options);
    super(geometry, material);

    this.seaLevel = options.seaLevel ?? 0.0;
    this.position.set(0, this.seaLevel, 0);
    this.frustumCulled = false; // Always render ocean to horizon
  }

  public update(deltaTime: number, camera: THREE.Camera, sunDirection?: THREE.Vector3): void {
    // Keep ocean centered horizontally on camera to eliminate visible edges
    this.position.x = camera.position.x;
    this.position.z = camera.position.z;
    this.position.y = this.seaLevel;

    this.material.update(deltaTime, camera, sunDirection);
  }

  public setSeaLevel(seaLevel: number): void {
    this.seaLevel = seaLevel;
    this.position.y = seaLevel;
  }
}

export function createWater(options?: WaterOptions): WaterMesh {
  return new WaterMesh(options);
}
