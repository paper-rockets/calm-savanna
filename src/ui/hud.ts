import {
  WorldPresetName,
  WorldParameters,
  QualityPresetName,
  EngineStats,
} from '../types';

export interface HUDCallbacks {
  onSeedChange?: (seed: number) => void;
  onPresetChange?: (preset: WorldPresetName) => void;
  onParametersChange?: (params: Partial<WorldParameters>) => void;
  onQualityChange?: (quality: QualityPresetName) => void;
  onAltitudeJump?: (altitude: number) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetView?: () => void;
  onModeChange?: (mode: 'orbit' | 'map') => void;
}

export class HUDOverlay {
  private container: HTMLElement;
  private rootEl: HTMLElement;
  private statsEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private toggleBtn!: HTMLElement;
  private zoomBarEl!: HTMLElement;

  private isCollapsed = false;
  private callbacks: HUDCallbacks;

  // Cached state
  private currentSeed = 1337;
  private currentPreset: WorldPresetName = 'mixed';
  private currentQuality: QualityPresetName = 'balanced';
  private currentCameraMode: 'orbit' | 'map' = 'orbit';
  private params: WorldParameters = {
    seed: 1337,
    preset: 'mixed',
    seaLevel: 0,
    continentScale: 1.0,
    islandDensity: 0.5,
    hillHeight: 30,
    valleyDepth: 8,
    mountainStrength: 0.15,
    erosionIntensity: 0.5,
    terrainDetail: 1.0,
    vegetationDensity: 0.0,
  };

  // FPS smoothing
  private frameCount = 0;
  private lastFpsUpdate = performance.now();
  private currentFps = 60;

  constructor(container?: HTMLElement, callbacks: HUDCallbacks = {}) {
    if (typeof document === 'undefined') {
      this.container = {} as HTMLElement;
      this.rootEl = {} as HTMLElement;
      this.callbacks = callbacks;
      return;
    }
    this.container = container || document.body;
    this.callbacks = callbacks;
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'gemini-terrain-hud';
    this.initStyles();
    this.buildDOM();
    this.container.appendChild(this.rootEl);
  }

  private initStyles() {
    if (document.getElementById('gemini-terrain-hud-styles')) return;

    const style = document.createElement('style');
    style.id = 'gemini-terrain-hud-styles';
    style.textContent = `
      #gemini-terrain-hud {
        position: fixed;
        top: 14px;
        left: 14px;
        z-index: 9999;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 13px;
        color: #f1f5f9;
        pointer-events: none;
        user-select: none;
      }
      .gth-interactive {
        pointer-events: auto;
      }
      .gth-panel {
        background: rgba(15, 23, 42, 0.88);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 12px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4);
        padding: 14px 16px;
        width: 320px;
        max-height: calc(100vh - 40px);
        overflow-y: auto;
        transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease;
      }
      .gth-panel.collapsed {
        display: none;
      }
      .gth-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        padding-bottom: 8px;
      }
      .gth-title {
        font-weight: 700;
        font-size: 14px;
        letter-spacing: 0.5px;
        color: #38bdf8;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .gth-btn {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 6px;
        color: #e2e8f0;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gth-btn:hover {
        background: rgba(255, 255, 255, 0.18);
        border-color: rgba(255, 255, 255, 0.3);
      }
      .gth-btn.active {
        background: #0284c7;
        border-color: #38bdf8;
        color: #ffffff;
      }
      .gth-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        gap: 8px;
      }
      .gth-label {
        font-size: 12px;
        color: #94a3b8;
        font-weight: 500;
      }
      .gth-value {
        font-family: monospace;
        font-size: 12px;
        color: #f8fafc;
      }
      .gth-input {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 6px;
        color: #ffffff;
        padding: 4px 8px;
        font-family: monospace;
        font-size: 12px;
        width: 100px;
      }
      .gth-input:focus {
        outline: none;
        border-color: #38bdf8;
      }
      .gth-slider-container {
        margin-bottom: 10px;
      }
      .gth-slider-row {
        display: flex;
        justify-content: space-between;
        margin-bottom: 3px;
      }
      .gth-slider {
        width: 100%;
        accent-color: #38bdf8;
        cursor: pointer;
        height: 4px;
        border-radius: 2px;
        background: rgba(255, 255, 255, 0.2);
      }
      .gth-btn-group {
        display: flex;
        gap: 4px;
      }
      .gth-stats-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(15, 23, 42, 0.82);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 8px;
        padding: 6px 12px;
        margin-bottom: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      }
      .gth-stat-item {
        display: flex;
        flex-direction: column;
      }
      .gth-stat-label {
        font-size: 9px;
        text-transform: uppercase;
        color: #64748b;
        letter-spacing: 0.5px;
        font-weight: 700;
      }
      .gth-stat-val {
        font-family: monospace;
        font-size: 12px;
        font-weight: 700;
        color: #38bdf8;
      }
      .gth-alt-jumps {
        display: flex;
        gap: 4px;
        margin-top: 6px;
        margin-bottom: 10px;
      }
      .gth-alt-jumps button {
        flex: 1;
      }
      .gth-controls-hint {
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 11px;
        color: #64748b;
        line-height: 1.4;
      }
      .gth-controls-hint kbd {
        background: rgba(255, 255, 255, 0.15);
        color: #cbd5e1;
        padding: 1px 4px;
        border-radius: 3px;
        font-family: monospace;
      }
      .gth-zoom-bar {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: rgba(15, 23, 42, 0.85);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 12px;
        padding: 6px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
      }
      .gth-zoom-btn {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.15);
        color: #ffffff;
        font-size: 22px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }
      .gth-zoom-btn:hover {
        background: rgba(255, 255, 255, 0.22);
        border-color: rgba(255, 255, 255, 0.4);
        transform: scale(1.05);
      }
      .gth-zoom-btn:active {
        transform: scale(0.95);
        background: #0284c7;
      }
    `;
    document.head.appendChild(style);
  }

  private buildDOM() {
    // 1. Stats Bar (always visible or compact)
    this.statsEl = document.createElement('div');
    this.statsEl.className = 'gth-stats-pill gth-interactive';
    this.statsEl.innerHTML = `
      <div class="gth-stat-item">
        <span class="gth-stat-label">FPS</span>
        <span class="gth-stat-val" id="gth-val-fps">60</span>
      </div>
      <div class="gth-stat-item">
        <span class="gth-stat-label">Triangles</span>
        <span class="gth-stat-val" id="gth-val-tris">0k</span>
      </div>
      <div class="gth-stat-item">
        <span class="gth-stat-label">Altitude</span>
        <span class="gth-stat-val" id="gth-val-alt">150m</span>
      </div>
      <button class="gth-btn" id="gth-toggle-btn" style="margin-left:auto;">⚙️ Menu</button>
    `;
    this.rootEl.appendChild(this.statsEl);

    this.toggleBtn = this.statsEl.querySelector('#gth-toggle-btn') as HTMLElement;
    this.toggleBtn.onclick = () => this.toggleCollapse();

    // 2. Main Collapsible Panel
    this.panelEl = document.createElement('div');
    this.panelEl.className = 'gth-panel gth-interactive';
    this.panelEl.innerHTML = `
      <div class="gth-header">
        <div class="gth-title">
          <span>🌄</span> Gemini Infinite Terrain
        </div>
        <button class="gth-btn" id="gth-close-btn">✕</button>
      </div>

      <!-- Seed Control -->
      <div class="gth-row">
        <span class="gth-label">World Seed</span>
        <div style="display:flex; gap:4px;">
          <input type="number" id="gth-seed-input" class="gth-input" value="${this.currentSeed}">
          <button class="gth-btn" id="gth-rand-seed-btn" title="Random Seed">🎲</button>
        </div>
      </div>

      <!-- Presets -->
      <div class="gth-row" style="margin-top:6px;">
        <span class="gth-label">Preset</span>
        <div class="gth-btn-group" id="gth-presets-group">
          <button class="gth-btn ${this.currentPreset === 'archipelago' ? 'active' : ''}" data-preset="archipelago">Islands</button>
          <button class="gth-btn ${this.currentPreset === 'mixed' ? 'active' : ''}" data-preset="mixed">Mixed</button>
          <button class="gth-btn ${this.currentPreset === 'mainland' ? 'active' : ''}" data-preset="mainland">Mainland</button>
        </div>
      </div>

      <!-- Quality Settings -->
      <div class="gth-row" style="margin-top:6px;">
        <span class="gth-label">Quality</span>
        <div class="gth-btn-group" id="gth-quality-group">
          <button class="gth-btn ${this.currentQuality === 'mobile' ? 'active' : ''}" data-quality="mobile">Mobile</button>
          <button class="gth-btn ${this.currentQuality === 'balanced' ? 'active' : ''}" data-quality="balanced">Balanced</button>
          <button class="gth-btn ${this.currentQuality === 'high' ? 'active' : ''}" data-quality="high">High</button>
        </div>
      </div>

      <!-- Camera Navigation Mode -->
      <div class="gth-row" style="margin-top:6px;">
        <span class="gth-label">Controls</span>
        <div class="gth-btn-group" id="gth-camera-mode-group">
          <button class="gth-btn ${this.currentCameraMode === 'orbit' ? 'active' : ''}" data-mode="orbit">Orbit (Look)</button>
          <button class="gth-btn ${this.currentCameraMode === 'map' ? 'active' : ''}" data-mode="map">Pan (Drag)</button>
        </div>
      </div>

      <!-- Altitude Quick Jumps -->
      <div style="margin-top:10px;">
        <span class="gth-label">Aerial Observation Jumps</span>
        <div class="gth-alt-jumps">
          <button class="gth-btn" data-jump="50">50m</button>
          <button class="gth-btn" data-jump="300">300m</button>
          <button class="gth-btn" data-jump="1000">1 km</button>
          <button class="gth-btn" data-jump="3000">3 km</button>
        </div>
      </div>

      <div style="border-top: 1px solid rgba(255,255,255,0.08); margin: 8px 0;"></div>

      <!-- Relief Sliders -->
      <div class="gth-slider-container">
        <div class="gth-slider-row">
          <span class="gth-label">Hill Height</span>
          <span class="gth-value" id="val-hill">${this.params.hillHeight}m</span>
        </div>
        <input type="range" class="gth-slider" id="slider-hill" min="10" max="180" value="${this.params.hillHeight}">
      </div>

      <div class="gth-slider-container">
        <div class="gth-slider-row">
          <span class="gth-label">Valley Depth</span>
          <span class="gth-value" id="val-valley">${this.params.valleyDepth}m</span>
        </div>
        <input type="range" class="gth-slider" id="slider-valley" min="5" max="90" value="${this.params.valleyDepth}">
      </div>

      <div class="gth-slider-container">
        <div class="gth-slider-row">
          <span class="gth-label">Mountain Strength</span>
          <span class="gth-value" id="val-mountain">${Math.round(this.params.mountainStrength * 100)}%</span>
        </div>
        <input type="range" class="gth-slider" id="slider-mountain" min="0" max="150" value="${this.params.mountainStrength * 100}">
      </div>

      <div class="gth-slider-container">
        <div class="gth-slider-row">
          <span class="gth-label">Vegetation Density</span>
          <span class="gth-value" id="val-veg">${Math.round(this.params.vegetationDensity * 100)}%</span>
        </div>
        <input type="range" class="gth-slider" id="slider-veg" min="0" max="200" value="${this.params.vegetationDensity * 100}">
      </div>

      <!-- Navigation & Camera Controls Cheat Sheet -->
      <div class="gth-controls-hint">
        <div><kbd>Scroll Wheel</kbd> / <kbd>Pinch</kbd> Zoom In &amp; Out</div>
        <div><kbd>Left Drag</kbd> Rotate &amp; Look &nbsp; <kbd>Right Drag</kbd> Pan Ground</div>
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Glide &nbsp; <kbd>Space</kbd>/<kbd>Q</kbd> Up/Down</div>
        <div><kbd>+</kbd> / <kbd>−</kbd> Zoom Keys &nbsp; <kbd>Shift</kbd> 3x Boost</div>
      </div>
    `;

    this.rootEl.appendChild(this.panelEl);

    // 3. Floating Quick Zoom & Reset Controls Bar (bottom-right)
    this.zoomBarEl = document.createElement('div');
    this.zoomBarEl.className = 'gth-zoom-bar gth-interactive';
    this.zoomBarEl.innerHTML = `
      <button class="gth-zoom-btn" id="gth-zoom-in-btn" title="Zoom In (+)">+</button>
      <button class="gth-zoom-btn" id="gth-zoom-out-btn" title="Zoom Out (−)">−</button>
      <button class="gth-zoom-btn" id="gth-reset-view-btn" title="Reset Scenic View" style="font-size:16px;">🏠</button>
    `;
    this.rootEl.appendChild(this.zoomBarEl);

    const zoomInBtn = this.zoomBarEl.querySelector('#gth-zoom-in-btn') as HTMLElement;
    zoomInBtn.onclick = () => this.callbacks.onZoomIn?.();

    const zoomOutBtn = this.zoomBarEl.querySelector('#gth-zoom-out-btn') as HTMLElement;
    zoomOutBtn.onclick = () => this.callbacks.onZoomOut?.();

    const resetViewBtn = this.zoomBarEl.querySelector('#gth-reset-view-btn') as HTMLElement;
    resetViewBtn.onclick = () => this.callbacks.onResetView?.();

    // Wire listeners
    const closeBtn = this.panelEl.querySelector('#gth-close-btn') as HTMLElement;
    closeBtn.onclick = () => this.toggleCollapse();

    const seedInput = this.panelEl.querySelector('#gth-seed-input') as HTMLInputElement;
    seedInput.onchange = () => {
      const val = parseInt(seedInput.value, 10);
      if (!isNaN(val)) {
        this.currentSeed = val;
        this.callbacks.onSeedChange?.(val);
      }
    };

    const randBtn = this.panelEl.querySelector('#gth-rand-seed-btn') as HTMLElement;
    randBtn.onclick = () => {
      const newSeed = Math.floor(Math.random() * 999999);
      seedInput.value = newSeed.toString();
      this.currentSeed = newSeed;
      this.callbacks.onSeedChange?.(newSeed);
    };

    // Presets buttons
    const presetBtns = this.panelEl.querySelectorAll('#gth-presets-group button');
    presetBtns.forEach((btn) => {
      (btn as HTMLElement).onclick = (e) => {
        presetBtns.forEach((b) => b.classList.remove('active'));
        const target = e.currentTarget as HTMLElement;
        target.classList.add('active');
        const preset = target.dataset.preset as WorldPresetName;
        this.currentPreset = preset;
        this.callbacks.onPresetChange?.(preset);
      };
    });

    // Quality buttons
    const qualityBtns = this.panelEl.querySelectorAll('#gth-quality-group button');
    qualityBtns.forEach((btn) => {
      (btn as HTMLElement).onclick = (e) => {
        qualityBtns.forEach((b) => b.classList.remove('active'));
        const target = e.currentTarget as HTMLElement;
        target.classList.add('active');
        const qual = target.dataset.quality as QualityPresetName;
        this.currentQuality = qual;
        this.callbacks.onQualityChange?.(qual);
      };
    });

    // Camera mode buttons
    const modeBtns = this.panelEl.querySelectorAll('#gth-camera-mode-group button');
    modeBtns.forEach((btn) => {
      (btn as HTMLElement).onclick = (e) => {
        modeBtns.forEach((b) => b.classList.remove('active'));
        const target = e.currentTarget as HTMLElement;
        target.classList.add('active');
        const mode = target.dataset.mode as 'orbit' | 'map';
        this.currentCameraMode = mode;
        this.callbacks.onModeChange?.(mode);
      };
    });

    // Altitude jump buttons
    const jumpBtns = this.panelEl.querySelectorAll('[data-jump]');
    jumpBtns.forEach((btn) => {
      (btn as HTMLElement).onclick = (e) => {
        const alt = parseFloat((e.currentTarget as HTMLElement).dataset.jump || '150');
        this.callbacks.onAltitudeJump?.(alt);
      };
    });

    // Sliders
    const wireSlider = (id: string, valId: string, unit: string, mult: number, key: keyof WorldParameters) => {
      const slider = this.panelEl.querySelector(`#${id}`) as HTMLInputElement;
      const valEl = this.panelEl.querySelector(`#${valId}`) as HTMLElement;
      slider.oninput = () => {
        const numeric = parseFloat(slider.value) * mult;
        valEl.textContent = `${Math.round(parseFloat(slider.value))}${unit}`;
        this.params[key] = numeric as never;
        this.callbacks.onParametersChange?.({ [key]: numeric });
      };
    };

    wireSlider('slider-hill', 'val-hill', 'm', 1.0, 'hillHeight');
    wireSlider('slider-valley', 'val-valley', 'm', 1.0, 'valleyDepth');
    wireSlider('slider-mountain', 'val-mountain', '%', 0.01, 'mountainStrength');
    wireSlider('slider-veg', 'val-veg', '%', 0.01, 'vegetationDensity');
  }

  public toggleCollapse() {
    this.isCollapsed = !this.isCollapsed;
    if (this.isCollapsed) {
      this.panelEl.classList.add('collapsed');
      this.toggleBtn.textContent = '⚙️ Expand';
    } else {
      this.panelEl.classList.remove('collapsed');
      this.toggleBtn.textContent = '⚙️ Close';
    }
  }

  public setParameters(params: Partial<WorldParameters>) {
    Object.assign(this.params, params);
  }

  /**
   * Updates live engine stats: FPS, triangle counts, altitude, etc.
   */
  public updateStats(stats: EngineStats): void {
    if (!this.statsEl) return;
    // Smoothed FPS
    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsUpdate >= 400) {
      this.currentFps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = now;

      const fpsEl = this.statsEl.querySelector('#gth-val-fps') as HTMLElement;
      if (fpsEl) {
        fpsEl.textContent = `${this.currentFps}`;
        if (this.currentFps >= 100) {
          fpsEl.style.color = '#34d399'; // Emerald for 120 FPS
        } else if (this.currentFps >= 50) {
          fpsEl.style.color = '#38bdf8'; // Blue for 60 FPS
        } else if (this.currentFps >= 30) {
          fpsEl.style.color = '#fbbf24'; // Amber
        } else {
          fpsEl.style.color = '#f87171'; // Red
        }
      }
    }

    const trisEl = this.statsEl.querySelector('#gth-val-tris');
    if (trisEl) {
      const tris = stats.triangles;
      trisEl.textContent = tris >= 1000000 ? `${(tris / 1000000).toFixed(1)}M` : `${Math.round(tris / 1000)}k`;
    }

    const altEl = this.statsEl.querySelector('#gth-val-alt');
    if (altEl) {
      const alt = Math.round(stats.altitude);
      altEl.textContent = alt >= 1000 ? `${(alt / 1000).toFixed(1)}km` : `${alt}m`;
    }
  }

  public dispose() {
    this.rootEl?.remove?.();
  }
}
