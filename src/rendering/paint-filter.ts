// Painted-valley paint filter over the whole picture, ported from
// E:\X Clones\valley-sandbox\js\infinite\atmosphere-post.js (vgPainted).
// Round each point, four overlapping patches; the calmest of them gives its colour, so edges stay and
// everything between them goes flat, as a loaded brush leaves it. Broadest brush in the middle distance
// (16-140 m); near and far a finer one; the sky is left alone. Add ?paint=0 to the address to compare.
import * as THREE from 'three';

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uPixel;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;

float distanceAt(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  return uNear * uFar / (uFar - z * (uFar - uNear));
}

vec3 vgPainted(vec2 uv, float d) {
  int r = (d < 16. || d > 140.) ? 1 : 2;
  vec3 m0 = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), m3 = vec3(0.), s0 = vec3(0.), s1 = vec3(0.), s2 = vec3(0.), s3 = vec3(0.);
  for (int j = -2; j <= 2; j++) { for (int i = -2; i <= 2; i++) {
    if (abs(i) > r || abs(j) > r) continue;
    vec3 c = texture2D(tColor, uv + vec2(float(i), float(j)) * uPixel).rgb; c = c / (1. + c); vec3 cc = c * c;
    if (i <= 0 && j <= 0) { m0 += c; s0 += cc; } if (i >= 0 && j <= 0) { m1 += c; s1 += cc; }
    if (i <= 0 && j >= 0) { m2 += c; s2 += cc; } if (i >= 0 && j >= 0) { m3 += c; s3 += cc; }
  }}
  float n = float((r + 1) * (r + 1));
  vec3 sum = vec3(0.); float total = 0.;
  for (int k = 0; k < 4; k++) {
    vec3 m = k == 0 ? m0 : k == 1 ? m1 : k == 2 ? m2 : m3, s = k == 0 ? s0 : k == 1 ? s1 : k == 2 ? s2 : s3;
    vec3 mean = m / n, var = abs(s / n - mean * mean); float v = var.r + var.g + var.b;
    float w = 1. / (1e-7 + v * v * v * v * 1e12);   // the calmest patch nearly alone, never a hard choice (that flickers)
    sum += mean * w; total += w;
  }
  vec3 o = sum / total; return o / (1. - min(o, vec3(.985)));
}

void main() {
  float d = distanceAt(vUv);
  vec3 c = texture2D(tColor, vUv).rgb;
  if (d < uFar * .4) c = vgPainted(vUv, d);
  gl_FragColor = vec4(c, 1.0);
}`;

export class PaintFilter {
  public enabled: boolean;
  private target: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, private camera: THREE.PerspectiveCamera) {
    this.enabled = new URLSearchParams(location.search).get('paint') !== '0';
    renderer.getDrawingBufferSize(this.size);
    this.target = new THREE.WebGLRenderTarget(this.size.x, this.size.y, {
      type: THREE.HalfFloatType,
      samples: 4,
      depthTexture: new THREE.DepthTexture(this.size.x, this.size.y),
    });
    // the painted clouds end with colorspace_fragment: store sRGB so they match the screen path
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        uPixel: { value: new THREE.Vector2(1 / this.size.x, 1 / this.size.y) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  public setSize(): void {
    this.renderer.getDrawingBufferSize(this.size);
    this.target.setSize(this.size.x, this.size.y);
    this.material.uniforms.uPixel.value.set(1 / this.size.x, 1 / this.size.y);
  }

  public render(scene: THREE.Scene): void {
    if (!this.enabled) {
      this.renderer.render(scene, this.camera);
      return;
    }
    this.renderer.getDrawingBufferSize(this.size);
    if (this.size.x !== this.target.width || this.size.y !== this.target.height) this.setSize();
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
