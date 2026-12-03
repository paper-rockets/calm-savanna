// Cozy building switches, kept in this browser (Debug tab). Optimized starts off: in the game it froze the page
// 4-5 s per building and pushed memory to ~580 MB (work/cozy-stress.cjs); its browser crashed on the user's PC. ?cozy=0 in the address turns them off for one visit.
const KEY = 'vg.v3.cozy';
const DEFAULTS = { enabled: true, optimized: false, near: 10, low: 50, vl: 220 };
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
export const COZY = Object.assign({}, DEFAULTS, saved);
try { const q = new URLSearchParams(location.search).get('cozy'); if (q === '0') COZY.enabled = false; else if (q === '1') COZY.enabled = true; } catch (e) { /* no address in a worker */ }
export function saveCozy() { try { localStorage.setItem(KEY, JSON.stringify(COZY)); } catch (e) { /* private window */ } }
