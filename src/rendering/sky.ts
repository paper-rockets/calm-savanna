import * as THREE from 'three';

export interface SkyOptions {
  radius?: number;
  sunDirection?: THREE.Vector3;
  sunColor?: THREE.ColorRepresentation;
  zenithColor?: THREE.ColorRepresentation;
  horizonColor?: THREE.ColorRepresentation;
  groundHazeColor?: THREE.ColorRepresentation;
  cloudSpeed?: number;
  cloudScale?: number;
  cloudDensity?: number;
  cloudHeight?: number;
}

export interface SkyShaderUniforms {
  [uniform: string]: THREE.IUniform;
  uTime: { value: number };
  uSunDirection: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uZenithColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uGroundHazeColor: { value: THREE.Color };
  uCloudSpeed: { value: number };
  uCloudScale: { value: number };
  uCloudDensity: { value: number };
  uCameraPosition: { value: THREE.Vector3 };
}

const skyVertexShader = `
precision highp float;

out vec3 vWorldDirection;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDirection = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const skyFragmentShader = `
precision highp float;

in vec3 vWorldDirection;

out vec4 fragColor;

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundHazeColor;
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudDensity;
uniform vec3 uCameraPosition;

// Noise for stylized clouds in sky dome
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

float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise2D(p);
    p = rot * p * 2.08;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDirection);
  vec3 sunDir = normalize(uSunDirection);

  // Vertical sky gradient factor (-1 to +1)
  float elevation = dir.y;

  // Sky gradient blending:
  // Above horizon: transition from horizon haze to rich zenith blue
  // Below horizon: transition into ground haze
  vec3 skyBase;
  if (elevation >= 0.0) {
    // Non-linear power curve for realistic atmospheric haze compression near horizon
    float skyCurve = pow(elevation, 0.58);
    skyBase = mix(uHorizonColor, uZenithColor, skyCurve);
  } else {
    float groundCurve = clamp(-elevation * 3.5, 0.0, 1.0);
    skyBase = mix(uHorizonColor, uGroundHazeColor, groundCurve);
  }

  // Directional sun disk and warm solar corona glow
  float cosTheta = dot(dir, sunDir);
  float sunDisc = smoothstep(0.9982, 0.9996, cosTheta);
  float sunHaloInner = pow(max(cosTheta, 0.0), 32.0) * 0.45;
  float sunHaloOuter = pow(max(cosTheta, 0.0), 6.0) * 0.28;
  vec3 solarGlow = uSunColor * (sunDisc * 2.5 + sunHaloInner + sunHaloOuter);

  skyBase += solarGlow;

  // Stylized procedural cumulus clouds (projected on upper dome)
  if (elevation > 0.02) {
    vec2 windDir = normalize(vec2(0.85, 0.52));
    // Project ray onto planar cloud layer altitude
    float cloudDist = 1.0 / max(elevation, 0.08);
    vec2 cloudCoord = (dir.xz * cloudDist * 450.0 + windDir * uTime * uCloudSpeed) * (uCloudScale * 0.65);

    float c = cloudFbm(cloudCoord);
    float cloudThreshold = 1.0 - uCloudDensity;
    float cloudAlpha = smoothstep(cloudThreshold - 0.12, cloudThreshold + 0.16, c);

    // Fade clouds near horizon to prevent projection distortion
    float horizonFade = smoothstep(0.04, 0.22, elevation);
    cloudAlpha *= horizonFade;

    if (cloudAlpha > 0.01) {
      // Shaded cumulus cloud colors:
      // Sunlit top: pure warm white
      // Shadowed underside: cool sky-tinted ambient
      vec3 cloudSunlit = vec3(1.0, 0.99, 0.97) * 1.15;
      vec3 cloudShadow = mix(vec3(0.68, 0.76, 0.86), uHorizonColor, 0.45);

      // Cloud normal estimation using derivative
      float cDx = cloudFbm(cloudCoord + vec2(0.05, 0.0)) - c;
      float cDy = cloudFbm(cloudCoord + vec2(0.0, 0.05)) - c;
      vec3 cloudNormal = normalize(vec3(-cDx * 4.0, 0.8, -cDy * 4.0));
      float cloudSunDot = clamp(dot(cloudNormal, sunDir), 0.0, 1.0);

      vec3 cloudLitColor = mix(cloudShadow, cloudSunlit, cloudSunDot);
      skyBase = mix(skyBase, cloudLitColor, cloudAlpha * 0.88);
    }
  }

  fragColor = vec4(skyBase, 1.0);
}
`;

export class SkyDome extends THREE.Mesh {
  public declare material: THREE.ShaderMaterial & { uniforms: SkyShaderUniforms };
  private sunDir: THREE.Vector3;

  constructor(options: SkyOptions = {}) {
    const radius = options.radius ?? 5000;
    const geometry = new THREE.SphereGeometry(radius, 48, 32);

    const sunDir = options.sunDirection?.clone().normalize() ?? new THREE.Vector3(0.58, 0.68, 0.45).normalize();
    const sunColor = new THREE.Color(options.sunColor ?? '#fff5dd');
    const zenithColor = new THREE.Color(options.zenithColor ?? '#347cd3'); // Deep vibrant sky blue
    const horizonColor = new THREE.Color(options.horizonColor ?? '#c7e3fc'); // Bright hazy horizon
    const groundHazeColor = new THREE.Color(options.groundHazeColor ?? '#bcdcf8'); // Below horizon bounce

    const uniforms: SkyShaderUniforms = {
      uTime: { value: 0.0 },
      uSunDirection: { value: sunDir },
      uSunColor: { value: sunColor },
      uZenithColor: { value: zenithColor },
      uHorizonColor: { value: horizonColor },
      uGroundHazeColor: { value: groundHazeColor },
      uCloudSpeed: { value: options.cloudSpeed ?? 14.0 },
      uCloudScale: { value: options.cloudScale ?? 0.0014 },
      uCloudDensity: { value: options.cloudDensity ?? 0.52 },
      uCameraPosition: { value: new THREE.Vector3() },
    };

    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: skyVertexShader,
      fragmentShader: skyFragmentShader,
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });

    super(geometry, material);
    this.sunDir = sunDir;
    this.frustumCulled = false;
  }

  public update(deltaTime: number, camera: THREE.Camera, sunDirection?: THREE.Vector3): void {
    // Dome centers around camera so player never reaches the edge
    this.position.copy(camera.position);

    this.material.uniforms.uTime.value += deltaTime;
    this.material.uniforms.uCameraPosition.value.copy(camera.position);

    if (sunDirection) {
      this.sunDir.copy(sunDirection).normalize();
      this.material.uniforms.uSunDirection.value.copy(this.sunDir);
    }
  }

  public getSunDirection(): THREE.Vector3 {
    return this.sunDir;
  }

  public getHorizonColor(): THREE.Color {
    return this.material.uniforms.uHorizonColor.value;
  }

  public getZenithColor(): THREE.Color {
    return this.material.uniforms.uZenithColor.value;
  }
}

export function createSky(options?: SkyOptions): SkyDome {
  return new SkyDome(options);
}
