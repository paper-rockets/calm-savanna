// Colour grade: the "vibe" editor. Global hue / saturation / contrast / warmth / tint, tinted shadows and highlights,
// and a hue + saturation edit for each of six colour bands (reds ... magentas), drawn in the screen pass (atmosphere-post.js).
export const BANDS = ['Reds', 'Oranges and yellows', 'Greens', 'Cyans and teals', 'Blues', 'Purples and pinks'];

export const GRADE_DEFAULTS = (() => {
  const d = { gradeLook: 'off', gradeMix: 1, gradeExposure: 0, gradeContrast: 1, gradeSaturation: 1, gradeHue: 0, gradeWarmth: 0, gradeTint: 0,
    gradeShadowColor: '#808080', gradeShadowAmt: 0, gradeHighColor: '#808080', gradeHighAmt: 0 };
  BANDS.forEach((_, i) => { d['gradeHue' + i] = 0; d['gradeSat' + i] = 0; });
  return d;
})();

// looks read from the reference pictures: deep blue sky, strong teal water, warm terracotta and cream walls
export const GRADE_LOOKS = {
  mediterranean: { gradeSaturation: 1.05, gradeContrast: 1.06, gradeWarmth: .08, gradeShadowColor: '#4a6a90', gradeShadowAmt: .35, gradeHighColor: '#fff0d8', gradeHighAmt: .3,
    gradeSat0: .1, gradeSat1: .0, gradeHue2: -14, gradeSat2: -.05, gradeHue3: -8, gradeSat3: .35, gradeSat4: .3, gradeHue4: -4 },
  postcard: { gradeSaturation: 1.15, gradeContrast: 1.04, gradeWarmth: .05, gradeExposure: .08, gradeShadowColor: '#6a86b8', gradeShadowAmt: .25, gradeHighColor: '#fff4e0', gradeHighAmt: .25,
    gradeSat1: .15, gradeSat3: .3, gradeSat4: .35, gradeHue4: -6, gradeSat2: .1, gradeHue2: -8 },
  goldenHour: { gradeSaturation: 1.08, gradeContrast: 1.1, gradeWarmth: .3, gradeExposure: -.05, gradeShadowColor: '#5a5a96', gradeShadowAmt: .3, gradeHighColor: '#ffd9a0', gradeHighAmt: .4,
    gradeSat0: .15, gradeSat1: .2, gradeHue2: -18, gradeSat4: .1 },
  softMist: { gradeSaturation: .85, gradeContrast: .92, gradeWarmth: -.05, gradeExposure: .1, gradeShadowColor: '#8aa0c0', gradeShadowAmt: .35, gradeHighColor: '#f4f0ff', gradeHighAmt: .2 },
  vividToy: { gradeSaturation: 1.3, gradeContrast: 1.08, gradeSat2: .15, gradeSat3: .2, gradeSat4: .2, gradeSat1: .1 },
};
const LOOK_NAMES = { 'Off (as is)': 'off', 'Mediterranean': 'mediterranean', 'Sunny postcard': 'postcard', 'Golden hour': 'goldenHour', 'Soft mist': 'softMist', 'Vivid toy': 'vividToy', 'Custom': 'custom' };

export const gradeActive = p => Object.keys(GRADE_DEFAULTS).some(k => k !== 'gradeLook' && k !== 'gradeMix' && p[k] !== GRADE_DEFAULTS[k]) && p.gradeMix > .001;

// overallParent (optional): put the overall sliders (brightness, contrast, saturation, hue, warmth, tint) there as a folder
// called 'Picture' instead of inside this folder. Savanna 2 passes its main Scene page (owner 2026-11-22: 'add overall
// contrast brightness hue saturation etc to main menu'); the sliders exist once, they are only placed elsewhere.
export function buildGradeGUI(parent, p, { color, apply, refresh, save }, overallParent = null) {
  const f = parent.addFolder('Colour grade (vibe)');
  const touch = () => { p.gradeLook = 'custom'; apply(); refresh(); save(); };
  f.add(p, 'gradeLook', LOOK_NAMES).name('Look').onChange(v => {
    if (v !== 'custom') Object.assign(p, GRADE_DEFAULTS, GRADE_LOOKS[v] || {}, { gradeLook: v, gradeMix: p.gradeMix });
    apply(); refresh(); save();
  });
  f.add(p, 'gradeMix', 0, 1, .01).name('Look strength').onChange(() => { apply(); save(); });
  const g = overallParent ? overallParent.addFolder('Picture') : f.addFolder('Overall');
  for (const [k, l, a, b, s] of [['gradeExposure', 'Brightness (stops)', -1, 1, .01], ['gradeContrast', 'Contrast', .7, 1.4, .01], ['gradeSaturation', 'Saturation', 0, 1.8, .01],
    ['gradeHue', 'Hue shift (degrees)', -180, 180, 1], ['gradeWarmth', 'Warmth (cool to warm)', -1, 1, .01], ['gradeTint', 'Tint (green to pink)', -1, 1, .01]]) g.add(p, k, a, b, s).name(l).onChange(touch);
  const t = f.addFolder('Shadow and highlight colour');
  t.addColor(p, 'gradeShadowColor').name('Shadow colour').onChange(touch);
  t.add(p, 'gradeShadowAmt', 0, 1, .01).name('Shadow amount').onChange(touch);
  t.addColor(p, 'gradeHighColor').name('Highlight colour').onChange(touch);
  t.add(p, 'gradeHighAmt', 0, 1, .01).name('Highlight amount').onChange(touch);
  const b = f.addFolder('Colour by colour');
  BANDS.forEach((name, i) => {
    const bf = b.addFolder(name);
    bf.add(p, 'gradeHue' + i, -60, 60, 1).name('Hue shift').onChange(touch);
    bf.add(p, 'gradeSat' + i, -1, 1, .01).name('Saturation').onChange(touch);
    bf.close();
  });
  g.close(); t.close(); b.close(); f.close();
  f.pictureFolder = overallParent ? g : null;
  return f;
}
