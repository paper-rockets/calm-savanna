const $ = id => document.getElementById(id);

function labeledButton(id, label) {
  const button = $(id);
  button.append(document.createTextNode(label));
  return button;
}

function actions(parent, ...elements) {
  const row = document.createElement('div');
  row.className = 'savanna-actions';
  row.append(...elements);
  parent.prepend(row);
}

function action(gui, name, run) {
  return gui.add({ run }, 'run').name(name).$button;
}

function buttonToggle(gui, id, label) {
  const button = $(id);
  const state = {
    get enabled() { return button.getAttribute('aria-pressed') === 'true'; },
    set enabled(value) { if (value !== this.enabled) button.click(); },
  };
  gui.add(state, 'enabled').name(label).listen();
}

export function setupSavannaMenu(root, guis, { closeSettings, chooseTime, setupViewingMode }) {
  document.body.classList.add('painted-savanna-menu');
  const cog = $('settings-button');
  cog.title = 'Settings';
  cog.setAttribute('aria-label', 'Settings');
  cog.setAttribute('aria-controls', 'editor-panel');
  document.body.append($('top-fps'), cog);
  root.querySelector('.editor-heading h1').textContent = 'Settings';
  root.setAttribute('aria-label', 'Settings');

  for (const tab of ['clouds', 'life', 'debug']) {
    root.querySelector(`[data-tab="${tab}"]`).hidden = true;
  }
  const tabs = root.querySelector('.editor-tabs');
  const sceneTab = tabs.querySelector('[data-tab="sky"]');
  sceneTab.textContent = 'Scene';
  tabs.append(sceneTab, tabs.querySelector('[data-tab="flight"]'), tabs.querySelector('[data-tab="world"]'));
  $('editor-search').hidden = true;
  root.querySelector('.editor-footer').hidden = true;
  const files = guis.world.addFolder('Settings files').close();
  action(files, 'Export settings', () => $('editor-export').click());
  action(files, 'Import settings', () => $('editor-import-button').click());
  $('msg').setAttribute('role', 'status');
  document.body.append($('msg'));

  const timeChoices = document.createElement('div');
  timeChoices.className = 'savanna-time-choices';
  timeChoices.setAttribute('role', 'group');
  timeChoices.setAttribute('aria-label', 'Time of day');
  const timeButtons = {};
  for (const option of document.querySelectorAll('#time-of-day [data-time-of-day]')) {
    const preset = option.dataset.timeOfDay;
    const label = option.getAttribute('aria-label');
    const controller = guis.sky.add({ choose: () => chooseTime(preset) }, 'choose').name(label);
    const button = controller.$button;
    button.id = 'savanna-time-' + preset;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');
    button.title = label;
    button.prepend(option.querySelector('svg').cloneNode(true));
    timeChoices.append(controller.domElement);
    timeButtons[preset] = button;
  }
  guis.sky.$children.prepend(timeChoices);
  // opens one of the side panels (soft-focus-panel.js, debug-panel.js, tree-debug.js, savanna-grass-panel.js)
  const panelButton = (gui, id, name) => {
    const button = action(gui, name, () => {
      const launcher = $(id + 'Btn');
      if (!launcher || launcher.hidden) return;
      closeSettings(false);
      if ($(id + 'Panel').hidden) launcher.click();
      $(id + 'Panel').querySelector('button[data-a="close"]')?.focus();
    });
    button.setAttribute('aria-controls', id + 'Panel');
    return button;
  };
  // Soft focus on the main Scene page, right under the time of day (owner 2026-11-21: "just add to main page")
  const softFocusRow = panelButton(guis.sky, 'sf', 'Soft focus (depth of field)').closest('.controller');
  timeChoices.after(softFocusRow);
  // Camera style (owner 2026-12-03: four picked from camera-lab.html; main.js CAMERA_STYLES)
  if (window.CAMERA_STYLES) {
    const camState = { style: window.getCameraStyle() };
    const names = Object.fromEntries(Object.entries(window.CAMERA_STYLES).map(([k, v]) => [v.name, k]));
    const camRow = guis.sky.add(camState, 'style', names).name('Camera').onChange(k => window.setCameraStyle(k)).domElement;
    softFocusRow.after(camRow);
  }
  // Tall grass editor on the main Scene page too, under Soft focus (owner 2026-11-22: 'add grass editor to main menu, for
  // faster access'); moved here from Tools, so there is one button for it, not two
  if (new URLSearchParams(location.search).get('tallgrass') !== '0') softFocusRow.after(panelButton(guis.sky, 'sg', 'Tall grass editor').closest('.controller'));
  setupViewingMode(guis.sky);
  const life = guis.sky.addFolder('Music and wildlife').close();
  buttonToggle(life, 'top-music-btn', 'Music');
  buttonToggle(life, 'top-animals-btn', 'Wildlife');
  action(life, 'Animal sandbox', () => window.open('animal-sandbox.html', '_blank', 'noopener'));
  const tools = guis.sky.addFolder('Tools').close();
  for (const [id, name] of [['db', 'Debug'], ['td', 'Trees']]) {
    if (id === 'sg' && new URLSearchParams(location.search).get('tallgrass') === '0') continue;
    panelButton(tools, id, name);
  }

  // Reset the look (owner 2026-12-02: 'Yes, add reset'): this browser's saved settings override the game's own sunset and
  // night. Reset puts them aside as a backup and reloads with none; Undo puts them back. The first backup is kept until
  // Undo, so a second reset cannot overwrite it. Tall grass editor sets are included (they hold tree Softness).
  const LOOK_KEYS = ['vg.v3.editor', 'savannaTallGrass', 'savannaTallGrass.dusk', 'savannaTallGrass.night'];
  const BACKUP = 'vg.v3.beforeReset';
  action(tools, 'Reset all settings', () => {
    try {
      if (!localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, JSON.stringify(LOOK_KEYS.map(key => [key, localStorage.getItem(key)])));
      for (const key of LOOK_KEYS) localStorage.removeItem(key);
    } catch { $('msg').textContent = 'Could not reset the settings on this device.'; return; }
    location.reload();
  });
  if (localStorage.getItem(BACKUP)) action(tools, 'Undo reset', () => {
    try {
      for (const [key, value] of JSON.parse(localStorage.getItem(BACKUP))) {
        if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
      }
      localStorage.removeItem(BACKUP);
    } catch { $('msg').textContent = 'Could not bring the old settings back.'; return; }
    location.reload();
  });

  const flight = $('flight-pane');
  const model = $('top-model-select');
  const fly = labeledButton('top-flight-btn', 'Flight');
  actions(flight, fly, labeledButton('top-pause-btn', 'Pause'), labeledButton('top-land-btn', 'Land'));
  actions(flight, model, $('flight-hud'), $('touch-controls'));

  const world = $('world-pane');
  const satellite = labeledButton('top-satellite-btn', 'Satellite view');
  satellite.addEventListener('click', () => closeSettings());
  const overview = $('btnMap');
  overview.addEventListener('click', () => closeSettings());
  actions(world, $('map-toggle-btn'), satellite, overview);
  labeledButton('map-toggle-btn', 'World map');
  $('map-toggle-btn').setAttribute('aria-controls', 'world-map');
  const map = $('world-map');
  const terrain = world.querySelector('.panel');
  world.insertBefore(map, terrain);
  world.insertBefore(guis.world.domElement, terrain);
  $('map-canvas').addEventListener('click', () => {
    if ($('map-canvas').getAttribute('aria-busy') === 'false') queueMicrotask(closeSettings);
  });
  for (const id of ['wStyle', 'forestAmount', 'fieldsAmount', 'riversEnabled']) {
    $(id).closest('.row').hidden = true;
  }
  $('tmode').parentElement.hidden = true;
  $('fullSizeRow').hidden = true;
  for (const id of ['dist', 'vPlace', 'vListHeader', 'saveZip']) {
    $(id).closest('.card').hidden = true;
  }
  $('info').hidden = true;
  terrain.querySelector('.help').hidden = true;
  world.querySelector('.card-title').textContent = 'Terrain';
  $('waterEditorBtn').addEventListener('click', () => closeSettings(false));
  return timeButtons;
}
