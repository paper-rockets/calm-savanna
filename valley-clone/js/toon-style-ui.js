// One live shading choice for both village pages; never rebuilds the seeded world.
import { setToonStyle } from './toon.js';
const KEY = 'vg.shaderStyle';
export function setupToonStyle(onChange = () => {}) {
  const select = document.getElementById('shaderStyle');
  let saved; try { saved = localStorage.getItem(KEY); } catch {}
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  // a choice only counts if this page's menu offers it ('toon' is on the endless world page only)
  const valid = value => [...select.options].some(o => o.value === value);
  const initial = [hash.get('shaderStyle'), query.get('shader'), saved].find(valid) || 'cel';
  function apply(mode = select.value, persist = false) {
    select.value = setToonStyle(mode);
    if (persist) { try { localStorage.setItem(KEY, select.value); } catch {} }
    return select.value;
  }
  apply(initial);
  select.addEventListener('change', () => { apply(select.value, true); onChange(select.value); });
  return { apply };
}
