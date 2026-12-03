// Earthen warm-climate recipes. Geometry and placement use the existing lot footprint.
const ROUND_HOMES = new Set(['cottage', 'house', 'farmhouse']);
const PORCH_BUILDINGS = new Set(['house', 'cottage', 'farmhouse', 'inn', 'hall', 'school', 'bakery']);

export function savannaSpec(s, b, T, rng) {
  s.architecture = 'savanna';
  const aspect = Math.max(b.w, b.d) / Math.min(b.w, b.d);
  const smallHome = ROUND_HOMES.has(b.kind) && aspect <= 1.6 && Math.max(b.w, b.d) <= 11;
  s.form = smallHome && rng() < 0.65 ? 'round' : 'rect';
  s.floors = 1;
  s.floorH = rng.range(2.4, 2.9);
  s.plinth = rng.range(0.12, 0.25);
  s.walls = ['plaster'];
  s.wallCols = [rng.pick(T.colors.plaster)];
  s.plinthCol = T.plinth;
  s.trim = rng.pick(T.trim);
  s.door = rng.pick(T.doors);
  s.timber = T.timber;

  const flat = s.form === 'rect' && rng() < 0.4;
  const mat = flat ? 'plain' : 'thatch';
  s.roof = {
    type: s.form === 'round' ? 'cone' : flat ? 'flat' : 'hip',
    mat, color: rng.pick(T.roofColors[mat]),
    pitch: rng.range(0.65, 0.85), ov: rng.range(...T.overhang), front: false,
  };
  s.flatCol = s.roof.color;

  // The shaded entrance sits inside the lot, so no extra collision area is needed.
  s.shadedPorch = s.form === 'rect' && PORCH_BUILDINGS.has(b.kind) && rng() < T.porchP;
  s.porch = s.shadedPorch;
  s.openWindows = true;
  s.glazed = false;
  s.winW = rng.range(...T.winW);
  s.winH = rng.range(...T.winH);
  s.winSpacing = T.winSpacing;
  s.massing = 'simple';
  s.shutters = false;
  s.boxes = false;
  s.climber = null;
  s.balcony = false;
  s.stair = false;
  s.jetty = false;
  s.dormers = 0;
  s.chimneys = 0;
  s.stepGable = false;
  s.barge = false;
  s.flare = false;
  s.canopy = false;
  s.doorLamp = false;
  s.awning = null;
  s.paper = false;
  s.wonky = 0;
  return s;
}
