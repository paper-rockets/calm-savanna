import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ITerrainWorld } from '../types';

export type CameraControlMode = 'orbit' | 'map' | 'free';

export interface FlightControlsOptions {
  baseSpeed?: number;
  boostMultiplier?: number;
  slowMultiplier?: number;
  mouseSensitivity?: number;
  touchSensitivity?: number;
  inertiaDamping?: number;
  minGroundClearance?: number;
  domElement?: HTMLElement;
  initialMode?: CameraControlMode;
}

/**
 * Universal Terrain Camera Controls
 * Provides full, intuitive 3D camera controls:
 * - Mouse Wheel: Smooth Zoom In & Out towards target/cursor
 * - Left Click Drag: Smooth Orbit & Look around terrain
 * - Right Click Drag (or Middle Drag): Smooth Pan across landscape
 * - Mobile Touch: 2-finger Pinch to Zoom In/Out, 2-finger Drag to Pan, 1-finger Drag to Orbit
 * - WASD / Arrow Keys: Smooth Glide across the terrain
 * - Q / E / Space / C: Ascend and Descend
 * - +/- Keys: Quick Zoom In / Zoom Out
 * - Automatic Terrain Clearance: Cushions camera safely above ground
 */
export class FlightControls {
  public camera: THREE.Camera;
  public world: ITerrainWorld | null = null;
  public domElement: HTMLElement;
  public orbitControls!: OrbitControls;

  // Configuration
  public baseSpeed = 60.0;
  public boostMultiplier = 3.5;
  public slowMultiplier = 0.25;
  public minGroundClearance = 3.0; // meters above terrain

  // Control mode
  public currentMode: CameraControlMode = 'orbit';

  // Keyboard navigation state
  private keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
    slow: false,
    zoomIn: false,
    zoomOut: false,
  };

  // Inertial velocity for keyboard flight
  private currentVelocity = new THREE.Vector3();
  private targetVelocity = new THREE.Vector3();

  // Event listener references
  private listeners: { [key: string]: (e: any) => void } = {};

  constructor(
    camera: THREE.Camera,
    domElement?: HTMLElement,
    world?: ITerrainWorld,
    options?: FlightControlsOptions
  ) {
    this.camera = camera;
    this.domElement = domElement || (typeof document !== 'undefined' ? document.body : ({} as HTMLElement));
    this.world = world || null;

    if (options) {
      if (options.baseSpeed !== undefined) this.baseSpeed = options.baseSpeed;
      if (options.boostMultiplier !== undefined) this.boostMultiplier = options.boostMultiplier;
      if (options.slowMultiplier !== undefined) this.slowMultiplier = options.slowMultiplier;
      if (options.minGroundClearance !== undefined) this.minGroundClearance = options.minGroundClearance;
      if (options.initialMode !== undefined) this.currentMode = options.initialMode;
    }

    this.initOrbitControls();
    this.bindEvents();
    this.bindLookUp();
  }

  private initOrbitControls(): void {
    if (typeof window === 'undefined' || !this.domElement.addEventListener) return;

    this.orbitControls = new OrbitControls(this.camera, this.domElement);
    // Same feel as the Village Generator (js/infinite/main.js)
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.screenSpacePanning = false; // pan slides over the ground
    this.orbitControls.maxPolarAngle = Math.PI * 0.495; // never below the horizon
    this.orbitControls.minDistance = 8;
    this.orbitControls.maxDistance = 35000;
    this.orbitControls.zoomSpeed = 1.2;

    // Circle a point on the ground: march the view direction down until it hits land or sea
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const initialTarget = this.camera.position.clone();
    for (let d = 40; d < 30000; d *= 1.06) {
      initialTarget.copy(this.camera.position).addScaledVector(forward, d);
      const g = this.world ? Math.max(this.world.getHeightAt(initialTarget.x, initialTarget.z), this.seaLevel()) : 0;
      if (initialTarget.y <= g) { initialTarget.y = g; break; }
    }
    this.orbitControls.target.copy(initialTarget);

    this.applyModeConfig();
  }

  public setMode(mode: CameraControlMode): void {
    this.currentMode = mode;
    this.applyModeConfig();
  }

  private applyModeConfig(): void {
    if (!this.orbitControls) return;

    if (this.currentMode === 'map') {
      // Map Mode: Left Click = Pan across ground, Right Click = Rotate
      this.orbitControls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.orbitControls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
    } else {
      // Orbit / Inspect Mode (Default): Left Click = Rotate/Look, Right Click = Pan
      this.orbitControls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      this.orbitControls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
  }

  private bindEvents(): void {
    if (typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Prevent context menu on right click so right-drag pan is completely smooth
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    this.domElement.addEventListener('contextmenu', onContextMenu);

    this.listeners = {
      keydown: onKeyDown,
      keyup: onKeyUp,
      contextmenu: onContextMenu,
    };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = true;
        break;
      case 'KeyE':
      case 'Space':
        this.keys.up = true;
        break;
      case 'KeyQ':
      case 'KeyC':
        this.keys.down = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.boost = true;
        break;
      case 'ControlLeft':
      case 'ControlRight':
        this.keys.slow = true;
        break;
      case 'Equal':
      case 'NumpadAdd':
      case 'PageUp':
        this.zoomIn();
        break;
      case 'Minus':
      case 'NumpadSubtract':
      case 'PageDown':
        this.zoomOut();
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = false;
        break;
      case 'KeyE':
      case 'Space':
        this.keys.up = false;
        break;
      case 'KeyQ':
      case 'KeyC':
        this.keys.down = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.boost = false;
        break;
      case 'ControlLeft':
      case 'ControlRight':
        this.keys.slow = false;
        break;
    }
  }

  /**
   * Smoothly zooms camera in towards target / point of interest.
   */
  public zoomIn(factor = 0.78): void {
    if (!this.orbitControls) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.camera.position.addScaledVector(fwd, 40);
      return;
    }

    const offset = new THREE.Vector3().subVectors(this.camera.position, this.orbitControls.target);
    const dist = offset.length();
    const newDist = Math.max(this.orbitControls.minDistance, dist * factor);
    offset.setLength(newDist);
    this.camera.position.copy(this.orbitControls.target).add(offset);
  }

  /**
   * Smoothly zooms camera out away from target / point of interest.
   */
  public zoomOut(factor = 1.28): void {
    if (!this.orbitControls) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.camera.position.addScaledVector(fwd, -40);
      return;
    }

    const offset = new THREE.Vector3().subVectors(this.camera.position, this.orbitControls.target);
    const dist = offset.length();
    const newDist = Math.min(this.orbitControls.maxDistance, dist * factor);
    offset.setLength(newDist);
    this.camera.position.copy(this.orbitControls.target).add(offset);
  }

  /**
   * Resets view to scenic panoramic angle over terrain.
   */
  public resetView(x = 0, z = 2300): void {
    // Island overview: camera south of the island, circling a ground point at its centre
    this.camera.position.set(x, 320, z);
    if (this.orbitControls) {
      const gy = this.world ? Math.max(this.world.getHeightAt(0, 0), this.seaLevel()) : 0;
      this.orbitControls.target.set(0, gy, 0);
      this.orbitControls.update();
    }
    this.lookUp.pitch = 0;
  }

  public setWorld(world: ITerrainWorld): void {
    this.world = world;
  }

  public setTarget(x: number, y: number, z: number): void {
    if (this.orbitControls) {
      this.orbitControls.target.set(x, y, z);
    }
  }

  private seaLevel(): number {
    return this.world?.config.seaLevel ?? 0;
  }

  // Look up (as in the Village Generator): keep dragging up at the flattest angle and the view
  // turns up about the camera itself; drag down to come back.
  private lookUp = { pitch: 0, frozen: false, polar: 0, ys: new Map<number, number>() };

  private bindLookUp(): void {
    const dom = this.domElement;
    const MAXLOOK = 1.25;
    const lu = this.lookUp;
    const down = (e: PointerEvent) => lu.ys.set(e.pointerId, e.clientY);
    const end = (e: PointerEvent) => { lu.ys.delete(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!lu.ys.has(e.pointerId)) return;
      const dy = e.clientY - (lu.ys.get(e.pointerId) as number);
      lu.ys.set(e.pointerId, e.clientY);
      const oc = this.orbitControls;
      if (!oc || lu.ys.size !== 1 || !(e.pointerType === 'touch' || (e.buttons & 1))) return;
      if (this.currentMode !== 'orbit') return;
      const a = Math.PI * 2 * dy / dom.clientHeight;
      if (lu.pitch > 0 || (dy < 0 && oc.getPolarAngle() >= oc.maxPolarAngle - 0.004)) {
        lu.pitch = Math.min(MAXLOOK, Math.max(0, lu.pitch - a));
        if (lu.pitch > 0 && !lu.frozen) { lu.frozen = true; lu.polar = oc.getPolarAngle(); }
      }
      if (lu.frozen) {
        if (lu.pitch > 0) { oc.minPolarAngle = oc.maxPolarAngle = lu.polar; }
        else { lu.frozen = false; oc.minPolarAngle = 0; oc.maxPolarAngle = Math.PI * 0.495; }
      }
    };
    dom.addEventListener('pointerdown', down);
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener('pointermove', move);
    this.listeners.lu_down = down;
    this.listeners.lu_end = end;
    this.listeners.lu_move = move;
  }

  /**
   * Main per-frame camera update (same behaviour as the Village Generator):
   * WASD / arrows slide the circled point over the ground (Shift = fast),
   * the point rides the averaged ground height, camera stays above ground.
   */
  public update(deltaTime: number): void {
    const dt = Math.min(deltaTime, 0.1);
    const oc = this.orbitControls;
    if (!oc) return;
    const cam = this.camera;
    const t = oc.target;
    const dist = cam.position.distanceTo(t);

    const f = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
    const r = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (f || r) {
      const dx = t.x - cam.position.x;
      const dz = t.z - cam.position.z;
      const l = Math.hypot(dx, dz) || 1;
      const sp = (0.6 + dist * 0.9) * (this.keys.boost ? 4 : 1) * dt;
      const mx = (dx / l * f - dz / l * r) * sp;
      const mz = (dz / l * f + dx / l * r) * sp;
      t.x += mx; t.z += mz;
      cam.position.x += mx; cam.position.z += mz;
    }

    if (this.world) {
      const sea = this.seaLevel();
      // circled point rides the ground height averaged over a patch, eased slowly
      let g = 0;
      for (let i = 0; i < 9; i++) {
        g += Math.max(this.world.getHeightAt(t.x + ((i % 3) - 1) * 40, t.z + (((i / 3) | 0) - 1) * 40), sea);
      }
      g /= 9;
      const dy = (g - t.y) * (1 - Math.exp(-dt * 1.5));
      t.y += dy;
      cam.position.y += dy;

      oc.update();

      const cg = Math.max(this.world.getHeightAt(cam.position.x, cam.position.z), sea) + 4;
      if (cam.position.y < cg) cam.position.y += (cg - cam.position.y) * (1 - Math.exp(-dt * 8));
    } else {
      oc.update();
    }
    if (this.lookUp.pitch > 0) cam.rotateX(this.lookUp.pitch);
  }

  // --- Telemetry & Query Methods ---

  public getAltitudeASL(): number {
    const seaLevel = this.world?.config.seaLevel ?? 0;
    return this.camera.position.y - seaLevel;
  }

  public getAltitudeAGL(): number {
    if (!this.world) return this.camera.position.y;
    const terrainHeight = this.world.getHeightAt(this.camera.position.x, this.camera.position.z);
    return Math.max(0, this.camera.position.y - terrainHeight);
  }

  public getCurrentSpeed(): number {
    return this.currentVelocity.length();
  }

  public getCoordinates(): { x: number; y: number; z: number } {
    return {
      x: Math.round(this.camera.position.x),
      y: Math.round(this.camera.position.y),
      z: Math.round(this.camera.position.z),
    };
  }

  public setPosition(x: number, y: number, z: number, pitch?: number, yaw?: number): void {
    this.camera.position.set(x, y, z);
    if (this.orbitControls) {
      const forward = new THREE.Vector3(0, 0, -1);
      if (pitch !== undefined || yaw !== undefined) {
        const p = pitch ?? 0;
        const yRot = yaw ?? 0;
        this.camera.quaternion.setFromEuler(new THREE.Euler(p, yRot, 0, 'YXZ'));
        forward.applyQuaternion(this.camera.quaternion);
      } else {
        this.camera.getWorldDirection(forward);
      }
      this.orbitControls.target.copy(this.camera.position).addScaledVector(forward, 400);
      this.orbitControls.update();
    }
    this.currentVelocity.set(0, 0, 0);
    this.targetVelocity.set(0, 0, 0);
  }

  public dispose(): void {
    if (typeof window === 'undefined') return;

    if (this.orbitControls) {
      this.orbitControls.dispose();
    }

    const dom = this.domElement;
    dom.removeEventListener('pointerdown', this.listeners.lu_down as EventListener);
    dom.removeEventListener('pointerup', this.listeners.lu_end as EventListener);
    dom.removeEventListener('pointercancel', this.listeners.lu_end as EventListener);
    dom.removeEventListener('pointermove', this.listeners.lu_move as EventListener);
    window.removeEventListener('keydown', this.listeners.keydown as EventListener);
    window.removeEventListener('keyup', this.listeners.keyup as EventListener);
    this.domElement.removeEventListener('contextmenu', this.listeners.contextmenu as EventListener);
  }
}
