// Exact original editor controls; adds snapshot/load methods for the village JSON controls.
// Toon appearance controls are folders inside the one V3-style studio panel (?editor opens them).
//   - Colours edit the scene preset; the wave profile can use Storm waves with any weather.
//   - Rolling swell edits the selected wave preset.
//   - Everything else (open sea, waves, foam, splash) is one set for all presets.
// Saved on this device (localStorage); Reset = back to the original.
import { TOON_PRESETS } from './vendor/toon/js/toon-presets.js';

const KEY = 'swtoon-editor-v2';
// open sea strengths: key, shader uniform, name in the panel (1 = the built-in look)
const SEA = [
  ['bands', 'uBands', 'Wave colour bands'],
  ['bigShapes', 'uBigShapes', 'Large colour patches'],
  ['farVariation', 'uFarVariation', 'Colour variation from above'],
  ['seaNet', 'uSeaNet', 'Light patterns at sea'],
  ['caps', 'uCaps', 'Foam on wave tops'],
  ['patches', 'uPatches', 'Drifting foam'],
];
const COLOURS = [
  ['tShallow', 'Shallow water'], ['tMid', 'Turquoise'], ['tDeep', 'Deep sea'], ['tFar', 'Far sea'],
  ['tCrest', 'Wave tops'], ['sand', 'Sand'], ['grass', 'Grass'],
];
const ORIGINAL = structuredClone(TOON_PRESETS);

export function createToonEditor({ tu, ocean, splash, S, refresh, syncUI = () => {}, gui: panel, sections }) {
  const DEF = { ...Object.fromEntries(SEA.map(([k]) => [k, 1])), waveProfile: 'preset', height: 1, speed: 0.6, chop: ocean.shape.chop, splash: 1, shallowSheen: 0.35, foamTint: '#ffffff' };
  let saved = { E: {}, presets: {} };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  const E = { ...DEF, ...saved.E };
  const waveURL = new URLSearchParams(location.search).get('waves');
  if (waveURL === 'storm' || waveURL === 'preset') E.waveProfile = waveURL;
  if (!['preset', 'storm'].includes(E.waveProfile)) E.waveProfile = 'preset';
  const waveKey = () => E.waveProfile === 'storm' ? 'storm' : S.preset;
  const wavePreset = () => TOON_PRESETS[waveKey()];
  for (const [k, edits] of Object.entries(saved.presets)) if (TOON_PRESETS[k]) Object.assign(TOON_PRESETS[k], edits);
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  // runs at the end of the page's refresh(), on top of the preset
  function apply() {
    for (const [k, uni] of SEA) tu[uni].value = E[k];
    tu.uFoamTint.value.set(E.foamTint);
    tu.uShallowSheen.value = E.shallowSheen;
    ocean.shape.scale = (wavePreset().height ?? 1)*E.height;   // wave height (also the floating ship)
    ocean.shape.chop = E.chop;
    splash.uStrength.value = E.splash;
  }

  const setE = (k, v) => { E[k] = v; saved.E[k] = v; store(); refresh(); };

  const P = { ...Object.fromEntries(COLOURS.map(([k]) => [k, TOON_PRESETS[S.preset][k]])), swell: wavePreset().swell ?? 0 };
  const fCol = sections.colours;
  for (const [k, name] of COLOURS) fCol.addColor(P, k).name(name).onChange(v => {
    TOON_PRESETS[S.preset][k] = v; (saved.presets[S.preset] ??= {})[k] = v; store(); refresh();
  });
  const foam = fCol.addColor(E, 'foamTint').name('Foam').onChange(v => setE('foamTint', v));
  foam.domElement.title = 'Foam colour applies to all scene presets.';

  const fWaves = sections.waveTuning;
  function chooseWaves(profile) {
    E.waveProfile = profile; saved.E.waveProfile = profile;
    const p = wavePreset(); S.wind = p.wind; S.peak = p.peak;
    syncPreset(); store(); refresh(); syncUI();
  }
  fWaves.add(E, 'waveProfile', { 'Scene preset': 'preset', 'Storm waves': 'storm' })
    .name('Wave profile').onChange(chooseWaves);
  function setSwell(v) {
    wavePreset().swell = v; (saved.presets[waveKey()] ??= {}).swell = v;
    P.swell = v; store(); refresh();
  }
  fWaves.add(E, 'speed', 0.1, 2, 0.05).name('Speed multiplier').onChange(v => setE('speed', v));
  fWaves.add(E, 'height', 0.2, 3, 0.05).name('Height multiplier').onChange(v => setE('height', v));
  fWaves.add(E, 'chop', 0, 2.5, 0.05).name('Crest sharpness').onChange(v => setE('chop', v));
  fWaves.add(S, 'soft', 0, 1, 0.01).name('Wave softness').onChange(refresh);

  const fSurface = sections.surface;
  fSurface.add(E, 'shallowSheen', 0, 1, 0.05).name('Sky & sun reflection').onChange(v => setE('shallowSheen', v));
  for (const [k, , name] of SEA) fSurface.add(E, k, 0, k === 'farVariation' ? 2 : 3, 0.05).name(name).onChange(v => setE(k, v));

  sections.boat.add(E, 'splash', 0, 3, 0.05).name('Splash strength').onChange(v => setE('splash', v));
  sections.boat.domElement.querySelector('.children').append(sections.boatNotice);

  panel.add({ reset() {
    const key = S.preset, original = ORIGINAL[key];
    if (!confirm('Reset ' + original.label + ' to its original settings?')) return;
    Object.assign(TOON_PRESETS[key], structuredClone(original));
    delete saved.presets[key]; store();
    const p = TOON_PRESETS[key], waves = wavePreset();
    Object.assign(S, { hour: p.hour, wind: waves.wind, peak: waves.peak, clouds: p.clouds, rain: p.rain });
    syncPreset(); refresh(); syncUI();
  } }, 'reset').name('Reset current preset');

  function syncPreset() {
    const p = TOON_PRESETS[S.preset];
    for (const [k] of COLOURS) P[k] = p[k];
    P.swell = wavePreset().swell ?? 0;
    panel.controllersRecursive().forEach(c => c.updateDisplay());
  }
  syncPreset();
  panel.close();
  return { gui: panel, apply, syncPreset, setSwell, get wavePreset() { return wavePreset(); }, get waveSpeed() { return E.speed; }, snapshot() { return structuredClone({E,presets:saved.presets}); }, load(data) { Object.assign(E,DEF,data.E); saved={E:{...E},presets:structuredClone(data.presets||{})}; for(const [key,preset]of Object.entries(ORIGINAL)) Object.assign(TOON_PRESETS[key],structuredClone(preset),saved.presets[key]||{}); store();syncPreset();refresh();syncUI(); } };
}



