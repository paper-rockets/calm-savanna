// Worker import adapter; all terrain-baking calculations are unchanged from vendor/pro/js/terrain-bake.js.
// Terrain map baker: turns ANY terrain + ANY obstacles into the one picture the water reads.
//   R = ground height (m), G = distance to the shoreline (m, + in the sea / - on land),
//   B = flood height (how high the sea must rise to reach the spot from the open sea),
//   A = shore distance smoothed out at sea (round wave crests, no corners; see smoothShoreDistance).
// Terrain can be a height function (x, z) -> metres, and/or meshes. Obstacles (rocks, piers, cliffs,
// wrecks...) are meshes: they are drawn once from straight above, cut just above the waterline, so
// the sea, the surf and the beach wash go round them. Nothing has to be listed by hand.
// Portable: the result is plain data (float RGBA, res x res) that any engine can load as a texture.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js';

// exact 1D squared-distance transform (Felzenszwalb), used twice for a 2D distance map
function edt1d(f, n, d, v, zz) {
  let k = 0; v[0] = 0; zz[0] = -Infinity; zz[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = ((f[q] + q*q) - (f[r] + r*r))/(2*q - 2*r); if (s <= zz[k]) k--; else break; } while (k >= 0);
    k++; v[k] = q; zz[k] = s; zz[k+1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (zz[k+1] < q) k++; const r = v[k]; d[q] = (q - r)*(q - r) + f[r]; }
}
function distanceTo(mask, N) {   // distance (pixels) from each pixel to the nearest pixel where mask=1
  const INF = 1e12, g = new Float64Array(N*N), f = new Float64Array(N), d = new Float64Array(N);
  const v = new Int32Array(N), zz = new Float64Array(N + 1);
  for (let i = 0; i < N*N; i++) g[i] = mask[i] ? 0 : INF;
  for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) f[y] = g[y*N + x]; edt1d(f, N, d, v, zz); for (let y = 0; y < N; y++) g[y*N + x] = d[y]; }
  for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) f[x] = g[y*N + x]; edt1d(f, N, d, v, zz); for (let x = 0; x < N; x++) g[y*N + x] = Math.sqrt(d[x]); }
  return g;
}

// box blur of radius r pixels (sliding sum, edges clamped), across rows then down columns
function blurLines(a, b, N, r, step, stride) {   // step = next pixel along a line, stride = next line
  const w = 1/(2*r + 1);
  for (let line = 0; line < N; line++) {
    const o = line*stride;
    let s = 0;
    for (let i = -r; i <= r; i++) s += a[o + Math.min(Math.max(i, 0), N - 1)*step];
    for (let i = 0; i < N; i++) {
      b[o + i*step] = s*w;
      s += a[o + Math.min(i + r + 1, N - 1)*step] - a[o + Math.max(i - r, 0)*step];
    }
  }
}
function boxBlur(src, N, r) {
  const tmp = new Float32Array(N*N), out = new Float32Array(N*N);
  blurLines(src, tmp, N, r, 1, N); blurLines(tmp, out, N, r, N, 1);
  return out;
}
// Shore distance for the shore WAVES: the true distance has sharp corners off every inward bend of
// the coast (two bits of coast equally far away), and a full ring round every small rock, so the
// wave crests came in angular rings. Out at sea it is blurred more the further from the shore it is
// (about half the distance), so the crests round off out there and still hug the beach close in.
// "How far from the shore" is read from the most blurred copy too, so a small rock out at sea gets
// the blur of the open water round it and its ring melts away. Land side kept as it is.
function smoothShoreDistance(D, N, cell) {
  const radii = [1, 2, 4, 8, 16, 32];   // pixels; each blurred twice (smooth hump, no box edges)
  const levels = [D, ...radii.map(r => boxBlur(boxBlur(D, N, Math.max(r >> 1, 1)), N, Math.max(r >> 1, 1)))];
  const sizes = [0, ...radii], out = new Float32Array(N*N), wide = levels[levels.length - 1];
  for (let k = 0; k < N*N; k++) {
    const d = D[k];
    if (d <= 0) { out[k] = d; continue; }
    const want = Math.min(Math.max(d, wide[k])/cell*0.5, 32);
    let i = 0; while (i < sizes.length - 2 && sizes[i + 1] < want) i++;
    const f = Math.min(Math.max((want - sizes[i])/(sizes[i + 1] - sizes[i]), 0), 1);
    // never pulled onto the land (stays a little out to sea where the true distance says sea)
    out[k] = Math.max(levels[i][k]*(1 - f) + levels[i + 1][k]*f, Math.min(d, cell*0.5));
  }
  return out;
}

// "flood height": how high the sea would have to rise to reach each pixel, coming in from the open
// sea (a hollow behind a dune gets the dune's crest height). The beach wash only covers ground whose
// flood height it reaches, so on any terrain it never fills hollows it could not get into.
function floodHeights(H, N) {
  // smallest-first queue of pixels (binary heap keyed on F); each pixel is settled the first time it comes out
  const F = new Float32Array(N*N).fill(Infinity), done = new Uint8Array(N*N), heap = new Int32Array(N*N*5 + 8), key = new Float32Array(N*N*5 + 8);
  let n = 0;
  const push = k => { let i = n++; const f = F[k];
    while (i > 0) { const pi = (i - 1) >> 1; if (key[pi] <= f) break; heap[i] = heap[pi]; key[i] = key[pi]; i = pi; }
    heap[i] = k; key[i] = f; };
  const pop = () => { const top = heap[0], lk = heap[--n], lf = key[n]; let i = 0;
    for (;;) { let c = i*2 + 1; if (c >= n) break;
      if (c + 1 < n && key[c + 1] < key[c]) c++;
      if (key[c] >= lf) break;
      heap[i] = heap[c]; key[i] = key[c]; i = c; }
    heap[i] = lk; key[i] = lf; return top; };
  for (let k = 0; k < N*N; k++) if (H[k] <= 0) { F[k] = H[k]; push(k); }
  while (n > 0) {
    const k = pop();
    if (done[k]) continue;
    done[k] = 1;
    const x = k % N, y = (k - x)/N;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
      const kk = yy*N + xx, f = Math.max(H[kk], F[k]);
      if (f < F[kk]) { F[kk] = f; push(kk); }
    }
  }
  for (let k = 0; k < N*N; k++) if (F[k] === Infinity) F[k] = H[k];   // land with no sea at all
  return F;
}

// Draws meshes from straight above into a res x res picture of heights (one draw, at start-up).
// Heights are packed into 2 bytes (-64..+64 m, 2 mm steps) so it works on every WebGL device.
// clip: parts higher than this are left out, so for an obstacle we see its outline at the waterline,
// not its widest overhang (DoubleSide: the cut-open inside then counts as solid).
function renderHeights(renderer, groups, size, N) {
  const out = new Float32Array(N*N).fill(-Infinity);
  const scene = new THREE.Scene();
  const mat = clip => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uClip: { value: clip } },
    vertexShader: `varying float vY; void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix*viewMatrix*w; }`,
    // looking down through the cut we see the INSIDE of the obstacle (a back face): that column is
    // solid, so it gets the cut height; an outside surface gives its own height
    fragmentShader: `uniform float uClip; varying float vY;
      void main(){ if (vY > uClip) discard;
        float y = gl_FrontFacing ? vY : uClip;
        float h = floor(clamp((y + 64.0)/128.0, 0.0, 1.0)*65535.0 + 0.5), hi = floor(h/256.0);
        gl_FragColor = vec4(hi/255.0, (h - hi*256.0)/255.0, 0.0, 1.0); }`,
  });
  let any = false;
  for (const { objects, clip } of groups) {
    const m = mat(clip);
    for (const obj of objects) {
      obj.updateMatrixWorld(true);
      obj.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        const c = new THREE.Mesh(o.geometry, m);
        c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.matrixWorldNeedsUpdate = true;
        scene.add(c); any = true;
      });
    }
  }
  if (!any) return out;
  // camera high above, looking straight down: screen right = +x, screen up = -z
  const cam = new THREE.OrthographicCamera(-size/2, size/2, size/2, -size/2, 1, 4000);
  cam.position.set(0, 2000, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const oldTarget = renderer.getRenderTarget(), oldColor = renderer.getClearColor(new THREE.Color()), oldAlpha = renderer.getClearAlpha();
  const oldTone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(N*N*4);
  renderer.readRenderTargetPixels(rt, 0, 0, N, N, px);
  renderer.setRenderTarget(oldTarget); renderer.setClearColor(oldColor, oldAlpha); renderer.toneMapping = oldTone;
  rt.dispose(); scene.traverse(o => o.material?.dispose?.());
  // picture row 0 = bottom of the screen = +z edge of the map
  for (let r = 0; r < N; r++) for (let i = 0; i < N; i++) {
    const s = (r*N + i)*4;
    if (px[s + 3] < 128) continue;
    out[(N - 1 - r)*N + i] = (px[s]*256 + px[s + 1])/65535*128 - 64;
  }
  return out;
}

// heightAt: (x, z) -> ground height in metres (optional), ground: meshes of the terrain (optional),
// obstacles: rocks / piers / cliffs etc. (optional), clipAbove: how far above the sea an obstacle is
// cut (its outline at that height is what the water sees), size: metres covered (centred on 0,0),
// res: pixels per side, seaFloor: height where nothing was found.
export function bakeTerrain({ heightAt = null, renderer = null, ground = [], obstacles = [], clipAbove = 0.8,
  size = 1024, res = 512, seaFloor = -60 } = {}) {
  const N = res, cell = size/N, H = new Float32Array(N*N).fill(seaFloor), ms = {}, t0 = performance.now();
  const lap = name => { ms[name] = Math.round(performance.now() - t0 - Object.values(ms).reduce((a, b) => a + b, 0)); };
  if (heightAt) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
    H[j*N + i] = heightAt((i + 0.5)*cell - size/2, (j + 0.5)*cell - size/2);
  lap('heightFn');
  if (renderer && (ground.length || obstacles.length)) {
    const drawn = renderHeights(renderer, [{ objects: ground, clip: 1e6 }, { objects: obstacles, clip: clipAbove }], size, N);
    for (let k = 0; k < N*N; k++) if (drawn[k] > H[k]) H[k] = drawn[k];
  }
  lap('meshes');
  const land = new Uint8Array(N*N), sea = new Uint8Array(N*N);
  for (let k = 0; k < N*N; k++) { land[k] = H[k] > 0 ? 1 : 0; sea[k] = 1 - land[k]; }
  const toLand = distanceTo(land, N), toSea = distanceTo(sea, N);
  lap('distance');
  const flood = floodHeights(H, N);
  lap('flood');
  // capped: a map with no land (or no sea) at all would give huge distances half floats cannot hold
  const D = new Float32Array(N*N);
  for (let k = 0; k < N*N; k++) D[k] = Math.min(land[k] ? toSea[k] : toLand[k], 60000/cell)*cell*(land[k] ? -1 : 1);
  const Ds = smoothShoreDistance(D, N, cell);
  lap('smooth');
  const data = new Float32Array(N*N*4);
  for (let k = 0; k < N*N; k++) {
    data[k*4] = H[k];
    data[k*4 + 1] = D[k];
    data[k*4 + 2] = flood[k];
    data[k*4 + 3] = Ds[k];   // smoothed shore distance (shaders built with SMOOTH_SHORE use it)
  }
  // half floats: smooth (filtered) reads work on every WebGL2 device, phones included
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const tex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  lap('pack');
  return { tex, data, heights: H, size, res, ms };   // ms = time per stage, for checking start-up cost
}

// ground height (m) at x, z from a baked map (smooth between pixels; rocks and obstacles included)
export function heightFromBake({ heights, size, res }, x, z) {
  const fx = Math.min(Math.max((x + size/2)/size*res - 0.5, 0), res - 1.001), fz = Math.min(Math.max((z + size/2)/size*res - 0.5, 0), res - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j*res + i;
  return (heights[k]*(1 - a) + heights[k + 1]*a)*(1 - b) + (heights[k + res]*(1 - a) + heights[k + res + 1]*a)*b;
}
