import * as THREE from 'three';
import { TerrainWorld } from './world/world-system';
import { GeometryClipmap } from './terrain/clipmap';
import { createTerrainMaterial } from './rendering/terrain-shader';
import { createWater } from './rendering/water';
import { createSky } from './rendering/sky';
import { FlightControls } from './controls/flight-controls';
import { HUDOverlay } from './ui/hud';
import { PaintFilter } from './rendering/paint-filter';
import { createValleyGrass } from './vegetation/valley-grass';
import { createValleyTrees } from './trees/valley-trees.js';
import { createPaintedCloudMeshes, PaintedClouds } from './clouds/painted-cloud-mesh.js';
import { WorldPresetName, QualityPresetName, WorldParameters } from './types';

class Application {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private container!: HTMLElement;

  private world!: TerrainWorld;
  private terrainMaterial!: ReturnType<typeof createTerrainMaterial>;
  private clipmap!: GeometryClipmap;
  private waterMesh!: ReturnType<typeof createWater>;
  private skyDome!: ReturnType<typeof createSky>;
  private controls!: FlightControls;
  private hud!: HUDOverlay;
  private paint!: PaintFilter;
  private paintedClouds!: PaintedClouds;
  private grass!: ReturnType<typeof createValleyGrass>;
  private trees!: ReturnType<typeof createValleyTrees>;

  private dirLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;

  private sunDirection = new THREE.Vector3(0.58, 0.72, 0.38).normalize();
  private clock = new THREE.Clock();

  constructor() {
    (window as any).app = this;
    this.init();
  }

  private init(): void {
    this.container = document.getElementById('canvas-container') || document.body;

    // 1. WebGL 2 Renderer optimized for 120 FPS on S25 Ultra / 60+ FPS on PC
    this.renderer = new THREE.WebGLRenderer({
      powerPreference: 'high-performance',
      antialias: true,
      stencil: false,
      depth: true,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera (near 1.0, far 45000 to see kilometers of landscape)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1.0, 45000);

    // Painted-valley paint filter over the picture (?paint=0 turns it off)
    this.paint = new PaintFilter(this.renderer, this.camera);

    // 3. World Generator (continuous multiscale rolling landscape)
    this.world = new TerrainWorld({
      preset: 'mixed',
      seed: 1337,
      seaLevel: 0,
      hillHeight: 30,
      valleyDepth: 8,
      mountainStrength: 0.15,
      continentScale: 0.00065,
      islandRadius: 1500, // one small island in open sea (0 = infinite world)
    });

    // 4. Lighting & Sky
    this.ambientLight = new THREE.AmbientLight(0xa6c4f4, 1.03); // only the trees use these two lights (the ground has its own shader): valley-sandbox values
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xfff9e9, 3.1);
    this.dirLight.position.copy(this.sunDirection).multiplyScalar(1000);
    this.scene.add(this.dirLight);

    // Sky Dome
    this.skyDome = createSky({
      radius: 35000,
      sunDirection: this.sunDirection,
      zenithColor: 0x3d8ae6,
      horizonColor: 0xc4e0fb,
      groundHazeColor: 0xa4c8f0,
      cloudDensity: 0,           // the sky dome's flat clouds are off: the painted 3D clouds replace them
    });
    this.scene.add(this.skyDome);

    // Painted 3D clouds from valley-sandbox (built in background workers, drift and billow with the wind)
    this.paintedClouds = createPaintedCloudMeshes(this.scene, { seed: 1, far: 42000, max: 14, workers: 2 });
    this.paintedClouds.setLight(this.sunDirection, new THREE.Color(0xbcd8f6), 0);

    // 5. Custom Terrain Material with pure procedural color, cloud shadows, and Half-Lambert lighting
    this.terrainMaterial = createTerrainMaterial({
      sunDirection: this.sunDirection,
      sunColor: 0xfff6e4,
      sunIntensity: 1.40,
      ambientIntensity: 0.42,
      grassColor: 0x5aab2c,      // Vibrant velvety green
      slopeColor: 0xc8e63b,      // Radiant golden-yellow sunlit slopes
      meadowColor: 0x3d7a22,     // Rich deep valley hollows
      beachColor: 0xdfcc94,      // Warm sandy coastline
      rockColor: 0x858075,       // Pale warm limestone cliffs
      fogColor: 0xbcd8f6,
      fogDensity: 0.00022,
      cloudSpeed: 16.0,
      cloudScale: 0.0011,
      cloudDensity: 0.52,
      // Rich painterly cloud shadows; add ?clouds=0 to the address to switch them off (for checking)
      cloudDarkness: new URLSearchParams(location.search).get('clouds') === '0' ? 0 : 0.68,
    });

    // 6. Geometry Clipmap Terrain (Level 0: 4.0m vertex spacing, 48k triangles total across all 7 rings!)
    this.clipmap = new GeometryClipmap({
      world: this.world,
      material: this.terrainMaterial,
      levels: 7,
      gridSize: 64,
      baseSpacing: 4.0, // Level 0: 4m vertex resolution!
    });
    this.scene.add(this.clipmap.group);

    // 3D grass blades round the camera (valley-sandbox); ?grass=0 turns them off
    this.grass = createValleyGrass(this.scene, this.camera, this.world, this.dirLight, this.terrainMaterial.uniforms as any);

    // Trees from valley-sandbox (grove placement, 5 species x 5 detail levels); ?trees=0 turns them off
    this.trees = createValleyTrees(this.scene, this.camera, this.world, this.dirLight);

    // 7. Water Plane (flat ocean at sea level with turquoise shallows)
    this.waterMesh = createWater({
      seaLevel: 0,
      size: 45000,
      sunDirection: this.sunDirection,
      shallowColor: 0x1fb8d6,
      deepColor: 0x103d72,
    });
    this.scene.add(this.waterMesh);

    // 8. Initial Camera Position over scenic rolling green hills and coastline
    const startX = 0;
    const startZ = 2300;
    this.camera.position.set(startX, 320, startZ);
    this.camera.lookAt(0, 20, 0);

    // 9. Flight Controls
    this.controls = new FlightControls(
      this.camera,
      this.renderer.domElement,
      this.world,
      {
        baseSpeed: 60,
        boostMultiplier: 4.0,
        slowMultiplier: 0.25,
        minGroundClearance: 3.0,
      }
    );

    // 10. HUD Overlay
    const hudContainer = document.getElementById('hud-overlay') || document.body;
    this.hud = new HUDOverlay(hudContainer, {
      onSeedChange: (seed) => this.setSeed(seed),
      onPresetChange: (preset) => this.setPreset(preset),
      onParametersChange: (params) => this.setParameters(params),
      onQualityChange: (quality) => this.setQuality(quality),
      onAltitudeJump: (alt) => this.jumpToAltitude(alt),
      onZoomIn: () => this.controls.zoomIn(),
      onZoomOut: () => this.controls.zoomOut(),
      onResetView: () => this.controls.resetView(),
      onModeChange: (mode) => this.controls.setMode(mode),
    });

    // Hide loader
    const loader = document.getElementById('loader');
    if (loader) loader.classList.add('hidden');

    // 11. Window Listeners
    window.addEventListener('resize', () => this.onWindowResize());

    // 12. Start Render Loop
    this.clock.start();
    requestAnimationFrame((t) => this.animate(t));
  }

  private setSeed(seed: number): void {
    this.world.setSeed(seed);
    this.clipmap.refresh();
    this.clipmap.update(this.camera);
  }

  private setPreset(preset: WorldPresetName): void {
    this.world.setPreset(preset);
    this.clipmap.refresh();
    this.clipmap.update(this.camera);
  }

  private setParameters(params: Partial<WorldParameters>): void {
    this.world.updateParameters(params);
    if (params.seaLevel !== undefined) {
      this.waterMesh.setSeaLevel(params.seaLevel);
      this.terrainMaterial.setSeaLevel(params.seaLevel);
    }
    this.clipmap.refresh();
    this.clipmap.update(this.camera);
  }

  private setQuality(quality: QualityPresetName): void {
    if (quality === 'mobile') {
      this.renderer.setPixelRatio(1.0);
    } else if (quality === 'balanced') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
    }
  }

  private jumpToAltitude(altitude: number): void {
    const groundY = this.world.getHeightAt(this.camera.position.x, this.camera.position.z);
    this.camera.position.y = Math.max(0, groundY) + altitude;
  }

  private onWindowResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private animate(_timestamp: number): void {
    requestAnimationFrame((t) => this.animate(t));

    const dt = Math.min(this.clock.getDelta(), 0.1);

    // 1. Update Flight Controls
    this.controls.update(dt);

    // 2. Update Geometry Clipmap (snaps rings to camera position, 4m step at Level 0)
    this.clipmap.update(this.camera);

    // 3. Update Shaders & Environment
    this.terrainMaterial.update(dt, this.camera, this.sunDirection);
    this.waterMesh.update(dt, this.camera, this.sunDirection);
    this.skyDome.update(dt, this.camera, this.sunDirection);
    this.paintedClouds.update(dt, this.camera, this.renderer, 8);
    this.grass.update();
    this.trees.update();

    // 4. Directional sunlight follows camera horizontally
    this.dirLight.position.x = this.camera.position.x + this.sunDirection.x * 500;
    this.dirLight.position.z = this.camera.position.z + this.sunDirection.z * 500;

    // 5. Render Scene
    this.paint.render(this.scene);

    // 6. Update HUD Stats
    const groundY = this.world.getHeightAt(this.camera.position.x, this.camera.position.z);
    const altitude = Math.max(0, Math.round(this.camera.position.y - groundY));

    this.hud.updateStats({
      fps: 0,
      triangles: this.clipmap.getTotalTriangles(),
      drawCalls: this.renderer.info.render.calls,
      activeChunks: this.clipmap.levels.length,
      altitude,
      coordinates: {
        x: Math.round(this.camera.position.x),
        y: Math.round(this.camera.position.y),
        z: Math.round(this.camera.position.z),
      },
    });
  }
}

// Boot application
window.addEventListener('DOMContentLoaded', () => {
  new Application();
});
