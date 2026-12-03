import * as THREE from 'three';

const CSS = `
#distance-marker {
  position: fixed; z-index: 140; top: calc(62px + env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left)); max-width: calc(100vw - 32px);
  width: 270px; padding: 10px 12px; border: 1px solid #3a4250; border-radius: 12px;
  background: #1d232c; color: #e8edf3; font: 14px/1.35 system-ui, sans-serif;
}
#distance-marker [data-head] { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
#distance-marker p { margin: 6px 0 0; }
#distance-marker [data-current] { font-size: 21px; font-variant-numeric: tabular-nums; }
#distance-marker [data-detail], #distance-marker [data-hint] { color: #bdc9d7; }
#distance-marker button {
  min-height: 44px; padding: 0 12px; border-radius: 8px; border: 1px solid #536073;
  background: #2a313c; color: inherit; font: inherit; cursor: pointer;
}
#distance-marker [data-place] { margin-top: 8px; }
#distance-marker-pin {
  position: absolute; z-index: 2; width: 20px; height: 20px; border: 2px solid #bdfcff;
  border-radius: 50%; box-shadow: 0 0 0 1px #142c36, inset 0 0 0 1px #142c36;
  pointer-events: none; transform: translate(-50%, -50%);
}
#view canvas.distance-marker-armed { cursor: crosshair; }
`;

// Copy one depth texel to a readable color target so shallow-angle picks keep their precision.
function createDepthReader(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const pixel = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: null }, uDepthPixel: { value: pixel } },
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDepth;
      uniform vec2 uDepthPixel;
      void main() {
        uint bits = floatBitsToUint(texelFetch(tDepth, ivec2(uDepthPixel), 0).r);
        uvec4 bytes = uvec4(bits >> 24u, bits >> 16u, bits >> 8u, bits) & 255u;
        gl_FragColor = vec4(bytes) / 255.0;
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  scene.add(quad);

  return async (depth, x, y) => {
    const previous = renderer.getRenderTarget();
    const bytes = new Uint8Array(4);
    material.uniforms.tDepth.value = depth;
    pixel.set(x, y);
    let result;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      result = renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1, bytes);
    } finally {
      renderer.setRenderTarget(previous);
    }
    await result;
    return new DataView(bytes.buffer).getFloat32(0);
  };
}

const TAP_SLOP = 8;

export function createDistanceMarker(renderer, camera) {
  const canvas = renderer.domElement;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const panel = document.createElement('aside');
  panel.id = 'distance-marker';
  panel.setAttribute('aria-label', 'Distance marker');
  panel.hidden = true;
  panel.innerHTML = `
    <div data-head><strong>Distance marker</strong><button type="button" data-close>Close</button></div>
    <p data-hint role="status"></p>
    <div data-reading hidden><strong data-current></strong><p data-detail></p></div>
    <button type="button" data-place hidden>Mark again</button>
  `;
  document.body.append(panel);
  const pin = document.createElement('div');
  pin.id = 'distance-marker-pin';
  pin.setAttribute('aria-hidden', 'true');
  pin.hidden = true;
  canvas.parentElement.append(pin);

  const hint = panel.querySelector('[data-hint]');
  const reading = panel.querySelector('[data-reading]');
  const placeButton = panel.querySelector('[data-place]');
  const closeButton = panel.querySelector('[data-close]');
  const current = panel.querySelector('[data-current]');
  const detail = panel.querySelector('[data-detail]');
  const projected = new THREE.Vector3();
  let armed = false, tap = null, request = null, point = null, readDepth = null;
  let markedDistance = 0;

  function arm() {
    armed = true;
    canvas.classList.add('distance-marker-armed');
    placeButton.disabled = true;
    hint.textContent = 'Click or tap the spot to mark.';
  }

  function close() {
    armed = false;
    tap = request = point = null;
    panel.hidden = pin.hidden = reading.hidden = placeButton.hidden = true;
    canvas.classList.remove('distance-marker-armed');
    document.getElementById('settings-button')?.focus({ preventScroll: true });
  }

  function update() {
    if (!point) return;
    projected.copy(point).project(camera);
    const { x, y, z } = projected;
    pin.hidden = Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1;
    if (!pin.hidden) {
      pin.style.left = ((x * 0.5 + 0.5) * 100) + '%';
      pin.style.top = ((0.5 - y * 0.5) * 100) + '%';
    }
    const { x: cx, z: cz } = camera.position;
    const now = point.distanceTo(camera.position).toFixed(1) + ' m away';
    const distances = 'At tap ' + markedDistance.toFixed(1) +
      ' m · Horizontal ' + Math.hypot(point.x - cx, point.z - cz).toFixed(1) + ' m';
    if (current.textContent !== now) current.textContent = now;
    if (detail.textContent !== distances) detail.textContent = distances;
  }

  async function sample(depth) {
    const pick = request;
    pick.started = true;
    const { width, height } = depth.image;
    const x = Math.floor(pick.u * width), y = height - 1 - Math.floor(pick.v * height);
    // Use the camera from the sampled frame, even if it moves during the readback.
    const inverse = new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const origin = camera.getWorldPosition(new THREE.Vector3());
    try {
      readDepth ??= createDepthReader(renderer);
      const z = await readDepth(depth, x, y);
      if (request !== pick) return;
      if (!(z >= 0 && z < 1)) {
        hint.textContent = 'No surface there. Tap grass, ground or a bush.';
        return;
      }
      point = new THREE.Vector3(
        2 * (x + 0.5) / width - 1, 2 * (y + 0.5) / height - 1, 2 * z - 1,
      ).applyMatrix4(inverse);
      markedDistance = point.distanceTo(origin);
      armed = false;
      canvas.classList.remove('distance-marker-armed');
      reading.hidden = placeButton.hidden = placeButton.disabled = false;
      hint.textContent = 'Move the camera to compare distances.';
      update();
    } catch (error) {
      if (request !== pick) return;
      hint.textContent = 'Could not read that spot. Tap again.';
      console.warn('Distance marker', error);
    } finally {
      if (request === pick) request = null;
    }
  }

  function moved(event) {
    return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP;
  }

  canvas.addEventListener('pointerdown', (event) => {
    tap = armed && !request && event.isPrimary && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (tap?.id === event.pointerId && moved(event)) tap = null;
  });
  canvas.addEventListener('pointercancel', () => { tap = null; });
  canvas.addEventListener('pointerup', (event) => {
    if (tap?.id !== event.pointerId) return;
    const isTap = !moved(event);
    tap = null;
    if (!isTap) return;
    const rect = canvas.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width;
    const v = (event.clientY - rect.top) / rect.height;
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return;
    request = { u, v, started: false };
    hint.textContent = 'Measuring…';
  });
  closeButton.onclick = close;
  placeButton.onclick = arm;
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) close();
  });

  return {
    open(focus = true) {
      panel.hidden = false;
      if (!point && !request) arm();
      if (focus) closeButton.focus({ preventScroll: true });
    },
    get armed() { return armed; },
    get sample() { return request && !request.started ? sample : null; },
    update,
  };
}
