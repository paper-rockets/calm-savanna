// Water looks from Super Water V3 (read-only copy of its BUILTIN_PRESETS values), in this game's editor settings shape.
// type = which water the look edits (ocean / lake / river). Applying one changes only that water's waves + colours and the shared optics.
export const WATER_LOOKS = {
  storm: { label: 'Storm', description: 'Rough open water with sharp crests and longer-lived whitecaps.', type: 'ocean', storm: 1,
    waves: { scale: 1.8, chop: 1.8, foamStorm: 0.82, foamLife: 6 }, optics: { clarity: 0.75 } },
  'tropical-lagoon': { label: 'Tropical lagoon', description: 'Gentle turquoise water with clear shallows and sparse whitecaps.', type: 'ocean', storm: 0,
    waves: { size: 0.7, scale: 0.6, chop: 0.65, wind: 30, spread: 4, gust: 0.3, foamCalm: 0.25, foamStorm: 0.5, foamLife: 2.5 },
    colours: { shallow: '#68d5c4', mid: '#209b9b', deep: '#155762', far: '#344f60' }, optics: { clarity: 2, glints: 0.85, reflect: 0.7 } },
  'clear-reef': { label: 'Clear reef', description: 'Very clear cyan-green shallows, quiet waves and subdued glare for viewing the reef.', type: 'ocean', storm: 0,
    waves: { size: 0.55, scale: 0.4, chop: 0.35, wind: 45, spread: 3, gust: 0.2, foamCalm: 0.2, foamStorm: 0.35, foamLife: 1.5 },
    colours: { shallow: '#87ddd0', mid: '#39aea8', deep: '#246776', far: '#426173' }, optics: { clarity: 2.8, glints: 0.35, reflect: 0.35 } },
  'deep-ocean': { label: 'Deep ocean', description: 'Broad rolling swells, navy depth and scattered offshore whitecaps.', type: 'ocean', storm: 0.15,
    waves: { size: 1.45, scale: 1.15, chop: 1.15, wind: 24, spread: 6, gust: 0.65, foamCalm: 0.42, foamStorm: 0.68, foamLife: 4.5 },
    colours: { shallow: '#429caa', mid: '#235971', deep: '#102b43', far: '#263b50' }, optics: { clarity: 0.9, glints: 0.9, reflect: 1.05 } },
  'windy-coast': { label: 'Windy coast', description: 'A brisk coastal sea with sharper crests, broken whitecaps and active shore wash.', type: 'ocean', storm: 0.45,
    waves: { size: 0.95, scale: 1.4, chop: 1.65, wind: 32, spread: 7, gust: 0.85, foamCalm: 0.56, foamStorm: 0.8, foamLife: 5 },
    colours: { shallow: '#65b9ad', mid: '#2b7b83', deep: '#254959', far: '#415763' }, optics: { clarity: 1.1, glints: 0.7, reflect: 0.9 } },
  'alpine-lake': { label: 'Alpine lake', description: 'Cool blue-green lake water with quiet gusts and a reflective surface.', type: 'lake', storm: 0,
    waves: { size: 0.8, scale: 0.65, chop: 0.45, wind: 20, spread: 3, gust: 0.15, foamCalm: 0.2, foamStorm: 0.4, foamLife: 1.5 },
    colours: { shallow: '#76b2ad', mid: '#3d7e86', deep: '#234851', far: '#425961' }, optics: { clarity: 1.8, glints: 0.45, reflect: 1.25 } },
  'gentle-river': { label: 'Gentle river', description: 'Soft green flowing water with mild surface chop and restrained sparkle.', type: 'river', storm: 0,
    waves: { size: 0.65, scale: 0.5, chop: 0.35, wind: 90, spread: 2, gust: 0.2, foamCalm: 0.2, foamStorm: 0.35, foamLife: 1.2 },
    colours: { shallow: '#90b9a0', mid: '#628f7d', deep: '#345e53', far: '#526b5e' }, optics: { clarity: 1.25, glints: 0.4, reflect: 0.7 } },
};
