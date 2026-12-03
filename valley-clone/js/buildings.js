// BUILDINGS — every house is assembled from simple parts following a "spec" (its recipe).
// The same building id + seed always gives the same house; "restyle" just changes its recipe seed.
import * as THREE from 'three';
import { Builder, P, col, shade, mix } from './builder.js';
import { clamp } from './geom.js';
import { leafVine } from './leaf-clump.js';
import { flareHip, churchTop, castleKeep, temple } from './looks.js';
import { buildMarketHall, buildRuins } from './buildings_more.js';
import { cycladicSpec, cubesMassing, cycladicParapet, vaultRoof, cycladicStairs } from './greek.js';
import { greekChurch, greekWindmill } from './greek_landmarks.js';
import { wafuSpec, wafuFace, engawa } from './japan.js';
import { mansardRoof, roofTextureId } from './roof-forms.js';
import { savannaSpec } from './savanna-spec.js';
import { buildSavannaBuilding } from './savanna-buildings.js';

export const TEX = { none: 0, stone: 1, brick: 2, wood: 3, plaster: 4, thatch: 5 };
const SNOW = '#f5f8fb';
const GLASS = '#34506a';
const DARK = '#2a2622';
const texFor = k => (k === 'stone' ? TEX.stone : k === 'brick' ? TEX.brick : k === 'wood' ? TEX.wood : TEX.plaster);

// ------------------------------------------------------------------ recipe
export function makeSpec(b, T, themeKey, season, rng) {
  const k = b.kind;
  const s = { kind: k };
  // most buildings have 1-2 floors; 3 only for the town hall and the odd townhouse (user, 2026-10-02)
  s.floors = k === 'townhouse' ? (rng() < (b.w < 5.6 ? 0.12 : 0.08) ? 3 : 2)
    : k === 'cottage' ? 1
    : k === 'house' ? (rng.chance(0.55) ? 2 : 1)
    : k === 'farmhouse' ? rng.int(1, 2)
    : k === 'inn' ? 2 : k === 'hall' ? 3 : k === 'watermill' ? 2 : k === 'bakery' ? rng.int(1, 2) : k === 'school' ? rng.int(1, 2) : 1;
  if (themeKey === 'alpine' && (k === 'house' || k === 'farmhouse')) s.floors = 2;
  s.floorH = rng.range(2.6, 2.95);
  s.plinth = rng.range(0.3, 0.6);
  let wk = rng.weighted(T.wallKinds);
  if (k === 'watermill') wk = 'stone';
  if (k === 'hall') wk = rng.chance(0.5) ? 'stone' : wk;
  const pickWall = kind => rng.pick(kind === 'timber' ? (T.colors.timberFill || T.colors.plaster) : (T.colors[kind] || T.colors.plaster));
  const base = pickWall(wk);
  s.walls = []; s.wallCols = [];
  const wood = rng.pick(T.colors.wood);
  for (let f = 0; f < s.floors; f++) {
    let kind = wk, c = base;
    if (T.upperWood && f > 0 && rng() < T.upperWood) { kind = 'wood'; c = wood; }
    if (themeKey === 'alpine' && f === 0 && wk === 'wood') { kind = 'plaster'; c = rng.pick(T.colors.plaster); }
    s.walls.push(kind); s.wallCols.push(c);
  }
  s.timber = T.timber;
  s.plinthCol = T.plinth;
  const rm = rng.weighted(T.roofMats);
  s.roof = { mat: rm, color: rng.pick(T.roofColors[rm]), type: rng.weighted(T.roofTypes), pitch: rng.range(...T.pitch), ov: rng.range(...T.overhang) };
  if (rm === 'thatch') s.roof.pitch = Math.max(s.roof.pitch, 1.0);
  if (s.roof.type === 'flat' && !T.flatAll && (k === 'cottage' || k === 'farmhouse' || s.floors < 2)) s.roof.type = 'hip';
  s.flare = !!T.flare; s.flatCol = T.flatRoof; s.paper = !!T.paper;
  if (k === 'hall') s.roof.type = 'hip';
  s.roof.front = rng() < T.frontGable || (themeKey === 'dutch' && k === 'townhouse' && rng() < 0.85);
  if (s.roof.type !== 'gable') s.roof.front = false;
  s.stepGable = s.roof.front && !!T.stepGable && rng() < T.stepGable;
  s.wonky = T.wonky ? rng.range(-1, 1) * T.wonky : 0;
  s.snow = season === 'winter';
  s.trim = rng.pick(T.trim);
  s.door = rng.pick(T.doors);
  s.shutters = rng() < T.shutterP;
  s.shutterCol = rng.pick(T.shutters);
  s.winW = rng.range(...T.winW); s.winH = rng.range(...T.winH);
  s.winSpacing = T.winSpacing * rng.range(0.92, 1.15);
  s.boxes = rng() < T.boxP; s.flowers = T.flowers;
  s.climber = rng() < T.climberP ? rng.pick(T.climbers) : null;
  s.porch = (k === 'cottage' || k === 'house') && (b.frontSpace || 0) >= 2.6 && rng() < T.porchP;
  s.balcony = s.floors >= 2 && k !== 'townhouse' && rng() < T.balconyP;
  s.stair = s.floors >= 2 && s.roof.type === 'flat' && rng() < (T.stairP || 0);
  s.jetty = s.floors >= 2 && rng() < (T.jettyP || 0);
  s.dormers = (s.roof.type === 'gable' && !s.roof.front && s.roof.pitch > 0.7 && rng() < T.dormerP) ? rng.int(1, Math.max(1, Math.floor(b.w / 3.4))) : 0;
  s.chimneys = +rng.weighted({ 0: 1, 1: 3, 2: 1.2 });
  if (T.noChimney) s.chimneys = 0;
  s.massing = (k === 'house' || k === 'farmhouse') ? rng.weighted({ simple: 5, L: 2, leanto: 2 }) : k === 'cottage' ? rng.weighted({ simple: 6, leanto: 2 }) : 'simple';
  s.canopy = rng.chance(0.35); s.doorLamp = rng.chance(0.3);
  s.awning = b.shop || k === 'bakery' ? rng.pick(T.awnings) : null;
  if (k === 'school') { s.roof.type = s.roof.type === 'flat' ? 'hip' : s.roof.type; s.roof.front = false; s.stepGable = false; s.massing = 'simple'; s.porch = false; s.balcony = false; s.dormers = 0; s.jetty = false; s.shutters = false; s.winW = 1.3; s.winH = Math.min(1.8, T.winH[1] + 0.3); s.winSpacing = 2.2; s.floorH = rng.range(3.1, 3.4); }
  if (k === 'bakery') { s.massing = 'simple'; s.porch = false; s.chimneys = T.noChimney ? 0 : Math.max(1, s.chimneys); }
  s.themeKey = themeKey;
  s.barge = themeKey === 'alpine' || themeKey === 'nordic' || themeKey === 'storybook' || themeKey === 'candy';
  if (T.cycladic) cycladicSpec(s, b, T, rng);
  if (T.wafu) wafuSpec(s, b, T, rng);
  if (T.savanna) savannaSpec(s, b, T, rng);
  return s;
}

// ------------------------------------------------------------------ roof helpers (roof frame: ridge along x)
// A thick board between two points in the y/z plane, running L long in x.
function slab(B, x, L, za, ya, zb, yb, t, color, lift = 0) {
  const dz = zb - za, dy = yb - ya, len = Math.hypot(dz, dy);
  let a = Math.atan2(-dy, dz);
  let ny = Math.cos(a), nz = Math.sin(a);
  if (ny < 0) { a += Math.PI; ny = -ny; nz = -nz; }
  B.box(x, (ya + yb) / 2 + ny * (t / 2 + lift), (za + zb) / 2 + nz * (t / 2 + lift), L, t, len, color, { rx: a });
  return { a, ny, nz, len };
}

function gableRoof(B, L, S, y0, r, s, wallCol, wallKind, o = {}) {
  const p = r.pitch, ov = r.ov;
  const ovg = o.ovg ?? Math.min(0.55, ov);
  const t = r.mat === 'thatch' ? 0.42 : r.mat === 'turf' ? 0.34 : 0.17;
  const hs = S / 2 + ov, rise = (S / 2) * p, yr = y0 + rise, ye = y0 - ov * p;
  const LL = L + 2 * ovg;
  const rc = r.color;
  const lx = o.stepFront ? -ovg / 2 : 0;           // stepped gable: no overhang at the front end
  const LLx = o.stepFront ? L + ovg : LL;
  const originalMat = B.mat;
  B.mat = roofTextureId(r.mat);
  for (const side of [1, -1]) {
    const sl = slab(B, lx, LLx, side * hs, ye, 0, yr, t, rc);
    if (s.snow) {
      B.mat = 0;
      slab(B, lx, LLx - 0.06, side * (hs - 0.1), ye + 0.1 * p, 0, yr, 0.14, SNOW, t);
    } else if (r.mat === 'turf') {
      for (let k = 0; k < 5; k++) B.sphere(lx + (B.rng() - 0.5) * L, ye + (yr - ye) * 0.5 + 0.2, side * hs * 0.5, 0.5, 0.18, 0.5, shade(rc, 0.9 + B.rng() * 0.2));
    }
    B.mat = roofTextureId(r.mat);
  }
  B.mat = originalMat;
  if (r.mat === 'thatch') B.cyl(lx - LLx / 2, yr + t * 0.45, 0, 0.3, LLx, s.snow ? SNOW : shade(rc, 0.8), 8, { rz: -Math.PI / 2 });
  else B.box(lx, yr + t * 0.6, 0, LLx + 0.04, 0.17, 0.36, s.snow ? SNOW : shade(rc, 0.78));
  // gable ends
  if (!o.noGables) {
    for (const gx of [L / 2, -L / 2]) {
      if (o.stepFront && gx > 0) { steppedGable(B, gx, S, y0, rise, wallCol, s); continue; }
      B.mat = texFor(wallKind === 'timber' ? 'plaster' : wallKind);
      B.tri([gx, y0, -S / 2], [gx, y0, S / 2], [gx, yr, 0], wallCol);
      B.mat = 0;
      const sg = Math.sign(gx);
      if (wallKind === 'timber') {
        B.box(gx + sg * 0.03, y0 + rise * 0.42, 0, 0.07, rise * 0.84, 0.18, s.timber);
        B.box(gx + sg * 0.03, y0 + rise * 0.4, 0, 0.07, 0.16, S * 0.6, s.timber);
        for (const zz of [-1, 1]) B.box(gx + sg * 0.03, y0 + rise * 0.22, zz * S * 0.22, 0.07, rise * 0.45, 0.14, s.timber, { rx: zz * 0.6 });
      } else if (wallKind === 'wood') {
        for (let z = -S / 2 + 0.4; z < S / 2; z += 0.55) {
          const hh = rise * (1 - Math.abs(z) / (S / 2));
          if (hh > 0.2) B.box(gx + sg * 0.03, y0 + hh / 2, z, 0.05, hh, 0.06, shade(wallCol, 0.85));
        }
      }
      if (o.attic && rise > 1.6) window_(B, 'side', gx, sg, y0 + rise * 0.18, Math.min(0.8, S * 0.18), Math.min(0.9, rise * 0.38), s);
    }
  }
  if (o.barge) {
    const bc = s.themeKey === 'nordic' ? '#fbfaf6' : s.themeKey === 'candy' ? '#ffffff' : shade(s.timber, 1.1);
    for (const gx of [LL / 2 - 0.06, -LL / 2 + 0.06]) {
      if (o.stepFront && gx > 0) continue;
      for (const side of [1, -1]) slab(B, gx, 0.1, side * hs, ye, 0, yr, 0.26, bc, 0.02);
    }
  }
  return { yr, ye, rise, hs, t };
}

function window_(B, _face, gx, sg, y, w, h, s) {
  // small window drawn directly on an x-facing gable (roof frame)
  B.box(gx + sg * 0.04, y + h / 2, 0, 0.1, h + 0.16, w + 0.16, s.trim);
  B.box(gx + sg * 0.07, y + h / 2, 0, 0.05, h, w, GLASS, { bucket: B.rng() < 0.5 ? 'glassLit' : 'glass' });
  B.box(gx + sg * 0.1, y + h / 2, 0, 0.03, h, 0.05, s.trim);
}

function steppedGable(B, gx, S, y0, rise, wallCol, s) {
  const n = 4;
  B.mat = TEX.brick;
  for (let k = 0; k < n; k++) {
    const wk = S * (1 - k / n) + 0.3;
    const top = y0 + rise * (k + 1) / n + 0.45;
    B.boxB(gx - 0.12, y0 - 0.02, 0, 0.36, top - y0 + 0.02, wk, wallCol);
    B.mat = 0;
    B.box(gx - 0.12, top + 0.05, 0, 0.44, 0.1, wk + 0.08, s.trim);
    B.mat = TEX.brick;
  }
  B.mat = 0;
  B.box(gx - 0.12, y0 + rise + 0.7, 0, 0.3, 0.5, 0.3, s.trim);
  B.box(gx + 0.25, y0 + rise * 0.72, 0, 0.9, 0.14, 0.14, s.timber); // hoist beam
}

function hipRoof(B, L, S, y0, r, s) {
  const p = r.pitch, ov = r.ov;
  const hx = L / 2 + ov, hz = S / 2 + ov, rise = (S / 2) * p, yr = y0 + rise, ye = y0 - ov * p, rl = Math.max(0, (L - S) / 2);
  const rc = s.snow ? SNOW : r.color;
  const originalMat = B.mat;
  B.mat = roofTextureId(r.mat);
  B.quad([-hx, ye, hz], [hx, ye, hz], [rl, yr, 0], [-rl, yr, 0], rc, 'solid', false);
  B.quad([hx, ye, -hz], [-hx, ye, -hz], [-rl, yr, 0], [rl, yr, 0], rc, 'solid', false);
  B.tri([hx, ye, hz], [hx, ye, -hz], [rl, yr, 0], shade(rc, 0.97), 'solid', false);
  B.tri([-hx, ye, -hz], [-hx, ye, hz], [-rl, yr, 0], shade(rc, 0.97), 'solid', false);
  B.box(0, ye - 0.08, 0, 2 * hx - 0.02, 0.15, 2 * hz - 0.02, shade(r.color, 0.78));
  if (rl > 0.05) B.box(0, yr + 0.05, 0, 2 * rl + 0.3, 0.16, 0.3, s.snow ? SNOW : shade(r.color, 0.8));
  if (s.flare) flareHip(B, hx, hz, ye, yr, rl, r, s);
  // Broad tile seams are painted by the roof material; avoid stacked dark strips.
  B.mat = originalMat;
  return { yr, ye, rise, hs: hz };
}

function flatRoof(B, w, d, y0, s, wallCol) {
  { const om = B.mat; B.mat = s.snow ? 0 : TEX.plaster; B.box(0, y0 + 0.04, 0, w - 0.1, 0.08, d - 0.1, s.snow ? SNOW : (s.flatCol || '#b8a890')); B.mat = om; }
  B.mat = TEX.plaster;
  for (const [x, z, sx, sz] of [[0, d / 2 - 0.12, w, 0.24], [0, -d / 2 + 0.12, w, 0.24], [w / 2 - 0.12, 0, 0.24, d], [-w / 2 + 0.12, 0, 0.24, d]]) B.boxB(x, y0, z, sx, 0.55, sz, wallCol);
  B.mat = 0;
  if (s.cycladic) cycladicParapet(B, w, d, y0, s, wallCol);
  else for (const [x, z, sx, sz] of [[0, d / 2 - 0.12, w + 0.06, 0.32], [0, -d / 2 + 0.12, w + 0.06, 0.32], [w / 2 - 0.12, 0, 0.32, d + 0.06], [-w / 2 + 0.12, 0, 0.32, d + 0.06]]) B.boxB(x, y0 + 0.55, z, sx, 0.08, sz, s.trim);
  // roof terrace: pots and sometimes a pergola
  if (B.rng() < 0.6) for (let i = 0; i < 3; i++) plantPot(B, (B.rng() - 0.5) * (w - 1.5), y0 + 0.08, (B.rng() - 0.5) * (d - 1.5), s);
  if (B.rng() < 0.35) {
    const px = w * 0.2, pz = d * 0.2;
    for (const [x, z] of [[-px, -pz], [px, -pz], [-px, pz], [px, pz]]) B.boxB(x, y0, z, 0.12, 2.2, 0.12, '#8a6a4a');
    for (let x = -px; x <= px; x += 0.4) B.boxB(x, y0 + 2.2, 0, 0.08, 0.08, 2 * pz + 0.4, '#8a6a4a');
    for (let i = 0; i < 6; i++) B.sphere(-px + B.rng() * 2 * px, y0 + 2.35, -pz + B.rng() * 2 * pz, 0.45, 0.2, 0.45, B.rng() < 0.5 ? '#5fa045' : '#d42f6e');
  }
  return { yr: y0 + 0.6, ye: y0, rise: 0.6 };
}

function gambrelRoof(B, L, S, y0, r, s, wallCol, wallKind) {
  const ov = 0.35, pl = 1.9, pu = 0.55, t = 0.17;
  const kz = S * 0.26, yk = y0 + (S / 2 - kz) * pl, yr = yk + kz * pu, ye = y0 - ov * pl, hs = S / 2 + ov;
  const LL = L + 0.6, rc = r.color;
  const originalMat = B.mat;
  B.mat = roofTextureId(r.mat);
  for (const side of [1, -1]) {
    slab(B, 0, LL, side * hs, ye, side * kz, yk, t, rc);
    slab(B, 0, LL, side * kz, yk, 0, yr, t, rc);
    if (s.snow) { slab(B, 0, LL - 0.06, side * kz, yk, 0, yr, 0.12, SNOW, t); slab(B, 0, LL - 0.06, side * hs, ye, side * kz, yk, 0.1, SNOW, t); }
  }
  B.box(0, yr + 0.1, 0, LL + 0.04, 0.16, 0.34, s.snow ? SNOW : shade(rc, 0.78));
  B.mat = texFor(wallKind);
  for (const gx of [L / 2, -L / 2]) {
    const A = [gx, y0, -S / 2], Bq = [gx, y0, S / 2], C = [gx, yk, kz], D = [gx, yr, 0], E = [gx, yk, -kz];
    B.tri(A, Bq, C, wallCol); B.tri(A, C, D, wallCol); B.tri(A, D, E, wallCol);
  }
  B.mat = originalMat;
  return { yr, ye, rise: yr - y0 };
}

function shedRoof(B, w, d, yHigh, yLow, r, s) {
  const originalMat = B.mat;
  B.mat = roofTextureId(r.mat);
  // single slope from z=+d/2 (high) to z=-d/2 (low), in block frame
  slab(B, 0, w + 0.3, d / 2 + 0.2, yHigh + 0.05, -d / 2 - 0.35, yLow - 0.1, 0.14, r.color);
  if (s.snow) slab(B, 0, w + 0.2, d / 2 + 0.1, yHigh + 0.05, -d / 2 - 0.3, yLow - 0.1, 0.1, SNOW, 0.14);
  B.mat = originalMat;
}

// ------------------------------------------------------------------ facade parts (face frame: wall at z=0, outward +z)
function windowAt(B, x, y, ww, wh, s, o = {}) {
  const fr = 0.05;
  // glass sits just proud of the wall, the frame is four bars around it
  if (s.paper) {
    // paper screen window: pale panel, dark wooden lattice
    const fc = s.timber;
    B.box(x, y + wh / 2, 0.03, ww, wh, 0.04, '#f2ead6', { bucket: o.lit ? 'glassLit' : 'solid' });
    if (o.lit) B.glow(x, y + wh / 2, 0.35, 1.6, '#ffc870');
    for (const [yy, hh] of [[y + wh + 0.05, 0.1], [y - 0.05, 0.1]]) B.box(x, yy, 0.06, ww + 0.2, hh, 0.1, fc);
    for (const sx of [-1, 1]) B.box(x + sx * (ww / 2 + 0.05), y + wh / 2, 0.06, 0.1, wh, 0.1, fc);
    for (let i = 1; i < 4; i++) B.box(x - ww / 2 + i * ww / 4, y + wh / 2, 0.06, 0.035, wh, 0.03, fc);
    for (let i = 1; i < 3; i++) B.box(x, y + i * wh / 3, 0.06, ww, 0.035, 0.03, fc);
    return;
  }
  B.box(x, y + wh / 2, 0.03, ww, wh, 0.04, GLASS, { bucket: o.lit ? 'glassLit' : 'glass' });
  if (o.lit) B.glow(x, y + wh / 2, 0.35, 1.6, '#ffc870');
  B.box(x, y + wh + fr / 2, 0.05, ww + fr * 2, fr, 0.07, s.trim);
  B.box(x, y - fr / 2, 0.05, ww + fr * 2, fr, 0.07, s.trim);
  B.box(x - ww / 2 - fr / 2, y + wh / 2, 0.05, fr, wh, 0.07, s.trim);
  B.box(x + ww / 2 + fr / 2, y + wh / 2, 0.05, fr, wh, 0.07, s.trim);
  B.box(x, y + wh / 2, 0.05, 0.03, wh, 0.02, s.trim);
  B.box(x, y + wh * 0.58, 0.05, ww, 0.03, 0.02, s.trim);
  B.box(x, y - 0.04, 0.09, ww + 0.2, 0.05, 0.16, o.sill || s.trim);
  if (o.lintel) B.box(x, y + wh + 0.12, 0.05, ww + 0.3, 0.12, 0.09, o.lintel);
  if (s.shutters && !o.noShutters) {
    for (const sd of [-1, 1]) {
      const sx = x + sd * (ww / 2 + fr + ww * 0.26);
      B.box(sx, y + wh / 2, 0.065, ww * 0.5, wh + fr * 1.5, 0.03, s.shutterCol);
      B.box(sx, y + wh * 0.3, 0.1, ww * 0.44, 0.04, 0.02, shade(s.shutterCol, 0.8));
      B.box(sx, y + wh * 0.7, 0.1, ww * 0.44, 0.04, 0.02, shade(s.shutterCol, 0.8));
    }
  }
  if (o.box) {
    B.box(x, y - 0.2, 0.24, ww + 0.1, 0.22, 0.28, s.themeKey === 'mediterranean' ? '#c8704a' : '#7a5a3a');
    const n = 5 + Math.floor(B.rng() * 3);
    for (let i = 0; i < n; i++) {
      const fx = x - ww / 2 + (i + 0.5) * (ww / n);
      B.sphere(fx, y - 0.02, 0.26 + (B.rng() - 0.5) * 0.1, 0.13, 0.11, 0.13, B.rng() < 0.35 ? '#4f8a3a' : B.rng() < 0.5 ? s.flowers[0] : B.rng() < 0.5 ? s.flowers[1] : s.flowers[Math.floor(B.rng() * s.flowers.length)], { proto: P.sph0 });
    }
  }
}

function doorAt(B, x, y0, s, o = {}) {
  const dw = o.w || 1.05, dh = o.h || 2.1;
  B.box(x, y0 + dh / 2 + 0.05, 0.04, dw + 0.16, dh + 0.1, 0.08, s.trim);
  B.box(x, y0 + dh / 2, 0.08, dw, dh, 0.06, s.door);
  B.box(x - dw * 0.22, y0 + dh / 2, 0.12, 0.04, dh * 0.9, 0.02, shade(s.door, 0.8));
  B.box(x + dw * 0.22, y0 + dh / 2, 0.12, 0.04, dh * 0.9, 0.02, shade(s.door, 0.8));
  B.box(x + dw * 0.32, y0 + dh * 0.48, 0.14, 0.08, 0.08, 0.05, '#d9b44a');
  if (y0 > 0.12) B.boxB(x, -0.05, 0.3, dw + 0.5, y0 + 0.02, 0.5, '#bdb6a6', { jit: 0.06 });
  if (o.canopy) {
    B.box(x, y0 + dh + 0.42, 0.45, dw + 0.9, 0.1, 0.95, o.canopyCol || '#7a5a3a', { rx: 0.28 });
    for (const sd of [-1, 1]) B.box(x + sd * (dw / 2 + 0.3), y0 + dh + 0.18, 0.3, 0.07, 0.45, 0.07, '#5a4432', { rx: -0.6 });
  }
  if (o.lamp) {
    const lx = x + dw / 2 + 0.45;
    B.box(lx, y0 + 2.05, 0.1, 0.06, 0.06, 0.2, '#2e2e2e');
    B.box(lx, y0 + 1.9, 0.22, 0.22, 0.3, 0.22, '#ffe2a0', { bucket: 'glow' });
    B.box(lx, y0 + 2.08, 0.22, 0.28, 0.06, 0.28, '#2e2e2e');
    B.glow(lx, y0 + 1.9, 0.3, 1.4);
  }
}

function plantPot(B, x, y, z, s) {
  B.taper(x, y, z, 0.2, 0.28, 0.4, '#c8704a', 8);
  B.sphere(x, y + 0.55, z, 0.32, 0.3, 0.32, B.rng() < 0.5 ? '#4f8a3a' : '#5fa045', { proto: P.lump[0] });
  if (B.rng() < 0.7) for (let i = 0; i < 4; i++) B.sphere(x + (B.rng() - 0.5) * 0.4, y + 0.65 + B.rng() * 0.15, z + (B.rng() - 0.5) * 0.4, 0.08, 0.08, 0.08, s.flowers[Math.floor(B.rng() * s.flowers.length)], { proto: P.sph0 });
}

function climber(B, x0, len, h, color) {
  // ivy / bougainvillea / roses climbing up a wall corner: a real stem with small leaves on it
  const flowering = color !== '#ffffff' || B.rng() < 0.5;
  const spread = Math.min(1.9, len - 0.8);
  const x = clamp(x0, -len / 2 + 0.3 + spread / 2, len / 2 - 0.3 - spread / 2);
  leafVine(B, x, h, {
    spread, color: ['#3f7a34', '#4f8a3a', '#5a9a40'][Math.floor(B.rng() * 3)],
    flower: flowering ? color : null, flowerP: flowering ? 0.28 : 0, density: 7, leaf: 0.3,
    seed: Math.round(Math.abs(x0) * 977 + len * 131 + h * 57) || 1,
  });
}

function wallDetail(B, kind, len, yb, h, s, color, slots, isGround) {
  if (kind === 'timber') {
    const tc = s.timber;
    B.box(0, yb + 0.08, 0.04, len + 0.02, 0.16, 0.07, tc);
    B.box(0, yb + h - 0.08, 0.04, len + 0.02, 0.16, 0.07, tc);
    for (const sx of [-1, 1]) B.box(sx * (len / 2 - 0.08), yb + h / 2, 0.04, 0.16, h, 0.07, tc);
    const posts = slots.length > 1 ? slots.slice(1).map((x, i) => (x + slots[i]) / 2) : [];
    for (const px of posts) B.box(px, yb + h / 2, 0.04, 0.14, h, 0.07, tc);
    const bayL = slots.length ? (slots[0] + len / 2) : len / 2;
    if (s.paper) B.box(0, yb + h * 0.72, 0.045, len, 0.14, 0.07, tc);   // Japanese frame: a straight beam, no diagonals
    else if (bayL > 0.9) {
      const ang = Math.atan2(h - 0.3, bayL - 0.3);
      const dl = Math.hypot(h - 0.3, bayL - 0.3);
      B.box(-len / 2 + bayL / 2, yb + h / 2, 0.045, 0.13, dl, 0.07, tc, { rz: -(Math.PI / 2 - ang) });
      B.box(len / 2 - bayL / 2, yb + h / 2, 0.045, 0.13, dl, 0.07, tc, { rz: (Math.PI / 2 - ang) });
    }
  } else if (kind === 'wood') {
    const bc = shade(color, 0.86);
    for (let x = -len / 2 + 0.3; x < len / 2 - 0.1; x += 0.5) B.box(x, yb + h / 2, 0.025, 0.07, h, 0.05, bc);
    const trimC = s.themeKey === 'nordic' ? '#fbfaf6' : shade(color, 0.7);
    for (const sx of [-1, 1]) B.box(sx * (len / 2 - 0.1), yb + h / 2, 0.05, 0.2, h, 0.08, trimC);
  } else if (kind === 'stone') {
    const qc = shade(color, 1.08);
    let y = yb, alt = 0;
    while (y < yb + h - 0.1) {
      const q = alt ? 0.55 : 0.32, hh = 0.34;
      for (const sx of [-1, 1]) B.box(sx * (len / 2 - q / 2 + 0.02), y + hh / 2, 0.03, q, hh - 0.04, 0.06, qc);
      y += hh; alt ^= 1;
    }
    for (let i = 0; i < 5; i++) {
      const sx = (B.rng() - 0.5) * (len - 1), sy = yb + 0.2 + B.rng() * (h - 0.4);
      if (slots.some(x => Math.abs(x - sx) < s.winW)) continue;
      B.box(sx, sy, 0.02, 0.35 + B.rng() * 0.35, 0.2 + B.rng() * 0.12, 0.05, shade(color, 0.85 + B.rng() * 0.25));
    }
  } else if (kind === 'brick') {
    B.box(0, yb + h - 0.06, 0.04, len + 0.04, 0.14, 0.08, s.trim);
    if (s.themeKey !== 'dutch') for (const sx of [-1, 1]) {
      for (let y = yb + 0.1; y < yb + h - 0.3; y += 0.6) B.box(sx * (len / 2 - 0.2), y + 0.14, 0.03, 0.4, 0.26, 0.05, '#e9dfcc');
    }
  } else if (kind === 'plaster' && isGround) {
    // a little stonework showing through near the base
    if (B.rng() < 0.35) {
      const sx = (B.rng() < 0.5 ? -1 : 1) * (len / 2 - 0.6);
      for (let i = 0; i < 4; i++) B.box(sx + (B.rng() - 0.5) * 0.6, yb + 0.25 + i * 0.22, 0.02, 0.3 + B.rng() * 0.2, 0.16, 0.04, shade('#c9bca4', 0.9 + B.rng() * 0.2));
    }
  }
}

// ------------------------------------------------------------------ one block (a box with floors + roof)
function faceList(w, d, zoff = 0) {
  return [
    { id: 'front', x: 0, z: d / 2 + zoff, rot: 0, len: w },
    { id: 'back', x: 0, z: -d / 2 + zoff, rot: Math.PI, len: w },
    { id: 'right', x: w / 2, z: zoff, rot: Math.PI / 2, len: d },
    { id: 'left', x: -w / 2, z: zoff, rot: -Math.PI / 2, len: d },
  ];
}
function hiddenBy(blocks, self, fx, fz) {
  return blocks.some(o => o !== self && Math.abs(fx - o.cx) < o.w / 2 - 0.05 && Math.abs(fz - o.cz) < o.d / 2 - 0.05);
}

function buildBlock(B, blk, blocks, s, b, ctx) {
  const { cx, cz, w, d } = blk;
  const floors = blk.floors, fh = blk.floorH || s.floorH, doorX = blk.doorX ?? b.doorX;
  B.push(cx, 0, cz);
  B.mat = TEX.stone;
  B.boxB(0, -ctx.drop, 0, w + 0.14, ctx.drop + s.plinth, d + 0.14, s.plinthCol);
  B.mat = 0;
  let y = s.plinth;
  for (let f = 0; f < floors; f++) {
    const kind = s.walls[Math.min(f, s.walls.length - 1)], color = s.wallCols[Math.min(f, s.wallCols.length - 1)];
    const jet = s.jetty && f > 0 && blk.main ? 0.35 : 0;
    B.mat = texFor(kind === 'timber' ? 'plaster' : kind);
    B.boxB(0, y, jet / 2, w, fh, d + jet, color);
    B.mat = 0;
    if (jet) B.box(0, y + 0.06, d / 2 + jet - 0.04, w + 0.1, 0.14, 0.2, s.timber);
    for (const F of faceList(w, d + jet, jet / 2)) {
      const wx = cx + (F.id === 'right' ? w / 2 + 0.3 : F.id === 'left' ? -w / 2 - 0.3 : 0);
      const wz = cz + (F.id === 'front' ? d / 2 + 0.3 : F.id === 'back' ? -d / 2 - 0.3 : 0);
      const hidden = hiddenBy(blocks, blk, wx, wz);
      B.push(F.x, 0, F.z, F.rot);
      const isFront = F.id === 'front' && blk.main;
      const isGround = f === 0;
      const n = F.len < 2.6 ? (F.len > 1.6 ? 1 : 0) : Math.max(1, Math.floor((F.len - 0.8) / s.winSpacing));
      const slots = [];
      for (let i = 0; i < n; i++) slots.push(-F.len / 2 + (i + 0.5) * F.len / n);
      wallDetail(B, kind, F.len, y, fh, s, color, slots, isGround);
      if (!hidden && !blk.plain) {
        const wh = Math.min(s.winH, fh - 1.1), wy = y + (isGround ? 0.85 : 0.75);
        if (isFront && isGround && s.awning) {
          shopFront(B, F.len, y, s, doorX);
        } else {
          for (const x of slots) {
            if (isFront && isGround && Math.abs(x - doorX) < s.winW / 2 + 0.8) continue;
            windowAt(B, x, wy, s.winW, wh, s, { lit: B.rng() < 0.55, box: s.boxes && (!isGround || s.themeKey === 'alpine') && F.id !== 'back', lintel: kind === 'brick' ? '#e9dfcc' : null });
          }
        }
        if (isFront && isGround) doorAt(B, doorX, s.plinth, s, { canopy: s.canopy && !s.porch && !s.awning, canopyCol: s.roof.color, lamp: s.doorLamp });
        if (isFront && f === 1 && s.balcony) balcony(B, F.len, y, s);
        if (s.wafu) wafuFace(B, s, { len: F.len, y, fh, f, floors, isFront, isGround, kind, slots, doorX });
      }
      if (isGround && s.climber && !hidden && (F.id === 'front' || F.id === 'right') && B.rng() < 0.6) climber(B, (B.rng() < 0.5 ? -1 : 1) * (F.len / 2 - 0.5), F.len, Math.min(fh * floors, 5.5), s.climber);
      B.pop();
    }
    y += fh;
  }
  const top = y;
  // ---- roof
  let info;
  const r = blk.roof || s.roof;
  if (r.type === 'shed') {
    shedRoof(B, w, d, top + 0.5, top - 0.2, r, s); info = { yr: top + 0.5 };
  } else if (r.type === 'flat') {
    info = flatRoof(B, w, d, top, s, s.wallCols[s.wallCols.length - 1]);
  } else if (r.type === 'vault') {
    info = vaultRoof(B, w, d, top, s, s.wallCols[s.wallCols.length - 1]);
  } else if (r.type === 'gambrel') {
    B.push(0, 0, 0, -Math.PI / 2);
    info = gambrelRoof(B, d, w, top, r, s, s.wallCols[s.wallCols.length - 1], s.walls[s.walls.length - 1]);
    B.pop();
  } else if (r.type === 'mansard') {
    info = mansardRoof(B, w, d, top, r, s);
  } else {
    const alongZ = blk.ridgeZ ?? (r.front ? true : w < d);
    const L = alongZ ? d : w, S = alongZ ? w : d;
    B.push(0, 0, 0, alongZ ? -Math.PI / 2 : 0, 0, s.wonky * 0.05);
    const topKind = s.walls[s.walls.length - 1], topCol = s.wallCols[s.wallCols.length - 1];
    if (r.type === 'hip' && L >= S * 0.9) info = hipRoof(B, Math.max(L, S), S, top, r, s);
    else if (r.type === 'hip') { B.push(0, 0, 0, Math.PI / 2); info = hipRoof(B, S, L, top, r, s); B.pop(); }
    else info = gableRoof(B, L, S, top, r, s, topCol, topKind, { stepFront: alongZ && s.stepGable && blk.main, attic: blk.main && (alongZ || floors === 1), barge: s.barge });
    // dormers on the front slope (only when the ridge runs along the street)
    if (blk.main && !alongZ && s.dormers && r.type === 'gable') {
      for (let i = 0; i < s.dormers; i++) {
        const dx = -L / 2 + (i + 0.5) * (L / s.dormers);
        const dz = S * 0.23, yRoof = top + (S / 2 - dz) * r.pitch;
        const dwid = 1.3, dh = 1.25;
        B.mat = TEX.plaster;
        B.boxB(dx, yRoof - 0.4, dz - 0.5, dwid, dh + 0.4, 1.3, s.wallCols[s.wallCols.length - 1]);
        B.mat = 0;
        B.push(dx, 0, dz + 0.15);
        windowAt(B, 0, yRoof - 0.1, 0.7, 0.8, s, { lit: B.rng() < 0.5, noShutters: true });
        B.pop();
        B.push(dx, 0, dz - 0.5, -Math.PI / 2);
        gableRoof(B, 1.6, dwid, yRoof + dh - 0.4, { ...r, pitch: 0.9, ov: 0.15 }, s, s.wallCols[s.wallCols.length - 1], 'plaster', { ovg: 0.1 });
        B.pop();
      }
    }
    // chimneys
    if (blk.main && s.chimneys && r.type !== 'flat') {
      for (let i = 0; i < s.chimneys; i++) {
        const cx2 = (i === 0 ? 1 : -1) * (L / 2 - 0.8) * (0.55 + B.rng() * 0.4);
        const cz2 = (B.rng() - 0.5) * S * 0.3;
        const tall = s.themeKey === 'storybook' ? 1.3 : 0.7;
        const h2 = (info.yr - top) + tall;
        const cc = s.themeKey === 'storybook' || s.walls[0] === 'brick' ? '#a4533c' : s.themeKey === 'nordic' ? '#6e6a64' : shade(s.wallCols[0], 0.92);
        B.mat = s.walls[0] === 'brick' || s.themeKey === 'storybook' ? TEX.brick : TEX.stone;
        B.boxB(cx2, top - 0.2, cz2, 0.62, h2 + 0.2, 0.62, cc, { rz: s.wonky * 0.12 });
        B.mat = 0;
        B.boxB(cx2, top + h2, cz2, 0.78, 0.14, 0.78, s.snow ? SNOW : '#6a625a');
        B.cyl(cx2 + 0.12, top + h2 + 0.14, cz2, 0.1, 0.3, '#b0603c', 6);
        B.smokeAt(cx2 + 0.12, top + h2 + 0.5, cz2);
      }
    }
    B.pop();
  }
  B.pop();
  return { top, yr: info ? info.yr : top };
}

function shopFront(B, len, y, s, doorX) {
  const bw = Math.min(len - 2.2, 3.2);
  const bx = doorX > 0 ? -len / 2 + bw / 2 + 0.6 : len / 2 - bw / 2 - 0.6;
  const fy = y + 0.3, fh = 1.9, fb = 0.06;
  for (const sx of [-1, 1]) B.box(bx + sx * (bw / 2 + 0.05), fy + fh / 2, 0.04, fb, fh, 0.07, s.trim);
  B.box(bx, fy + fh - fb / 2, 0.04, bw + 0.16, fb, 0.07, s.trim);
  B.box(bx, fy + fb / 2, 0.04, bw + 0.16, fb, 0.07, s.trim);
  B.box(bx, y + 0.28, 0.12, bw + 0.24, 0.05, 0.2, s.trim);
  B.box(bx, y + 0.35 + 0.9, 0.08, bw, 1.65, 0.04, GLASS, { bucket: B.rng() < 0.7 ? 'glassLit' : 'glass' });
  if (s.kind === 'bakery') {
    // loaves and buns on the window shelf
    B.box(bx, y + 0.42, 0.3, bw - 0.3, 0.06, 0.4, '#8a6a4a');
    for (let i = 0; i < 6; i++) B.sphere(bx - bw / 2 + 0.4 + i * (bw - 0.8) / 5, y + 0.55, 0.3, 0.2, 0.12, 0.13, ['#d9993f', '#c8873a', '#e8b05a'][i % 3]);
  } else {
    // a shelf with small wooden crates of fruit and a few jars (muted colours, not toy blocks)
    B.box(bx, y + 0.42, 0.24, bw - 0.2, 0.04, 0.34, '#8a6a4a');
    const fruit = ['#b8453c', '#d9a53f', '#6f9a45', '#c8788a', '#d8873a'];
    for (let i = 0; i < 4; i++) {
      const cx = bx - bw / 2 + 0.45 + i * (bw - 0.9) / 3;
      B.box(cx, y + 0.54, 0.26, 0.4, 0.16, 0.26, '#9a7a52', { jit: 0.08 });
      for (let j = 0; j < 3; j++) B.sphere(cx - 0.12 + j * 0.12, y + 0.65, 0.26, 0.07, 0.06, 0.07, fruit[(i + j) % 5], { proto: P.sph0 });
    }
    for (let i = 0; i < 3; i++) B.cyl(bx - bw / 2 + 0.3 + i * 0.16, y + 1.1, 0.2, 0.05, 0.16, ['#c9b58a', '#a8c0b0', '#d9a56a'][i], 8);
    B.box(bx, y + 1.02, 0.2, bw - 0.3, 0.03, 0.22, '#8a6a4a');
  }
  // striped awning
  const aw = len - 0.3, ay = y + 2.65, stripes = Math.max(4, Math.round(aw / 0.45));
  const [c1, c2] = s.awning;
  for (let i = 0; i < stripes; i++) {
    const sx = -aw / 2 + (i + 0.5) * (aw / stripes);
    B.box(sx, ay, 0.65, aw / stripes + 0.01, 0.03, 1.3, i % 2 ? c1 : c2, { rx: 0.42, jit: 0.05 });
    B.box(sx, ay - 0.3, 1.22, aw / stripes + 0.01, 0.2, 0.02, i % 2 ? c1 : c2, { jit: 0.05 });
  }
}

function balcony(B, len, y, s) {
  const bl = len * 0.8, wood = s.themeKey === 'alpine' ? '#7a4c2a' : s.themeKey === 'mediterranean' ? '#fbfaf6' : '#6a4a32';
  B.box(0, y - 0.06, 0.55, bl, 0.12, 1.1, wood);
  for (let x = -bl / 2; x <= bl / 2 + 0.01; x += 0.16) B.box(x, y + 0.45, 1.05, 0.08, 0.9, 0.03, wood);
  B.box(0, y + 0.92, 1.05, bl + 0.08, 0.08, 0.1, wood);
  for (const sx of [-1, 1]) B.box(sx * bl / 2, y + 0.45, 0.55, 0.06, 0.9, 1.0, wood);
  for (let x = -bl / 2 + 0.3; x < bl / 2 - 0.2; x += 0.3) {
    B.sphere(x, y + 1.05, 1.1, 0.16, 0.13, 0.12, B.rng() < 0.3 ? '#4f8a3a' : s.flowers[Math.floor(B.rng() * 2)], { proto: P.sph0 });
  }
}

// ------------------------------------------------------------------ building types
function massing(s, W, D, rng) {
  if (s.massing === 'cubes') return cubesMassing(s, W, D);
  if (s.massing === 'L' && W > 7.5 && D > 5.5) {
    const mainD = D * 0.62, side = rng() < 0.5 ? -1 : 1, wingW = W * (0.36 + rng() * 0.12);
    return [
      { cx: 0, cz: D / 2 - mainD / 2, w: W, d: mainD, floors: s.floors, main: true },
      { cx: side * (W / 2 - wingW / 2), cz: -D / 2 + (D - mainD + 0.6) / 2, w: wingW, d: D - mainD + 0.6, floors: Math.max(1, s.floors - (rng() < 0.5 ? 1 : 0)), ridgeZ: !s.roof.front, roof: { ...s.roof, type: 'gable' } },
    ];
  }
  if (s.massing === 'leanto' && W > 6.5) {
    const lw = W * 0.26, side = rng() < 0.5 ? -1 : 1;
    return [
      { cx: -side * lw / 2, cz: 0, w: W - lw, d: D, floors: s.floors, main: true },
      { cx: side * (W / 2 - lw / 2), cz: 0, w: lw + 0.05, d: D * 0.86, floors: 1, floorH: s.floorH * 0.85, roof: { ...s.roof, type: 'shed' }, plain: true },
    ];
  }
  return [{ cx: 0, cz: 0, w: W, d: D, floors: s.floors, main: true }];
}

function buildHouse(B, b, s, ctx, rng) {
  const blocks = massing(s, b.w, b.d, rng);
  let res = null;
  for (const blk of blocks) { const r = buildBlock(B, blk, blocks, s, b, ctx); blk.res = r; if (blk.main) res = r; }
  if (s.massing === 'cubes') cycladicStairs(B, blocks, s);
  if (s.engawa) engawa(B, blocks[0], s);
  if (s.porch) {
    const pd = 1.9, pw = Math.min(b.w - 0.8, 4.5), y1 = s.plinth + s.floorH - 0.25;
    B.box(b.doorX, s.plinth - 0.1, b.d / 2 + pd / 2, pw, 0.2, pd, '#9a8f80');
    for (const sx of [-1, 1]) B.boxB(b.doorX + sx * (pw / 2 - 0.15), s.plinth, b.d / 2 + pd - 0.15, 0.16, y1 - s.plinth, 0.16, s.trim);
    slab(B, b.doorX, pw + 0.3, b.d / 2, y1 + 0.35, b.d / 2 + pd + 0.2, y1 - 0.15, 0.12, s.roof.color);
  }
  if (b.kind === 'inn') {
    const sx = b.doorX + 1.5, sy = s.plinth + s.floorH + 0.5;
    B.box(sx, sy + 0.2, b.d / 2 + 0.6, 0.08, 0.08, 1.1, '#2e2e2e');
    B.box(sx, sy - 0.25, b.d / 2 + 0.95, 0.08, 0.75, 0.9, '#8a5a34');
    B.box(sx, sy - 0.25, b.d / 2 + 0.95, 0.1, 0.45, 0.55, '#e0b44a');
  }
  if (b.kind === 'hall') {
    // clock turret on the roof
    const ty = res.yr - 0.6;
    B.mat = TEX.plaster;
    B.boxB(0, ty, 0, 2.4, 2.8, 2.4, s.wallCols[0]);
    B.mat = 0;
    for (const [rx, rz, rr] of [[0, 1.21, 0], [0, -1.21, Math.PI], [1.21, 0, Math.PI / 2], [-1.21, 0, -Math.PI / 2]]) {
      B.push(rx, 0, rz, rr);
      B.cyl(0, ty + 1.5, 0, 0.62, 0.06, '#fbf7ec', 16, { rx: Math.PI / 2 });
      B.box(0, ty + 1.62, 0.08, 0.06, 0.45, 0.03, DARK); B.box(0.12, ty + 1.5, 0.08, 0.3, 0.05, 0.03, DARK);
      B.pop();
    }
    B.cone(0, ty + 2.8, 0, 1.9, 2.8, s.roof.color, 4);
    B.cyl(0, ty + 5.5, 0, 0.03, 1.4, '#555', 6);
    B.box(0.35, ty + 6.6, 0, 0.7, 0.45, 0.02, '#e63946');
  }
  return res;
}

function buildBarn(B, b, s, ctx, T, rng) {
  const W = b.w, D = b.d;
  const wall = rng.pick(T.barn.walls), roof = { ...s.roof, color: rng.pick(T.barn.roofs), type: rng.chance(0.5) ? 'gambrel' : 'gable', pitch: 1.1, ov: 0.4, mat: 'slate' };
  const kind = wall === T.colors.stone[0] ? 'stone' : 'wood';
  const H = 4.6;
  B.mat = TEX.stone; B.boxB(0, -ctx.drop, 0, W + 0.14, ctx.drop + 0.35, D + 0.14, s.plinthCol); B.mat = 0;
  B.mat = texFor(kind); B.boxB(0, 0.35, 0, W, H, D, wall); B.mat = 0;
  for (const F of faceList(W, D)) {
    B.push(F.x, 0, F.z, F.rot);
    wallDetail(B, kind, F.len, 0.35, H, s, wall, [], true);
    if (F.id === 'front') {
      const dw = Math.min(4.2, W * 0.4), dh = 3.4;
      for (const sd of [-1, 1]) {
        const px = sd * dw / 4;
        B.box(px, 0.35 + dh / 2, 0.08, dw / 2 - 0.04, dh, 0.08, shade(wall, 0.75));
        const L2 = Math.hypot(dw / 2, dh) - 0.2, a = Math.atan2(dw / 2, dh);
        B.box(px, 0.35 + dh / 2, 0.14, 0.14, L2, 0.04, '#f4efe4', { rz: a });
        B.box(px, 0.35 + dh / 2, 0.14, 0.14, L2, 0.04, '#f4efe4', { rz: -a });
        B.box(px, 0.35 + dh / 2, 0.14, dw / 2 - 0.1, 0.14, 0.04, '#f4efe4');
      }
      B.box(0, 0.35 + dh + 0.1, 0.1, dw + 0.3, 0.2, 0.1, '#f4efe4');
      B.box(0, 0.35 + H + 0.9, 0.08, 1.2, 1.1, 0.08, shade(wall, 0.72));
    } else if (F.id !== 'back') {
      for (let x = -F.len / 2 + 2; x < F.len / 2 - 1; x += 3.2) windowAt(B, x, 2.4, 0.7, 0.6, { ...s, shutters: false }, { noShutters: true });
    }
    B.pop();
  }
  B.push(0, 0, 0, 0);
  if (roof.type === 'gambrel') { B.push(0, 0, 0, -Math.PI / 2); gambrelRoof(B, D, W, 0.35 + H, roof, s, wall, kind); B.pop(); }
  else { B.push(0, 0, 0, -Math.PI / 2); gableRoof(B, D, W, 0.35 + H, roof, s, wall, kind, {}); B.pop(); }
  B.pop();
  return { yr: 0.35 + H + W * 0.5 };
}

function buildShed(B, b, s, ctx, rng) {
  const wall = shade(rng.pick(['#8a5d3b', '#7a5a3e', '#9a6a45']), 1);
  B.mat = TEX.wood; B.boxB(0, -ctx.drop, 0, b.w, ctx.drop + 2.2, b.d, wall); B.mat = 0;
  for (const F of faceList(b.w, b.d)) { B.push(F.x, 0, F.z, F.rot); wallDetail(B, 'wood', F.len, 0, 2.2, s, wall, [], true); if (F.id === 'front') B.box(0, 0.95, 0.06, 0.9, 1.8, 0.06, shade(wall, 0.7)); B.pop(); }
  shedRoof(B, b.w, b.d, 2.55, 2.0, { color: shade(s.roof.color, 0.9) }, s);
  return { yr: 2.6 };
}

function buildChurch(B, b, s, ctx, T, rng, small) {
  const W = b.w, D = b.d, C = T.church;
  if (C.top === 'pagoda' && !small) return { yr: temple(B, b, s, ctx, C, hipRoof) };
  if (C.top === 'cyclades') return greekChurch(B, b, s, ctx, C, small, rng);
  const wallCol = C.walls, roofCol = C.roof, kind = C.kind;
  const roof = { mat: 'slate', color: roofCol, pitch: s.themeKey === 'alpine' ? 0.75 : 1.05, ov: 0.4, type: 'gable' };
  const cs = { ...s, walls: [kind], wallCols: [wallCol], shutters: false, trim: '#f4efe4', door: '#6a4430' };
  const wallH = small ? 4.4 : rng.range(6, 7.5);
  B.mat = TEX.stone; B.boxB(0, -ctx.drop, 0, W + 0.2, ctx.drop + 0.4, D + 0.2, s.plinthCol); B.mat = 0;
  if (small) {
    B.mat = texFor(kind); B.boxB(0, 0.4, 0, W, wallH, D, wallCol); B.mat = 0;
    B.push(0, 0, 0, -Math.PI / 2); gableRoof(B, D, W, 0.4 + wallH, roof, cs, wallCol, kind, { barge: s.barge }); B.pop();
    B.push(0, 0, D / 2); doorAt(B, 0, 0.4, cs, { w: 1.3, h: 2.5 }); B.cyl(0, 0.4 + wallH + 0.5, 0.05, 0.45, 0.08, GLASS, 12, { rx: Math.PI / 2, bucket: 'glassLit' }); B.pop();
    for (const sd of [-1, 1]) { B.push(sd * W / 2, 0, 0, sd * Math.PI / 2); for (const x of [-D / 4, D / 4]) windowAt(B, x, 1.6, 0.8, 1.9, cs, { lit: true, noShutters: true }); B.pop(); }
    const tz = D / 2 - 1.2, ty = 0.4 + wallH + (W / 2) * roof.pitch - 0.6;
    B.boxB(0, ty, tz, 1.4, 1.8, 1.4, wallCol);
    B.box(0, ty + 1.1, tz, 1.45, 0.7, 0.8, DARK); B.box(0, ty + 1.1, tz, 0.8, 0.7, 1.45, DARK);
    B.cone(0, ty + 1.8, tz, 1.3, 2.4, roofCol, 4);
    B.box(0, ty + 4.5, tz, 0.08, 0.7, 0.08, '#d9b44a'); B.box(0, ty + 4.6, tz, 0.4, 0.08, 0.08, '#d9b44a');
    return { yr: ty + 4.8 };
  }
  const tw = clamp(W * 0.48, 3.8, 5.4);
  const apseR = W * 0.4;
  const naveFront = D / 2 - tw * 0.6, naveBack = -D / 2 + apseR * 0.95;
  const naveLen = naveFront - naveBack, ncz = (naveFront + naveBack) / 2;
  B.mat = texFor(kind); B.boxB(0, 0.4, ncz, W, wallH, naveLen, wallCol); B.mat = 0;
  B.push(0, 0, ncz, -Math.PI / 2); gableRoof(B, naveLen, W, 0.4 + wallH, roof, cs, wallCol, kind, {}); B.pop();
  // tall windows + buttresses
  for (const sd of [-1, 1]) {
    B.push(sd * W / 2, 0, ncz, sd * Math.PI / 2);
    const n = Math.max(2, Math.floor(naveLen / 3.4));
    for (let i = 0; i < n; i++) {
      const x = -naveLen / 2 + (i + 0.5) * naveLen / n;
      B.box(x, 2.1 + 1.3, 0.02, 1.2, 2.6, 0.08, '#e9dfcc');
      B.box(x, 2.1 + 1.3, 0.08, 1.0, 2.4, 0.04, '#4a6a8a', { bucket: 'glassLit' });
      B.add(P.halfCyl, x, 2.1 + 2.6, 0.1, 1.0, 0.06, 1.0, '#4a6a8a', -Math.PI / 2, 0, 0, 'glassLit');
      B.add(P.halfCyl, x, 2.1 + 2.6, 0.04, 1.2, 0.1, 1.2, '#e9dfcc', -Math.PI / 2);
      if (i < n - 1) { const bx = x + naveLen / n / 2; B.mat = TEX.stone; B.boxB(bx, 0.4, 0.3, 0.55, wallH * 0.75, 0.6, shade(wallCol, 0.95)); B.mat = 0; }
    }
    B.pop();
  }
  // apse
  B.mat = texFor(kind);
  B.add(P.halfCyl, 0, 0.4, naveBack + 0.02, apseR * 2, wallH - 0.8, apseR * 2, wallCol, 0, Math.PI, 0);
  B.mat = 0;
  B.add(P.halfDome, 0, 0.4 + wallH - 0.8, naveBack + 0.02, apseR * 2 + 0.4, 2.4, apseR * 2 + 0.4, s.snow ? SNOW : roofCol, 0, -Math.PI / 2, 0);
  // tower
  const tz = D / 2 - tw / 2, TH = wallH + rng.range(6, 10);
  B.mat = texFor(kind); B.boxB(0, 0.4, tz, tw, TH, tw, wallCol); B.mat = 0;
  B.box(0, 0.4 + TH - 0.1, tz, tw + 0.3, 0.3, tw + 0.3, '#e9dfcc');
  B.box(0, 0.4 + wallH + 0.1, tz, tw + 0.16, 0.2, tw + 0.16, '#e9dfcc');
  for (const [fx, fz, fr] of [[0, tw / 2, 0], [0, -tw / 2, Math.PI], [tw / 2, 0, Math.PI / 2], [-tw / 2, 0, -Math.PI / 2]]) {
    B.push(fx, 0, tz + fz, fr);
    B.box(0, 0.4 + TH - 1.8, 0.02, 1.0, 1.7, 0.08, DARK);
    B.add(P.halfCyl, 0, 0.4 + TH - 0.95, 0.02, 1.0, 0.08, 1.0, DARK, -Math.PI / 2);
    for (let k = 0; k < 4; k++) B.box(0, 0.4 + TH - 2.4 + k * 0.4, 0.06, 1.0, 0.06, 0.06, shade(wallCol, 0.7));
    if (fr === 0) {
      B.cyl(0, 0.4 + TH - 3.6, 0.02, 0.72, 0.08, '#fbf7ec', 16, { rx: Math.PI / 2 });
      B.box(0, 0.4 + TH - 3.45, 0.12, 0.07, 0.5, 0.03, DARK); B.box(0.15, 0.4 + TH - 3.6, 0.12, 0.34, 0.06, 0.03, DARK);
      doorAt(B, 0, 0.4, cs, { w: 1.6, h: 2.9 });
      B.add(P.halfCyl, 0, 0.4 + 2.9, 0.08, 1.6, 0.06, 1.6, cs.door, -Math.PI / 2);
    }
    B.pop();
  }
  const topY = 0.4 + TH;
  const top = C.top;
  const extra = churchTop(B, top, topY, tz, tw, wallCol, roofCol, s, hipRoof);
  if (extra) return { yr: extra };
  if (top === 'onion') {
    B.cyl(0, topY, tz, tw * 0.36, 1.6, wallCol, 12);
    B.sphere(0, topY + 2.4, tz, tw * 0.46, tw * 0.5, tw * 0.46, '#3f7a5a', { proto: P.sph2 });
    B.cone(0, topY + 2.9, tz, tw * 0.22, 1.8, '#3f7a5a', 12);
    B.sphere(0, topY + 4.8, tz, 0.18, 0.18, 0.18, '#d9b44a');
  } else if (top === 'campanile') {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.boxB(dx * (tw / 2 - 0.35), topY, tz + dz * (tw / 2 - 0.35), 0.6, 2.2, 0.6, wallCol);
    B.box(0, topY + 1.2, tz, 0.6, 0.8, 0.6, '#b8903a');
    B.boxB(0, topY + 2.2, tz, tw + 0.2, 0.35, tw + 0.2, '#e9dfcc');
    B.cone(0, topY + 2.55, tz, tw * 0.74, tw * 0.55, s.snow ? SNOW : roofCol, 4);
  } else {
    B.cone(0, topY, tz, tw * 0.74, tw * rng.range(2.2, 3), s.snow ? SNOW : roofCol, 4);
    const sy = topY + tw * 2.6;
    B.box(0, sy + 0.8, tz, 0.08, 1.2, 0.08, '#d9b44a'); B.box(0, sy + 1.05, tz, 0.5, 0.08, 0.08, '#d9b44a');
  }
  return { yr: topY + tw * 2.6 };
}

function buildWindmill(B, b, s, ctx, T, rng, anim, matsFactory) {
  const style = T.mill;
  if (style === 'greek') return greekWindmill(B, b, s, ctx, rng, anim);
  const wall = T.millWall, cap = T.millCap;
  let hubY, hubZ;
  if (style === 'post') {
    for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) B.box(dx * 0.6, 1.0, dz * 0.6, 0.18, 2.4, 0.18, '#6a4a32', { rx: dz * 0.35, rz: -dx * 0.35 });
    B.cyl(0, -ctx.drop, 0, 0.3, ctx.drop + 3, '#6a4a32', 8);
    B.mat = TEX.wood; B.boxB(0, 2.6, 0, 3.4, 4.6, 4.2, wall); B.mat = 0;
    for (const F of faceList(3.4, 4.2)) { B.push(F.x, 0, F.z, F.rot); wallDetail(B, 'wood', F.len, 2.6, 4.6, s, wall, [], false); B.pop(); }
    B.push(0, 0, 0, -Math.PI / 2); gableRoof(B, 4.2, 3.4, 7.2, { mat: 'slate', color: cap, pitch: 0.9, ov: 0.3 }, s, wall, 'wood', { barge: true }); B.pop();
    B.box(0, 1.6, -3.0, 0.8, 0.08, 3.4, '#6a4a32', { rx: 0.75 });
    hubY = 6.4; hubZ = 2.3;
  } else {
    const smock = style === 'smock';
    const r0 = smock ? 3.2 : 2.9, r1 = smock ? 1.9 : 2.1, H = rng.range(8.5, 10.5);
    const baseH = smock ? 2.6 : 0.4;
    B.mat = TEX.stone; B.cyl(0, -ctx.drop, 0, r0 + 0.35, ctx.drop + 0.4, s.plinthCol, 12); B.mat = 0;
    if (smock) { B.mat = TEX.brick; B.cyl(0, 0.4, 0, r0 + 0.3, baseH - 0.4, '#8a4a3a', 8); B.mat = 0; B.cyl(0, baseH, 0, r0 + 1.3, 0.15, '#5a4a3a', 8); }
    B.mat = smock ? TEX.wood : TEX.plaster;
    B.taper(0, baseH, 0, r0, r1, H, wall, smock ? 8 : 12);
    B.mat = 0;
    B.sphere(0, baseH + H - 0.05, 0, r1 * 1.18, 1.7, r1 * 1.18, s.snow ? SNOW : cap, { proto: P.dome });
    B.push(0, 0, r0 + 0.02);
    doorAt(B, 0, smock ? 0.4 : 0.4, { ...s, door: '#6a4430' }, { w: 1.1, h: 2.0 });
    B.pop();
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + 0.8, y = baseH + 2 + k * 2.4, rr = r0 - (r0 - r1) * ((y - baseH) / H);
      B.push(Math.sin(a) * rr, 0, Math.cos(a) * rr, a);
      windowAt(B, 0, y, 0.55, 0.7, { ...s, shutters: false }, { lit: true, noShutters: true });
      B.pop();
    }
    hubY = baseH + H + 0.2; hubZ = r1 + 0.5;
  }
  B.box(0, hubY, hubZ - 0.6, 0.35, 0.35, 1.6, '#4a3a2e');
  // sails: their own little mesh so they can turn
  const SB = new Builder(B.rng);
  const len = 7.2, cloth = T === null ? '#f4ecd8' : '#f6eedc';
  SB.cyl(0, 0, 0, 0.3, 0.5, '#4a3a2e', 8, { rx: Math.PI / 2 });
  for (let k = 0; k < 4; k++) {
    SB.push(0, 0, 0.25, 0, 0, k * Math.PI / 2);
    SB.box(0, len / 2, 0, 0.18, len, 0.16, '#6a4a32');
    for (const x of [0.28, 1.35]) SB.box(x, len / 2 + 0.6, 0.04, 0.06, len - 1.2, 0.06, '#8a6a4a');
    for (let y = 1.4; y < len; y += 0.45) SB.box(0.8, y, 0.05, 1.2, 0.05, 0.05, '#8a6a4a');
    if (rng() < 0.75) SB.box(0.82, len / 2 + 0.7, 0.08, 1.05, len - 1.8, 0.03, cloth);
    SB.pop();
  }
  anim.push({ builder: SB, local: [0, hubY, hubZ + 0.25], axis: 'z', speed: rng.range(0.45, 0.8) * (rng() < 0.5 ? 1 : -1) });
  return { yr: hubY + len };
}

function buildWatermill(B, b, s, ctx, rng, anim) {
  const res = buildHouse(B, b, { ...s, massing: 'simple', porch: false, awning: null }, ctx, rng);
  // wheel on the river side (local +x)
  const WB = new Builder(B.rng);
  const R = 2.3, wood = '#6a4a32';
  for (const zx of [-0.45, 0.45]) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, a2 = (k + 1) / 16 * Math.PI * 2;
      const x1 = Math.cos(a) * R, y1 = Math.sin(a) * R, x2 = Math.cos(a2) * R, y2 = Math.sin(a2) * R;
      WB.box(zx, (y1 + y2) / 2, (x1 + x2) / 2, 0.12, 0.16, Math.hypot(x2 - x1, y2 - y1) + 0.05, wood, { rx: -Math.atan2(y2 - y1, x2 - x1) });
    }
  }
  for (let k = 0; k < 8; k++) WB.box(0, 0, 0, 0.1, 0.12, R * 2, shade(wood, 0.85), { rx: k * Math.PI / 8 });
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; WB.box(0, Math.sin(a) * R, Math.cos(a) * R, 1.0, 0.6, 0.08, shade(wood, 1.1), { rx: -a }); }
  WB.cyl(-0.8, 0, 0, 0.18, 1.6, '#3a3a3a', 8, { rz: -Math.PI / 2 });
  anim.push({ builder: WB, local: [b.w / 2 + 0.9, 1.1, 0], axis: 'x', speed: -0.7 });
  return res;
}

function buildTower(B, b, s, ctx, T, rng) {
  const round = s.themeKey === 'storybook' || s.themeKey === 'candy' || rng() < 0.35;
  const H = rng.range(10, 14), w = Math.min(b.w, 5.4);
  const stone = T.colors.stone[0];
  B.mat = TEX.stone;
  if (round) B.cyl(0, -ctx.drop, 0, w / 2, ctx.drop + H, stone, 12);
  else B.boxB(0, -ctx.drop, 0, w, ctx.drop + H, w, stone);
  B.mat = 0;
  for (let k = 0; k < 3; k++) { const a = k * 2.2; B.push(Math.sin(a) * w / 2, 0, Math.cos(a) * w / 2, a); B.box(0, 3 + k * 3.2, 0.03, 0.4, 0.9, 0.1, DARK, { bucket: 'glassLit' }); B.pop(); }
  B.push(0, 0, w / 2); doorAt(B, 0, 0.1, { ...s, door: '#5a3d2b', trim: '#b8b0a0' }, { w: 1.1, h: 2.1 }); B.pop();
  if (rng() < 0.5) {
    if (round) B.cone(0, H, 0, w / 2 + 0.5, w * 1.2, s.snow ? SNOW : s.roof.color, 12); else B.cone(0, H, 0, w * 0.78, w * 1.1, s.snow ? SNOW : s.roof.color, 4);
    B.box(0, H + w * 1.2 + 0.3, 0, 0.05, 0.8, 0.05, '#555'); B.box(0.25, H + w * 1.2 + 0.55, 0, 0.5, 0.3, 0.02, '#e63946');
  } else {
    B.mat = TEX.stone;
    if (round) B.cyl(0, H, 0, w / 2 + 0.3, 0.5, stone, 12); else B.boxB(0, H, 0, w + 0.5, 0.5, w + 0.5, stone);
    const n = round ? 10 : 12;
    for (let k = 0; k < n; k++) {
      if (round) { const a = k / n * Math.PI * 2; B.boxB(Math.cos(a) * (w / 2 + 0.05), H + 0.5, Math.sin(a) * (w / 2 + 0.05), 0.6, 0.7, 0.5, stone, { ry: -a }); }
      else { const side = k % 4, t = (Math.floor(k / 4) + 0.5) / 3 - 0.5; const o = w / 2 + 0.05; const [x, z] = side === 0 ? [t * w, o] : side === 1 ? [t * w, -o] : side === 2 ? [o, t * w] : [-o, t * w]; B.boxB(x, H + 0.5, z, 0.7, 0.7, 0.7, stone); }
    }
    B.mat = 0;
    B.box(0, H + 1.6, 0, 0.05, 2.2, 0.05, '#555'); B.box(0.35, H + 2.4, 0, 0.7, 0.45, 0.02, '#e63946');
  }
  return { yr: H + 3 };
}

function buildLighthouse(B, b, s, ctx, rng, anim) {
  const H = rng.range(11, 14), r0 = 2.1, r1 = 1.5;
  B.mat = TEX.stone; B.cyl(0, -ctx.drop, 0, r0 + 0.6, ctx.drop + 0.5, '#b8b0a0', 12); B.mat = 0;
  B.taper(0, 0.5, 0, r0, r1, H, '#fbfaf6', 16);
  for (let k = 0; k < 3; k++) {
    const y0 = 0.5 + H * (0.18 + k * 0.28), t = y0 / H;
    const rr = r0 - (r0 - r1) * ((y0 - 0.5) / H) + 0.02;
    B.taper(0, y0, 0, rr, rr - (r0 - r1) * (1.4 / H), 1.4, '#d9463a', 16);
  }
  B.cyl(0, 0.5 + H, 0, r1 + 0.6, 0.2, '#3a3a3a', 16);
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; B.box(Math.cos(a) * (r1 + 0.5), 0.5 + H + 0.6, Math.sin(a) * (r1 + 0.5), 0.05, 0.8, 0.05, '#3a3a3a'); }
  B.cyl(0, 0.5 + H + 0.2, 0, 1.05, 1.7, '#fff2c0', 12, { bucket: 'glassLit' });
  B.cone(0, 0.5 + H + 1.9, 0, 1.35, 1.3, '#d9463a', 12);
  B.sphere(0, 0.5 + H + 3.3, 0, 0.2, 0.2, 0.2, '#3a3a3a');
  B.glow(0, 0.5 + H + 1.0, 0, 5, '#fff1b8');
  B.push(0, 0, r0); doorAt(B, 0, 0.5, { ...s, door: '#2f5e7e', trim: '#fbfaf6' }, {}); B.pop();
  anim.push({ beam: true, local: [0, 0.5 + H + 1.0, 0] });
  return { yr: H + 3.5 };
}

// ------------------------------------------------------------------ bakery, school, castle
function buildBakery(B, b, s, ctx, rng) {
  const res = buildHouse(B, b, s, ctx, rng);
  // round brick bread oven built onto the back, with its own smoking chimney and a glowing mouth
  const ox = (rng() < 0.5 ? -1 : 1) * Math.max(0, b.w / 2 - 1.5), oz = -b.d / 2 - 0.85, oy = s.plinth + 0.8;
  B.mat = TEX.brick;
  B.cyl(ox, -ctx.drop, oz, 1.3, ctx.drop + oy, '#b8583f', 12);
  B.mat = 0;
  B.sphere(ox, oy, oz, 1.3, 1.15, 1.3, s.snow ? SNOW : '#c26a4a', { proto: P.dome });
  B.box(ox, oy - 0.35, oz - 1.28, 0.75, 0.55, 0.08, '#ff9a3a', { bucket: 'glow' });
  B.add(P.halfCyl, ox, oy - 0.08, oz - 1.28, 0.75, 0.08, 0.75, '#ff9a3a', -Math.PI / 2, 0, 0, 'glow');
  B.glow(ox, oy - 0.2, oz - 1.6, 1.3, '#ffb060');
  B.mat = TEX.brick;
  B.boxB(ox, oy + 0.6, oz + 0.35, 0.5, 3.2, 0.5, '#a4533c');
  B.mat = 0;
  B.boxB(ox, oy + 3.8, oz + 0.35, 0.64, 0.12, 0.64, s.snow ? SNOW : '#6a625a');
  B.smokeAt(ox, oy + 4.3, oz + 0.35);
  // hanging sign with a golden loaf
  const sx = b.doorX + (b.doorX > 0 ? -1.5 : 1.5), sy = s.plinth + Math.min(s.floorH, 2.9) + 0.55;
  B.box(sx, sy + 0.2, b.d / 2 + 0.6, 0.08, 0.08, 1.1, '#2e2e2e');
  B.box(sx, sy - 0.25, b.d / 2 + 0.95, 0.08, 0.7, 0.9, '#6a4430');
  for (const side of [-1, 1]) {
    B.sphere(sx + side * 0.07, sy - 0.25, b.d / 2 + 0.95, 0.07, 0.2, 0.36, '#d9993f');
    for (const k of [-1, 0, 1]) B.box(sx + side * 0.13, sy - 0.18, b.d / 2 + 0.95 + k * 0.15, 0.02, 0.05, 0.1, '#f4dca0', { rx: 0.5 });
  }
  return res;
}

function buildSchool(B, b, s, ctx, T, rng) {
  const yardW = b.yardW || 0, side = b.yardSide || 1;
  const bw = b.w - yardW, bx = -side * yardW / 2;
  const sb = { ...b, w: bw, doorX: 0 };
  const ss = { ...s, canopy: false, doorLamp: true, awning: null };
  B.push(bx, 0, 0);
  const res = buildHouse(B, sb, ss, ctx, rng);
  // name board over the door
  const yb = s.plinth + 2.55;
  B.box(0, yb, b.d / 2 + 0.14, 2.6, 0.4, 0.08, '#fbf7ec');
  B.box(0, yb, b.d / 2 + 0.1, 2.8, 0.52, 0.06, '#6a4430');
  for (let k = 0; k < 6; k++) B.box(-0.95 + k * 0.38, yb, b.d / 2 + 0.19, 0.24, 0.18, 0.02, '#2a4a6a');
  // bell cupola on the ridge (not on Japanese schools)
  const cy = res.yr - 0.35, wc = s.wallCols[0];
  if (!s.wafu) {
  B.mat = TEX.plaster; B.boxB(0, cy - 0.6, 0, 1.5, 1.1, 1.5, wc); B.mat = 0;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.boxB(dx * 0.6, cy + 0.5, dz * 0.6, 0.14, 1.2, 0.14, s.trim);
  B.taper(0, cy + 0.8, 0, 0.36, 0.14, 0.55, '#d9b44a', 12);
  B.sphere(0, cy + 0.78, 0, 0.1, 0.1, 0.1, '#8a6a2a');
  B.box(0, cy + 1.75, 0, 1.6, 0.12, 1.6, s.trim);
  B.cone(0, cy + 1.8, 0, 1.2, 1.3, s.snow ? SNOW : s.roof.color, 4);
  B.box(0, cy + 3.3, 0, 0.05, 0.6, 0.05, '#555');
  B.box(0.22, cy + 3.45, 0, 0.44, 0.3, 0.02, '#e63946');
  }
  B.pop();
  if (!yardW) return res;
  // playground with a fence, swings, a slide and a see-saw
  const yx = side * (b.w / 2 - yardW / 2), yw = yardW - 0.6, yd = b.d - 0.4;
  B.box(yx, 0.04, 0, yw, 0.08, yd, s.snow ? SNOW : '#dcc89c');
  const fence = s.themeKey === 'nordic' || s.themeKey === 'candy' ? '#fbfaf6' : '#f4efe4';
  const runs = [[yx, yd / 2, yw, 0], [yx, -yd / 2, yw, 0], [yx + side * yw / 2, 0, yd, Math.PI / 2]];
  for (const [fx, fz, len, rot] of runs) {
    B.push(fx, 0, fz, rot);
    const gate = fz > 0 && rot === 0;
    for (let x = -len / 2; x <= len / 2 + 0.01; x += 0.45) { if (gate && Math.abs(x) < 0.8) continue; B.boxB(x, 0, 0, 0.09, 0.95, 0.06, fence); }
    for (const y of [0.35, 0.75]) {
      if (gate) for (const sd of [-1, 1]) B.box(sd * (len / 4 + 0.4), y, 0, len / 2 - 0.8, 0.07, 0.05, fence);
      else B.box(0, y, 0, len, 0.07, 0.05, fence);
    }
    B.pop();
  }
  const bright = ['#e63946', '#2f7fb0', '#ffc94a', '#3fb58f'];
  // swings
  B.push(yx, 0, -yd * 0.22);
  for (const sd of [-1, 1]) for (const lean of [-1, 1]) B.boxB(sd * 1.6, 0, lean * 0.45, 0.12, 2.5, 0.12, bright[1], { rx: lean * 0.18 });
  B.box(0, 2.45, 0, 3.4, 0.14, 0.14, bright[1]);
  for (const sx2 of [-0.7, 0.7]) {
    for (const r of [-0.22, 0.22]) B.box(sx2 + r, 1.55, 0, 0.03, 1.8, 0.03, '#555');
    B.box(sx2, 0.62, 0, 0.6, 0.06, 0.28, bright[0]);
  }
  B.pop();
  // slide
  B.push(yx - side * yw * 0.2, 0, yd * 0.22, side * Math.PI / 2);
  for (const sd of [-1, 1]) B.boxB(sd * 0.35, 0, -1.1, 0.08, 1.9, 0.08, bright[2]);
  for (let y = 0.35; y < 1.8; y += 0.35) B.box(0, y, -1.1, 0.7, 0.05, 0.08, bright[2]);
  B.box(0, 1.85, -0.85, 0.8, 0.08, 0.5, bright[2]);
  B.box(0, 1.0, 0.35, 0.6, 0.06, 2.6, bright[3], { rx: 0.62 });
  for (const sd of [-1, 1]) B.box(sd * 0.32, 1.12, 0.35, 0.05, 0.2, 2.6, bright[3], { rx: 0.62 });
  B.pop();
  // see-saw
  B.push(yx + side * yw * 0.22, 0, yd * 0.22, Math.PI / 2);
  B.cone(0, 0, 0, 0.3, 0.5, '#6a4a32', 4);
  B.box(0, 0.45, 0, 0.3, 0.06, 3.0, bright[0], { rx: 0.18 });
  B.pop();
  return res;
}

function buildCastle(B, b, s, ctx, T, rng) {
  const C = T.castle || { wall: T.colors.stone[0], roof: T.church.roof, top: 'cone', flag: '#e63946' };
  const S = Math.min(b.w, b.d), h = S / 2;
  const wall = C.wall, roofC = s.snow ? SNOW : C.roof, cone = C.top === 'cone';
  const tex = C.kind === 'brick' ? TEX.brick : C.kind === 'plaster' ? TEX.plaster : TEX.stone;
  const wallH = 5.5, wallT = 1.3, tR = clamp(S * 0.1, 1.8, 2.6), tH = wallH + 4;
  const cs = { ...s, shutters: false, trim: C.trim || '#e9dfcc', door: '#6a4430' };
  const flag = (x, y, z, big = 1) => {
    B.cyl(x, y, z, 0.05, 2.2 * big, '#555', 6);
    B.box(x + 0.45 * big, y + 1.85 * big, z, 0.9 * big, 0.5 * big, 0.03, C.flag);
  };
  const merlons = (len, y, z) => { for (let x = -len / 2 + 0.45; x < len / 2 - 0.2; x += 1.2) B.boxB(x, y, z, 0.62, 0.75, 0.5, wall); };
  const roundTop = (x, z, r, y) => {
    B.cyl(x, y - 0.4, z, r + 0.3, 0.5, shade(wall, 0.92), 12);
    if (C.top === 'pagoda') { B.push(x, 0, z); hipRoof(B, r * 2 + 0.6, r * 2 + 0.6, y, { pitch: 0.5, ov: 0.6, color: C.roof, mat: 'tile' }, { ...s, flare: true }); B.pop(); }
    else if (cone) { B.cone(x, y + 0.1, z, r + 0.45, r * 2.8, roofC, 12); flag(x, y + r * 2.8, z, r / 2.2); }
    else {
      const n = 10;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; B.boxB(x + Math.cos(a) * (r + 0.1), y + 0.1, z + Math.sin(a) * (r + 0.1), 0.55, 0.7, 0.45, wall, { ry: -a }); }
      flag(x, y + 0.1, z, 0.8);
    }
  };
  // courtyard floor
  B.box(0, 0.04, 0, S - 2 * wallT, 0.08, S - 2 * wallT, s.snow ? SNOW : '#c4b9a2');
  // curtain walls with battlements and arrow slits
  for (const F of faceList(S, S)) {
    B.push(F.x, 0, F.z, F.rot);
    B.mat = tex; B.boxB(0, -ctx.drop, -wallT / 2, F.len, ctx.drop + wallH, wallT, wall); B.mat = 0;
    merlons(F.len - 2 * tR, wallH, -0.25);
    for (let x = -F.len / 2 + tR + 1.5; x < F.len / 2 - tR - 1; x += 3.2) {
      if (F.id === 'front' && Math.abs(x) < 3.2) continue;
      B.box(x, wallH * 0.55, 0.02, 0.18, 1.0, 0.06, DARK);
    }
    B.pop();
  }
  // corner towers
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = dx * (h - 0.3), z = dz * (h - 0.3);
    B.mat = tex; B.cyl(x, -ctx.drop, z, tR, ctx.drop + tH, wall, 12); B.mat = 0;
    for (let k = 0; k < 2; k++) {
      const a = Math.atan2(dx, dz) + (k - 0.5) * 0.6;
      B.push(x + Math.sin(a) * tR, 0, z + Math.cos(a) * tR, a);
      B.box(0, 3.4 + k * 2.6, 0.02, 0.35, 0.8, 0.08, '#34506a', { bucket: 'glassLit' });
      B.pop();
    }
    roundTop(x, z, tR, tH);
  }
  // gatehouse: two round towers either side of a big arched wooden gate
  B.push(0, 0, h);
  const gw = 2.6, gh = 3.2;
  B.mat = tex; B.boxB(0, -ctx.drop, 0.1, gw + 2.2, ctx.drop + wallH + 1.2, 1.2, wall); B.mat = 0;
  merlons(gw + 2.2, wallH + 1.2, 0.35);
  B.box(0, gh / 2 + 0.1, 0.72, gw, gh, 0.08, '#6a4430');
  B.add(P.halfCyl, 0, gh + 0.1, 0.72, gw, 0.08, gw, '#6a4430', -Math.PI / 2);
  for (let x = -gw / 2 + 0.3; x < gw / 2; x += 0.45) B.box(x, gh / 2 + 0.3, 0.78, 0.05, gh + 0.2, 0.03, shade('#6a4430', 0.75));
  B.add(P.halfCyl, 0, gh + 0.1, 0.7, gw + 0.5, 0.1, gw + 0.5, shade(wall, 1.1), -Math.PI / 2);
  for (const sd of [-1, 1]) {
    const r2 = 1.5;
    B.mat = tex; B.cyl(sd * (gw / 2 + 1.6), -ctx.drop, 0.4, r2, ctx.drop + wallH + 2.6, wall, 12); B.mat = 0;
    roundTop(sd * (gw / 2 + 1.6), 0.4, r2, wallH + 2.6);
  }
  B.pop();
  // the keep at the back, with little corner turrets
  const kw = S * 0.4, kd = S * 0.3, kh = rng.range(11, 14), kz = -h + wallT + kd / 2 + 0.6;
  const kc = C.keep || wall;
  B.push(0, 0, kz);
  const tall = C.top !== 'pagoda';   // the Japanese keep is built by castleKeep instead
  if (tall) { B.mat = C.keep ? TEX.plaster : tex; B.boxB(0, 0, 0, kw, kh, kd, kc); B.mat = 0; }
  if (tall) B.box(0, kh - 0.1, 0, kw + 0.3, 0.25, kd + 0.3, cs.trim);
  for (const F of tall ? faceList(kw, kd) : []) {
    B.push(F.x, 0, F.z, F.rot);
    const n = Math.max(1, Math.floor(F.len / 3));
    for (const y of [kh * 0.35, kh * 0.62]) for (let i = 0; i < n; i++) windowAt(B, -F.len / 2 + (i + 0.5) * F.len / n, y, 0.8, 1.3, cs, { lit: rng() < 0.6, noShutters: true });
    if (F.id === 'front') {
      doorAt(B, 0, 0.1, cs, { w: 1.6, h: 2.6 });
      B.add(P.halfCyl, 0, 2.7, 0.08, 1.6, 0.06, 1.6, cs.door, -Math.PI / 2);
    }
    B.pop();
  }
  let top = kh;
  if (C.top === 'pagoda') {
    top = castleKeep(B, kw, kd, kh, C, s, hipRoof);
  } else if (cone) {
    const info = hipRoof(B, kw, kd, kh, { pitch: 1.4, ov: 0.35, color: C.roof, mat: 'slate' }, s);
    top = info.yr;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = dx * (kw / 2), z = dz * (kd / 2);
      B.mat = C.keep ? TEX.plaster : tex; B.cyl(x, kh - 3, z, 0.8, 4.2, kc, 12); B.mat = 0;
      B.cone(x, kh + 1.2, z, 1.05, 2.8, roofC, 12);
    }
    flag(0, top, 0, 1.3);
  } else {
    B.box(0, kh + 0.1, 0, kw - 0.1, 0.1, kd - 0.1, '#9a8f80');
    for (const F of faceList(kw, kd)) { B.push(F.x, 0, F.z, F.rot); merlons(F.len, kh, -0.25); B.pop(); }
    B.mat = tex; B.cyl(kw / 2 - 1.2, kh, -kd / 2 + 1.2, 1.1, 3.2, kc, 12); B.mat = 0;
    roundTop(kw / 2 - 1.2, -kd / 2 + 1.2, 1.1, kh + 3.2);
    top = kh + 5;
  }
  B.pop();
  return { yr: top + 2 };
}

// ------------------------------------------------------------------ entry point
export const H = { TEX, texFor, faceList, windowAt, hipRoof };

export function buildBuilding(B, b, s, T, rng, anim) {
  B.push(b.x, b.y, b.z, b.rot);
  B.ao = b.y;
  const ctx = { drop: Math.max(0.3, b.y - b.minH + 0.35) };
  let res;
  if (s.architecture === 'savanna') res = buildSavannaBuilding(B, b, s, ctx, T, rng);
  else switch (b.kind) {
    case 'church': res = buildChurch(B, b, s, ctx, T, rng, false); break;
    case 'chapel': res = buildChurch(B, b, s, ctx, T, rng, true); break;
    case 'barn': res = buildBarn(B, b, s, ctx, T, rng); break;
    case 'shed': res = buildShed(B, b, s, ctx, rng); break;
    case 'windmill': res = buildWindmill(B, b, s, ctx, T, rng, anim); break;
    case 'watermill': res = buildWatermill(B, b, s, ctx, rng, anim); break;
    case 'tower': res = buildTower(B, b, s, ctx, T, rng); break;
    case 'lighthouse': res = buildLighthouse(B, b, s, ctx, rng, anim); break;
    case 'bakery': res = buildBakery(B, b, s, ctx, rng); break;
    case 'school': res = buildSchool(B, b, s, ctx, T, rng); break;
    case 'castle': res = buildCastle(B, b, s, ctx, T, rng); break;
    case 'markethall': res = buildMarketHall(B, b, s, ctx, T, rng, H); break;
    case 'ruins': res = buildRuins(B, b, s, ctx, T, rng, H); break;
    default: res = buildHouse(B, b, s, ctx, rng);
  }
  // animated parts need their world placement
  for (const a of anim) {
    if (a.world) continue;
    const v = new THREE.Vector3(...a.local).applyMatrix4(B.top());
    a.world = v; a.rotY = b.rot;
  }
  B.ao = null;
  B.pop();
  b.height = (res && res.yr) || 8;
  return res;
}
