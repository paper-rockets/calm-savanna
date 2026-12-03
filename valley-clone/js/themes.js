// Looks ("styles"), seasons, village types and village names.
// Colours are picked to feel like a storybook film: warm creams, clean whites, bright roofs, lush greens.
import { MORE_THEMES, MORE_NAMES } from './themes_more.js';
import { cozyTheme } from './cozy-palette.js';

export const THEMES = {
  meadow: {
    label: 'Countryside meadows',
    wallKinds: { plaster: 6, stone: 3, timber: 1 },
    colors: {
      plaster: ['#fbf3e1', '#f6e7c8', '#fff8ec', '#f3dcb4', '#f8e9d0', '#efe3cf', '#f2c9b4', '#eeb8a0', '#f4d4d0', '#cfe0c0', '#b9d3c4', '#bcd3e0', '#f3e08c', '#e8c27a', '#d8b8d0', '#e4d0a8'],
      stone: ['#d2c4a8', '#c7b89a', '#dccfb5', '#bfb29a', '#b8b4a6', '#c9b8a0', '#a8a89a', '#d8c09a'],
      brick: ['#c9694e', '#d07a58'],
      wood: ['#9a6a45', '#8a5d3b'],
      timberFill: ['#fbf3e1', '#f6e7c8'],
    },
    timber: '#5a3c2a',
    plinth: '#a89f8e',
    roofMats: { tile: 6, slate: 2, thatch: 1 },
    roofColors: {
      tile: ['#d9573b', '#e2693f', '#c94f35', '#e07b48', '#cf5e3e', '#a8492f', '#8a4a3a', '#b8704a', '#7a5a4a'],
      slate: ['#51708a', '#5a7f8f', '#4d6275', '#5a5f78', '#4f7a72', '#6a6a72'],
      thatch: ['#d6b36a', '#c9a45e'],
    },
    roofTypes: { gable: 6, hip: 3, mansard: 1, flat: 1.5 },
    pitch: [0.8, 1.1], overhang: [0.35, 0.6], frontGable: 0.12,
    trim: ['#fffaf0', '#f4efe4'],
    shutters: ['#3f7d6b', '#4f86b8', '#2f6d9e', '#8fb07a', '#b8453c', '#e0a43a'], shutterP: 0.55,
    doors: ['#7a4a2e', '#2f6d9e', '#a8413a', '#3f7d6b', '#e0a43a'],
    boxP: 0.45, climberP: 0.3, climbers: ['#e0457a', '#f07f9f', '#ffffff', '#b06ad0'],
    porchP: 0.18, dormerP: 0.35, balconyP: 0.04, stairP: 0, jettyP: 0.1,
    winW: [0.95, 1.15], winH: [1.2, 1.45], winSpacing: 2.5,
    flowers: ['#e63946', '#ffffff', '#f7a1c4', '#ffc94a', '#9b7fe0', '#ff8c42'],
    barn: { walls: ['#b5412f', '#9a6a45', '#d2c4a8'], roofs: ['#51708a', '#8c4a32', '#5b5b5b'] },
    trees: { village: { round: 5, fruit: 2, poplar: 1, cone: 1 }, forest: { round: 6, oak: 3, cone: 2, birch: 1 } },
    road: 'dirt', street: 'gravel', square: 'cobble',
    crops: { wheat: 4, barley: 2, plowed: 2, greens: 2, pasture: 4, hay: 2, sunflower: 1.5, orchard: 1.5 },
    fieldEdge: { hedge: 4, fence: 2, none: 2 }, gardenEdge: { hedge: 3, fence: 2, picket: 3, stone: 1 },
    boats: ['#ffffff', '#2f6d9e', '#b8453c', '#3f7d6b', '#e0a43a'],
    church: { walls: '#e9dfc8', kind: 'plaster', roof: '#51708a', top: 'spire' },
    castle: { wall: '#d8ccb2', roof: '#51708a', top: 'cone', flag: '#e63946' },
    lamp: 'iron', mill: 'tower', millWall: '#fbf3e1', millCap: '#8c5a3a',
    streetTrees: 0.1, awnings: [['#2f6d9e', '#ffffff'], ['#b8453c', '#ffffff'], ['#3f7d6b', '#fff3d6']],
  },
  seaside: {
    label: 'Harbour town',
    wallKinds: { plaster: 8, brick: 2 },
    colors: {
      plaster: ['#f6d58c', '#f3b98a', '#e98a6b', '#a9cfd9', '#f7ecd2', '#cfe2b0', '#f2c2c2', '#fff4e0', '#e7c9a8'],
      stone: ['#cbbfa8', '#b8ad98'],
      brick: ['#b9573f', '#c46a4a', '#a64a38'],
      wood: ['#8a5d3b'],
    },
    timber: '#4a3526', plinth: '#8f877c',
    roofMats: { tile: 6, slate: 3, copper: 1 },
    roofColors: {
      tile: ['#c44a32', '#d4623c', '#b83e2e', '#9a4a36'],
      slate: ['#3e6f78', '#46596e', '#36505c', '#5c4a6e'],
      copper: ['#5fa58c', '#6bb39a'],
    },
    roofTypes: { gable: 5, hip: 3, mansard: 2, flat: 2 },
    pitch: [0.9, 1.25], overhang: [0.25, 0.4], frontGable: 0.35,
    trim: ['#ffffff', '#fbf4e8'],
    shutters: ['#2f5e7e', '#3f7d6b'], shutterP: 0.2,
    doors: ['#2f5e7e', '#7a3a2e', '#3f7d6b', '#5a3d2b', '#c9892e'],
    boxP: 0.4, climberP: 0.15, climbers: ['#e0457a', '#ffffff'],
    porchP: 0.05, dormerP: 0.5, balconyP: 0.1, stairP: 0, jettyP: 0,
    winW: [0.85, 1.05], winH: [1.35, 1.6], winSpacing: 2.1,
    flowers: ['#e63946', '#ffffff', '#ffc94a', '#f7a1c4'],
    barn: { walls: ['#b9573f', '#8a5d3b'], roofs: ['#46596e'] },
    trees: { village: { round: 5, poplar: 2, fruit: 1 }, forest: { round: 4, cone: 4, birch: 2 } },
    road: 'gravel', street: 'cobble', square: 'cobble',
    crops: { wheat: 3, pasture: 4, hay: 2, greens: 2, plowed: 1 },
    fieldEdge: { stone: 2, fence: 2, none: 3 }, gardenEdge: { fence: 2, picket: 2, stone: 2 },
    boats: ['#ffffff', '#c44a32', '#2f5e7e', '#f6d58c', '#3f7d6b'],
    church: { walls: '#f7ecd2', kind: 'plaster', roof: '#5fa58c', top: 'spire' },
    castle: { wall: '#e9dcc2', roof: '#3e6f78', top: 'cone', flag: '#2f5e7e' },
    lamp: 'iron', mill: 'tower', millWall: '#f7ecd2', millCap: '#46596e',
    streetTrees: 0.15, awnings: [['#c44a32', '#ffffff'], ['#2f5e7e', '#ffffff'], ['#3f7d6b', '#fff3d6'], ['#e0a43a', '#ffffff']],
  },
  storybook: {
    label: 'Storybook timber',
    wallKinds: { timber: 7, plaster: 2, stone: 1 },
    colors: {
      plaster: ['#fbf1dc', '#f5e3c3', '#fff6e6', '#f2d0c0', '#d8e4c8', '#c8dce4', '#f0dc9c', '#e4cfe0'],
      stone: ['#c9bda3', '#b7aa90', '#a8a898'],
      brick: ['#b0583f'],
      wood: ['#8a5d3b'],
      timberFill: ['#fbf1dc', '#f5e3c3', '#fff6e6', '#f2d9b8', '#f7e8d2'],
    },
    timber: '#4e3322', plinth: '#9a917f',
    roofMats: { thatch: 3, tile: 4, slate: 2 },
    roofColors: {
      thatch: ['#d4ad62', '#c9a15a', '#dcbb74'],
      tile: ['#b9503a', '#a8473a', '#c75e3e'],
      slate: ['#4f6a86', '#5d5f86'],
    },
    roofTypes: { gable: 7, hip: 2, flat: 1 },
    pitch: [1.1, 1.6], overhang: [0.3, 0.5], frontGable: 0.3,
    trim: ['#f4ead6'],
    shutters: ['#3f6d4e', '#8a3a2e'], shutterP: 0.2,
    doors: ['#5a3a26', '#3f6d4e', '#8a3a2e'],
    boxP: 0.5, climberP: 0.4, climbers: ['#e0457a', '#f5a0c0', '#ffffff', '#ffb347'],
    porchP: 0.1, dormerP: 0.45, balconyP: 0.02, stairP: 0, jettyP: 0.55,
    winW: [0.8, 1.0], winH: [1.0, 1.25], winSpacing: 2.3,
    flowers: ['#e63946', '#ffffff', '#f7a1c4', '#ffc94a', '#9b7fe0'],
    barn: { walls: ['#8a5d3b', '#6e4a30'], roofs: ['#d4ad62', '#4f6a86'] },
    trees: { village: { round: 5, fruit: 3, blossom: 1 }, forest: { oak: 5, round: 4, cone: 2 } },
    road: 'dirt', street: 'cobble', square: 'cobble',
    crops: { wheat: 4, pasture: 4, hay: 3, plowed: 2, greens: 2, orchard: 2 },
    fieldEdge: { hedge: 5, fence: 2, none: 1 }, gardenEdge: { hedge: 4, picket: 2, fence: 2 },
    boats: ['#8a5d3b', '#ffffff', '#3f6d4e'],
    church: { walls: '#c9bda3', kind: 'stone', roof: '#4f6a86', top: 'spire' },
    castle: { wall: '#c9bda3', roof: '#4f6a86', top: 'cone', flag: '#8a3a2e', keep: '#fbf1dc' },
    lamp: 'iron', mill: 'post', millWall: '#8a5d3b', millCap: '#6e4a30',
    streetTrees: 0, awnings: [['#8a3a2e', '#f4ead6'], ['#3f6d4e', '#f4ead6']],
  },
  alpine: {
    label: 'Alpine',
    wallKinds: { plaster: 5, stone: 3, wood: 2 },
    upperWood: 0.8,
    colors: {
      plaster: ['#fbf8f0', '#f5efe2', '#fff9ee', '#efe0c8', '#e8d8c0', '#dcd4c4'],
      stone: ['#b9b3a7', '#a8a397', '#c4beb2', '#b0a898'],
      brick: ['#b0583f'],
      wood: ['#8b5a33', '#7a4c2a', '#9a6a40', '#6f4527'],
    },
    timber: '#5a3a22', plinth: '#8f8a80',
    roofMats: { shingle: 5, slate: 3 },
    roofColors: { shingle: ['#6b5344', '#5d4638', '#7a6050'], slate: ['#5e6670', '#4f5760'] },
    roofTypes: { gable: 9, hip: 1 },
    pitch: [0.42, 0.6], overhang: [0.9, 1.4], frontGable: 0.75,
    trim: ['#fbf8f0'],
    shutters: ['#3f7a4a', '#b8453c', '#2f5e8e'], shutterP: 0.7,
    doors: ['#6f4527', '#3f7a4a', '#8b5a33'],
    boxP: 0.85, climberP: 0.05, climbers: ['#e63946'],
    porchP: 0.05, dormerP: 0.05, balconyP: 0.75, stairP: 0, jettyP: 0,
    winW: [0.9, 1.05], winH: [1.05, 1.25], winSpacing: 2.2,
    flowers: ['#e63946', '#ff4d6d', '#ffffff', '#ff8c42'],
    barn: { walls: ['#7a4c2a', '#8b5a33'], roofs: ['#6b5344', '#5e6670'] },
    trees: { village: { cone: 4, round: 2, fruit: 1 }, forest: { cone: 8, round: 1, birch: 1 } },
    road: 'gravel', street: 'gravel', square: 'cobble',
    crops: { pasture: 8, hay: 4, greens: 1 },
    fieldEdge: { fence: 5, none: 3, stone: 1 }, gardenEdge: { fence: 5, picket: 1 },
    boats: ['#8b5a33', '#ffffff'],
    church: { walls: '#fbf8f0', kind: 'plaster', roof: '#6b5344', top: 'onion' },
    castle: { wall: '#e8e2d4', roof: '#6b5344', top: 'cone', flag: '#b8453c', kind: 'plaster' },
    lamp: 'wood', mill: 'post', millWall: '#7a4c2a', millCap: '#5d4638',
    streetTrees: 0, awnings: [['#b8453c', '#ffffff'], ['#3f7a4a', '#ffffff']],
  },
  mediterranean: {
    label: 'Adriatic',
    wallKinds: { plaster: 8, stone: 2 },
    colors: {
      plaster: ['#fbeed2', '#f7dcae', '#f3c99a', '#fff6e4', '#efb88f', '#f9e3c4', '#e8d0a8', '#f5d7c9'],
      stone: ['#e2cfa8', '#d6c29a', '#ecdcba'],
      brick: ['#c8704a'],
      wood: ['#8a5d3b'],
    },
    timber: '#6a4a32', plinth: '#c9b89a',
    roofMats: { tile: 1 },
    roofColors: { tile: ['#d8663c', '#e07a45', '#c95a36', '#e88b52', '#cf6a42'] },
    roofTypes: { hip: 4, gable: 4, flat: 4, mansard: 1 },
    pitch: [0.38, 0.55], overhang: [0.25, 0.4], frontGable: 0.1,
    trim: ['#fffaf0'],
    shutters: ['#2f7fb0', '#2f9a8e', '#6fa04e', '#8fb3c9', '#3f6fb8'], shutterP: 0.85,
    doors: ['#2f7fb0', '#6a4a32', '#2f9a8e'],
    boxP: 0.35, climberP: 0.45, climbers: ['#e0357a', '#d42f6e', '#ff7a45', '#b06ad0'],
    porchP: 0.05, dormerP: 0, balconyP: 0.2, stairP: 0.3, jettyP: 0,
    winW: [0.8, 0.95], winH: [1.25, 1.5], winSpacing: 2.3,
    flowers: ['#e0357a', '#ff4d6d', '#ffffff', '#ffc94a'],
    barn: { walls: ['#e2cfa8', '#d6c29a'], roofs: ['#d8663c'] },
    trees: { village: { cypress: 4, olive: 3, round: 2, lemon: 1 }, forest: { umbrella: 4, olive: 3, cypress: 3, round: 2 } },
    road: 'sand', street: 'paving', square: 'paving',
    crops: { vineyard: 4, lavender: 3, olives: 3, wheat: 2, sunflower: 2, plowed: 1 },
    fieldEdge: { stone: 4, none: 3 }, gardenEdge: { stone: 5, picket: 1 },
    boats: ['#ffffff', '#2f7fb0', '#e0a43a', '#2f9a8e', '#c44a32'],
    church: { walls: '#fbeed2', kind: 'plaster', roof: '#d8663c', top: 'campanile' },
    castle: { wall: '#e2cfa8', roof: '#d8663c', top: 'crenel', flag: '#2f7fb0' },
    lamp: 'iron', mill: 'tower', millWall: '#fff6e4', millCap: '#8a5d3b',
    streetTrees: 0.35, awnings: [['#2f7fb0', '#ffffff'], ['#e0a43a', '#ffffff'], ['#2f9a8e', '#ffffff']],
  },
  nordic: {
    label: 'Nordic',
    wallKinds: { wood: 9, plaster: 1 },
    colors: {
      plaster: ['#f4f1ea'],
      stone: ['#9f9b92'],
      brick: ['#a64a38'],
      wood: ['#b8352a', '#b8352a', '#a8302a', '#e0b24a', '#f3efe6', '#6f9ab8', '#5f8a6a', '#e8d6b0'],
    },
    timber: '#3a2a20', plinth: '#8a877f',
    roofMats: { slate: 5, tile: 3, turf: 2 },
    roofColors: { slate: ['#34383f', '#3e434b', '#2e3238'], tile: ['#9c3b2c', '#8a3428'], turf: ['#6f9a45', '#7ba84e'] },
    roofTypes: { gable: 10 },
    pitch: [0.8, 1.05], overhang: [0.35, 0.5], frontGable: 0.15,
    trim: ['#fbfaf6'],
    shutters: ['#fbfaf6'], shutterP: 0.05,
    doors: ['#3e6f5a', '#2f4f7a', '#fbfaf6', '#8a3428'],
    boxP: 0.2, climberP: 0.05, climbers: ['#ffffff'],
    porchP: 0.3, dormerP: 0.2, balconyP: 0.05, stairP: 0, jettyP: 0,
    winW: [0.85, 1.0], winH: [1.1, 1.3], winSpacing: 2.2,
    flowers: ['#ffffff', '#ffc94a', '#e63946'],
    barn: { walls: ['#b8352a', '#8a5d3b'], roofs: ['#34383f'] },
    trees: { village: { birch: 4, round: 2, cone: 2, fruit: 1 }, forest: { cone: 6, birch: 4 } },
    road: 'gravel', street: 'gravel', square: 'cobble',
    crops: { hay: 4, pasture: 5, barley: 2, greens: 1 },
    fieldEdge: { fence: 4, stone: 2, none: 2 }, gardenEdge: { picket: 5, fence: 2 },
    boats: ['#ffffff', '#b8352a', '#2f4f7a', '#e0b24a'],
    church: { walls: '#fbfaf6', kind: 'wood', roof: '#34383f', top: 'spire' },
    castle: { wall: '#a8a49a', roof: '#34383f', top: 'cone', flag: '#2f4f7a' },
    lamp: 'iron', mill: 'post', millWall: '#b8352a', millCap: '#34383f',
    streetTrees: 0, awnings: [['#b8352a', '#ffffff'], ['#2f4f7a', '#ffffff']],
  },
  dutch: {
    label: 'Tulip town (Dutch)',
    wallKinds: { brick: 8, plaster: 2 },
    colors: {
      plaster: ['#fbf8f2', '#f4efe6'],
      stone: ['#c9c2b4'],
      brick: ['#a8483a', '#94402f', '#b8583f', '#7e3a2c', '#c26a4a', '#8a4a3a'],
      wood: ['#3f5a44'],
    },
    timber: '#3a2a20', plinth: '#8a847a',
    roofMats: { tile: 6, slate: 3 },
    roofColors: { tile: ['#c05a36', '#b04d30', '#8a3e2c', '#d06a40'], slate: ['#3e4148', '#474b52'] },
    roofTypes: { gable: 10 },
    pitch: [1.2, 1.6], overhang: [0.2, 0.3], frontGable: 0.7,
    trim: ['#ffffff'],
    shutters: ['#2f6a44', '#c0392b', '#1f5a8a'], shutterP: 0.45,
    doors: ['#2f6a44', '#1f3a5a', '#7a2a22', '#e0a43a'],
    boxP: 0.3, climberP: 0.15, climbers: ['#e0457a', '#ffffff'],
    porchP: 0, dormerP: 0.2, balconyP: 0, stairP: 0, jettyP: 0,
    winW: [0.95, 1.1], winH: [1.4, 1.7], winSpacing: 2.0,
    flowers: ['#e63946', '#ffc94a', '#f7a1c4', '#ffffff', '#ff8c42'],
    barn: { walls: ['#8a4a3a', '#3f5a44'], roofs: ['#3e4148', '#c05a36'] },
    trees: { village: { round: 4, poplar: 3, willow: 2 }, forest: { round: 4, poplar: 3, willow: 1, birch: 1 } },
    road: 'brick', street: 'brick', square: 'brick',
    crops: { tulips: 6, pasture: 4, greens: 2, plowed: 1, wheat: 1 },
    fieldEdge: { none: 5, fence: 1 }, gardenEdge: { hedge: 3, picket: 3 },
    boats: ['#ffffff', '#2f6a44', '#c0392b', '#e0a43a'],
    church: { walls: '#b8583f', kind: 'brick', roof: '#3e4148', top: 'spire' },
    castle: { wall: '#a8483a', roof: '#3e4148', top: 'cone', flag: '#f28c28', kind: 'brick', trim: '#ffffff' },
    lamp: 'iron', mill: 'smock', millWall: '#3f4a44', millCap: '#2e3238',
    streetTrees: 0.3, awnings: [['#2f6a44', '#ffffff'], ['#c0392b', '#ffffff'], ['#1f5a8a', '#ffffff']],
    stepGable: 0.6,
  },
  candy: {
    label: 'Fairy pastel',
    wallKinds: { plaster: 7, timber: 3 },
    colors: {
      plaster: ['#ffd6e0', '#d6ecff', '#fff1bf', '#dcf5d2', '#ecdcff', '#ffe0c7', '#c8f0ec'],
      stone: ['#e2d6c8', '#d8cbbb'],
      brick: ['#e89a8a'],
      wood: ['#b87c55'],
      timberFill: ['#fff6ea', '#ffe8f0', '#eef8ff'],
    },
    timber: '#8a5a44', plinth: '#c8bcae',
    roofMats: { tile: 1 },
    roofColors: { tile: ['#e8505b', '#5b8def', '#9b6ad6', '#f29e4c', '#3fb58f', '#ef6fa6', '#4cc3d9'] },
    roofTypes: { gable: 7, hip: 2, flat: 1 },
    pitch: [1.4, 2.1], overhang: [0.35, 0.55], frontGable: 0.3, wonky: 0.7,
    trim: ['#ffffff'],
    shutters: ['#ef6fa6', '#5b8def', '#3fb58f', '#f29e4c'], shutterP: 0.5,
    doors: ['#e8505b', '#5b8def', '#9b6ad6', '#3fb58f'],
    boxP: 0.6, climberP: 0.35, climbers: ['#ef6fa6', '#ffffff', '#ffd23f'],
    porchP: 0.15, dormerP: 0.5, balconyP: 0.1, stairP: 0, jettyP: 0.2,
    winW: [0.8, 1.0], winH: [1.0, 1.25], winSpacing: 2.3,
    flowers: ['#ef6fa6', '#ffd23f', '#ffffff', '#9b6ad6', '#ff6b6b'],
    barn: { walls: ['#e8505b', '#b87c55'], roofs: ['#5b8def', '#9b6ad6'] },
    trees: { village: { round: 3, blossom: 3, fruit: 2 }, forest: { round: 5, blossom: 2, cone: 2 } },
    road: 'sand', street: 'paving', square: 'paving',
    crops: { tulips: 3, sunflower: 3, lavender: 2, pasture: 3, greens: 2, orchard: 2 },
    fieldEdge: { hedge: 3, picket: 2, none: 2 }, gardenEdge: { picket: 5, hedge: 2 },
    boats: ['#ef6fa6', '#5b8def', '#ffd23f', '#3fb58f'],
    church: { walls: '#fff6ea', kind: 'plaster', roof: '#9b6ad6', top: 'spire' },
    castle: { wall: '#fff1f5', roof: '#9b6ad6', top: 'cone', flag: '#ef6fa6', kind: 'plaster', trim: '#ffffff' },
    lamp: 'iron', mill: 'tower', millWall: '#fff6ea', millCap: '#e8505b',
    streetTrees: 0.15, mushrooms: true, awnings: [['#ef6fa6', '#ffffff'], ['#5b8def', '#ffffff'], ['#ffd23f', '#ffffff']],
  },
};
Object.assign(THEMES, MORE_THEMES);
for(const key of Object.keys(THEMES)) THEMES[key]=cozyTheme(THEMES[key],key);
// Ecological presets include vegetation, ground and climate-specific architecture.
THEMES.savanna = {
  ...THEMES.meadow, label: 'Savanna', savanna: true,
  wallKinds: { plaster: 10 },
  colors: {
    ...THEMES.meadow.colors,
    plaster: ['#c79a69', '#d6af79', '#b98358', '#e0bd8c', '#c18d62', '#d4a079'],
    stone: ['#a48763', '#b49a75'], brick: ['#ae7450', '#bd835b'],
    wood: ['#79563c', '#947049', '#654732'], timberFill: ['#d6af79', '#c79a69'],
  },
  timber: '#694a32', plinth: '#af8861', trim: ['#79563c', '#8b6544', '#654732'],
  doors: ['#705037', '#855e3e', '#5c412f'],
  roofMats: { thatch: 7, plain: 3 }, roofTypes: { hip: 6, flat: 4 },
  roofColors: { thatch: ['#b79860', '#c8ae74', '#aa8a51', '#d1b47c'], plain: ['#bd9165', '#c9a477', '#b38259'] },
  pitch: [0.65, 0.85], overhang: [0.35, 0.5], frontGable: 0, flatAll: true, flatRoof: '#bd9165',
  ground: { grass: '#b6a66c', grass2: '#c5b77d', grassDark: '#8c8557', forestFloor: '#80744e', canopy: ['#789054', '#87975c', '#647b49'], meadowFlowers: 0.08 },
  trees: { village: { savannaAcacia: 6, baobab: 2, slenderBaobab: 1, dryGrass: 0.14, aloe: 0.24 }, forest: { savannaAcacia: 6, baobab: 1.8, slenderBaobab: 0.8, aloe: 0.12 } },
  crops: { barley: 4, hay: 3, pasture: 5, plowed: 2, sunflower: 1 },
  fieldEdge: { fence: 3, none: 7 }, gardenEdge: { fence: 2, none: 7, stone: 1 },
  road: 'dirt', street: 'dirt', square: 'dirt', noWindmill: true, noChimney: true,
  boxP: 0, climberP: 0, dormerP: 0, shutterP: 0, balconyP: 0, stairP: 0, jettyP: 0, porchP: 0.85,
  winW: [0.55, 0.85], winH: [0.6, 0.9], winSpacing: 3, streetTrees: 0.08,
  barn: { walls: ['#c79a69', '#b98358', '#d6af79'], roofs: ['#b79860', '#c8ae74'] },
  church: { walls: '#d6af79', kind: 'plaster', roof: '#b79860', top: 'none' },
  castle: { wall: '#b98358', roof: '#bd9165', top: 'crenel', flag: '#bc7145', kind: 'plaster' },
  millWall: '#c79a69', millCap: '#b79860', lamp: 'wood',
  awnings: [['#b79860', '#d6bd8b'], ['#ad7b52', '#d8b589']],
};
THEMES.jungle = {
  ...THEMES.meadow, label: 'Tropical jungle',
  wallKinds: { wood: 6, timber: 3, plaster: 1 },
  colors: { ...THEMES.meadow.colors, wood: ['#75573c', '#8d6f4a', '#604a36'], timberFill: ['#d9c99f', '#c7b78b'] },
  roofMats: { thatch: 8, shingle: 2 }, roofTypes: { hip: 6, gable: 4 }, pitch: [0.95, 1.25], overhang: [0.7, 1.05],
  roofColors: { ...THEMES.meadow.roofColors, thatch: ['#93885a', '#b2a06a', '#7b7750'], shingle: ['#76674b', '#8b7958'] },
  ground: { grass: '#56844f', grass2: '#6a9555', grassDark: '#365f45', forestFloor: '#30583e', canopy: ['#3f7555', '#558a5c', '#6c9854', '#35664c'], meadowFlowers: 0.12 },
  trees: { village: { jungleBroad: 4, jungleEmergent: 1, stranglerFig: 2, banana: 1.4, fern: 0.5, fanPalm: 0.5, fanPalmCluster: 0.25, palm: 0.5 }, forest: { jungleBroad: 5, jungleEmergent: 2, stranglerFig: 2, banana: 0.8, fern: 0.5 } },
  crops: { rice: 5, greens: 4, orchard: 3, plowed: 1 },
  fieldEdge: { hedge: 3, none: 7 }, gardenEdge: { hedge: 3, fence: 5, none: 2 },
  road: 'dirt', street: 'dirt', square: 'dirt', noWindmill: true, noChimney: true,
  porchP: 0.55, climberP: 0.65, dormerP: 0, streetTrees: 0.2,
};
// Additional seed/palette looks live mainly in village plantings. The endless
// landscape uses at most six kinds per style to keep instanced batches bounded.
THEMES.meadow.trees = {
  village: { fruit: 2 },
  forest: { oak: 3, cone: 2 },
};
THEMES.storybook.trees = {
  village: { slimCloud: 3, slimWide: 2, fruit: 2, blossom: 1 },
  forest: { slimCloud: 3, slimWide: 2, },
};
THEMES.seaside.trees = {
  village: { poplar: 2, fruit: 1, palm: 0.5 },
  forest: { cone: 4, birch: 2, },
};
THEMES.mediterranean.trees = {
  village: { packCypress: 4, olive: 3, lemon: 1, fanPalm: 1, fanPalmCluster: 0.35, slimWide: 1 },
  forest: { packCypress: 3, olive: 3, umbrella: 3, slimWide: 1, fanPalm: 0.3 },
};
THEMES.greek.trees = {
  village: { olive: 4, packCypress: 2, lemon: 1, fanPalm: 0.8, fanPalmCluster: 0.2 },
  forest: { olive: 4, packCypress: 3, umbrella: 2, fanPalm: 0.4 },
};
THEMES.desert.trees = {
  village: { palm: 6, olive: 1, lemon: 1, fanPalm: 1.1, fanPalmCluster: 0.35, aloe: 0.3, dryGrass: 0.08 },
  forest: { palm: 5, olive: 2, fanPalm: 0.7, aloe: 0.15 },
};
THEMES.candy.trees = {
  village: { slimOvalBlush: 2, slimCloudCream: 2, slimWideBlush: 2, cotton: 0.6, blossom: 1, fruit: 1 },
  forest: { slimOvalBlush: 3, slimCloudCream: 3, slimWideBlush: 3, blossom: 2 },
};
export const THEME_KEYS = Object.keys(THEMES);

export const SEASONS = {
  spring: { label: 'Spring', grass: '#abb765', grass2: '#bdc578', grassDark: '#87984f', forestFloor: '#5b794a',
    canopy: ['#829647','#6e8748','#9baa52','#647d47'], blossomP: 0.4, meadowFlowers: 1.0, snow: false },
  summer: { label: 'Summer', grass: '#a6b35e', grass2: '#b7bf6b', grassDark: '#829447', forestFloor: '#526f43',
    canopy: ['#728746','#5d7948','#8f9d4c','#4b7047','#a5ad56'], blossomP: 0, meadowFlowers: 0.7, snow: false },
  autumn: { label: 'Autumn', grass: '#a6b455', grass2: '#bcbd5f', grassDark: '#86974a', forestFloor: '#9a7a3e',
    canopy: ['#f0a030', '#e2702e', '#f4c542', '#c9502e', '#9ab040', '#e88a2a'], blossomP: 0, meadowFlowers: 0.15, snow: false },
  winter: { label: 'Winter', grass: '#eef4f8', grass2: '#ffffff', grassDark: '#dde7ef', forestFloor: '#e2eaf0',
    canopy: ['#5a8a5a'], blossomP: 0, meadowFlowers: 0, snow: true },
  // extra looks: each one behaves like its "base" season (crops, animals, snow), with its own colours
  cherry: { label: 'Cherry blossom', base: 'spring', grass: '#92d060', grass2: '#acdd74', grassDark: '#72b048', forestFloor: '#62a042',
    canopy: ['#8fd15a', '#9bd866', '#86c957'], blossomP: 1, blossomAll: 0.55, meadowFlowers: 1.3, petals: true,
    flowerCols: ['#f7b7cf', '#fbe3ee', '#ffffff', '#f7a1c4', '#ffd6e6'], snow: false },
  rainy: { label: 'Rainy and misty', base: 'summer', grass: '#6aaa48', grass2: '#7cb856', grassDark: '#4f8e38', forestFloor: '#447a30',
    canopy: ['#4f9a3e', '#448c36', '#5aa646', '#3d8030'], blossomP: 0, meadowFlowers: 0.35, wet: true, weather: 'rain', snow: false },
  golden: { label: 'Golden autumn', base: 'autumn', grass: '#b8a64e', grass2: '#c8b45a', grassDark: '#968a40', forestFloor: '#a8763a',
    canopy: ['#e8601e', '#d84a1e', '#f08a1e', '#c93a24', '#f4b030'], leafCols: ['#e8601e', '#d84a1e', '#f08a1e', '#c93a24', '#f4b030', '#e2702e'],
    bareP: 0.18, blossomP: 0, meadowFlowers: 0.05, snow: false },
};
// the season that decides crops, animals and snow
export const baseSeason = k => (SEASONS[k] && SEASONS[k].base) || k;

export const TYPES = {
  auto: { label: 'Auto (by size)' },
  street: { label: 'Road village' },
  crossroads: { label: 'Crossroads' },
  green: { label: 'Village green' },
  market: { label: 'Market town' },
  fishing: { label: 'Fishing harbour' },
  hamlet: { label: 'Farm hamlet' },
  hilltop: { label: 'Hilltop' },
  river: { label: 'Riverside' },
  cluster: { label: 'Cottage cluster' },
  farm: { label: 'Lone farm' },
};
export const TYPE_KEYS = ['street', 'crossroads', 'green', 'market', 'fishing', 'hamlet', 'hilltop', 'river', 'cluster', 'farm'];

// "Auto" picks a plan that suits the number of houses, like a real settlement would grow.
export function typeForSize(n, rng) {
  if (n <= 2) return 'farm';
  if (n <= 5) return 'cluster';
  if (n <= 12) return rng.weighted({ hamlet: 4, street: 2, green: 1, fishing: 1 });
  if (n <= 35) return rng.weighted({ street: 2, green: 3, crossroads: 2, river: 2, fishing: 1.5, hilltop: 1 });
  if (n <= 65) return rng.weighted({ crossroads: 2, green: 1, river: 2, market: 2, fishing: 1.5, hilltop: 1.5 });
  return rng.weighted({ market: 5, river: 2, fishing: 1.5, hilltop: 1 });
}

// probability of each landmark / feature when "let the plan decide" is on
const FEATURE_ODDS = {
  farm:       { church: 0, windmill: 0.2, tower: 0, river: 0.2, fields: 1, market: 0, walls: 0, animals: 1, lamps: 0, castle: 0 },
  cluster:    { church: 0.1, windmill: 0.3, tower: 0, river: 0.2, fields: 1, market: 0, walls: 0, animals: 1, lamps: 0.1, castle: 0 },
  street:     { church: 0.85, windmill: 0.35, tower: 0.1, river: 0.3, fields: 1, market: 0.2, walls: 0.02, animals: 0.85, lamps: 0.7, castle: 0.05 },
  crossroads: { church: 0.9, windmill: 0.3, tower: 0.15, river: 0.25, fields: 1, market: 0.6, walls: 0.05, animals: 0.8, lamps: 0.85, castle: 0.1 },
  green:      { church: 0.95, windmill: 0.35, tower: 0.1, river: 0.3, fields: 1, market: 0.2, walls: 0.02, animals: 0.9, lamps: 0.7, castle: 0.08 },
  market:     { church: 1, windmill: 0.3, tower: 0.4, river: 0.35, fields: 0.8, market: 1, walls: 0.75, animals: 0.6, lamps: 1, castle: 0.35 },
  fishing:    { church: 0.7, windmill: 0.2, tower: 0.2, river: 0, fields: 0.7, market: 0.35, walls: 0, animals: 0.6, lamps: 0.9, castle: 0.1 },
  hamlet:     { church: 0.35, windmill: 0.55, tower: 0.05, river: 0.4, fields: 1, market: 0, walls: 0, animals: 1, lamps: 0.25, castle: 0 },
  hilltop:    { church: 1, windmill: 0.3, tower: 0.55, river: 0.15, fields: 1, market: 0.4, walls: 0.45, animals: 0.8, lamps: 0.85, castle: 0.6 },
  river:      { church: 0.85, windmill: 0.3, tower: 0.15, river: 1, fields: 1, market: 0.4, walls: 0.15, animals: 0.8, lamps: 0.85, castle: 0.15 },
};
export const FEATURE_KEYS = ['church', 'windmill', 'tower', 'river', 'fields', 'market', 'walls', 'animals', 'lamps', 'smoke', 'castle', 'markethall', 'ruins'];
export const FEATURE_LABELS = { church: 'Church', windmill: 'Windmill', tower: 'Watch tower', river: 'River', fields: 'Fields', market: 'Market', walls: 'Town walls', animals: 'Animals', lamps: 'Street lamps', smoke: 'Chimney smoke', castle: 'Castle', markethall: 'Market hall', ruins: 'Ruins' };

export function autoFeatures(type, themeKey, season, time, size, rng) {
  const o = FEATURE_ODDS[type];
  const f = {};
  for (const k in o) if (k !== 'castle') f[k] = rng() < o[k];
  if (themeKey === 'dutch' && rng() < 0.6) f.windmill = true;
  if (THEMES[themeKey]?.noWindmill) f.windmill = false;
  if (size >= 70 && type !== 'fishing' && type !== 'hamlet' && rng() < 0.6) f.walls = true;
  if (size >= 45) f.market = f.market || rng() < 0.6;
  if (size < 10) { f.walls = false; f.market = false; }
  f.smoke = season === 'winter' || ['night', 'sunset', 'dusk', 'dawn'].includes(time) || rng() < 0.3;
  if (type === 'fishing') f.river = false;
  if (type === 'river') f.river = true;
  // rolled last so villages made before castles existed keep their other landmarks
  f.castle = size >= 10 && rng() < o.castle;
  f.markethall = (type === 'market' || size >= 45) && rng() < 0.7;
  f.ruins = size >= 8 && rng() < 0.3;
  if (THEMES[themeKey]?.savanna) for (const key of ['church', 'tower', 'castle', 'walls', 'windmill']) f[key] = false;
  return f;
}

const NAME_PARTS = {
  meadow: [['Ash', 'Oak', 'Brook', 'Hazel', 'Mill', 'Thorn', 'Willow', 'Elm', 'Bram', 'Fern', 'Honey', 'Clover', 'Apple', 'Bell'], ['ford', 'by', 'ton', 'field', 'wick', 'bury', 'ley', 'combe', 'stead', 'well', 'ham', 'dale', 'mere']],
  seaside: [['Kelp', 'Sea', 'Gull', 'Harbour', 'Anchor', 'Salt', 'Pearl', 'Tide', 'Coral', 'Shell'], ['haven', 'port', 'wick', 'mouth', 'sund', 'holm', ' Bay', 'strand', 'cove']],
  storybook: [['Little ', 'Much ', 'Upper ', 'Lower ', 'Old ', ''], ['Puddle', 'Thimble', 'Bramble', 'Hollow', 'Wisp', 'Moss', 'Kettle', 'Cobble'], ['by', 'wick', 'dean', 'combe', 'hurst', 'ford']],
  alpine: [['Ober', 'Unter', 'Grün', 'Hoch', 'Sankt ', 'Wald', 'Berg', 'Stein', 'Lauter', 'Rosen', 'Edel'], ['dorf', 'bach', 'alp', 'egg', 'wil', 'see', 'tal', 'matt', 'horn', 'weid']],
  mediterranean: [['San ', 'Santa ', 'Villa ', 'Castel', 'Monte', 'Porto ', 'Riva ', 'Sole', 'Isola '], ['mare', 'fiore', 'bella', 'rosa', 'lago', 'verde', 'luce', 'vento', 'rocca', 'stella']],
  nordic: [['Lille', 'Stor', 'Fjell', 'Björk', 'Sol', 'Ny', 'Vester', 'Öster', 'Hav', 'Sand', 'Ek'], ['vik', 'by', 'nes', 'heim', 'dal', 'strand', 'fjord', 'holm', 'sund', 'berg']],
  dutch: [['Oude', 'Nieuw', 'Zuider', 'Noord', 'Water', 'Molen', 'Bloem', 'Hoog', 'Klein', 'Tulp'], ['dam', 'dijk', 'veen', 'hoven', 'kerk', 'broek', 'wijk', 'zijl', 'hof']],
  candy: [['Puddle', 'Bumble', 'Cozy', 'Honey', 'Merry', 'Tumble', 'Twinkle', 'Button', 'Clover', 'Muffin', 'Sugar'], ['wick', 'dale', 'bottom', 'hollow', 'nook', 'burrow', 'brook', 'crumb', 'dell', 'drop']],
};

export function villageName(themeKey, rng) {
  const parts = NAME_PARTS[themeKey] || MORE_NAMES[themeKey] || NAME_PARTS.meadow;
  let s = '';
  for (const list of parts) {
    let w = rng.pick(list);
    if (s.endsWith(' ') && w) w = w[0].toUpperCase() + w.slice(1);
    s += w;
  }
  return s.trim();
}

