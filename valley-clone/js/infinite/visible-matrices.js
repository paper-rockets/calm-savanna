// World positions only for what is shown.
// three.js works out the place of EVERY object in the scene before each draw, hidden ones too. Here most objects are
// hidden pool members (animals, villagers: about 2,400 of 2,850), and on the S25 Ultra that walk was the single biggest
// piece of game code: 1.85 ms of every frame while flying (measured 2026-11-10, work/perf120/phone.cjs).
// This does the same walk but does not go into hidden objects. A hidden object is never drawn, and the moment it is
// shown again it is worked out fresh (with everything under it) before that frame is drawn, so nothing looks different.
// ?allmatrices in the address = the old full walk, for comparing.
export function installVisibleMatrices(scene) {
  if (new URLSearchParams(location.search).has('allmatrices')) return;
  // same steps as Object3D.updateMatrixWorld (three r170), plus the "skip hidden" rule
  function walk(o, force) {
    if (o.matrixAutoUpdate) o.updateMatrix();
    if (o.__vmSkipped) { force = true; o.__vmSkipped = false; }   // was hidden: its parent may have moved meanwhile
    if (o.matrixWorldNeedsUpdate || force) {
      if (o.matrixWorldAutoUpdate === true) {
        if (o.parent === null) o.matrixWorld.copy(o.matrix);
        else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
      }
      o.matrixWorldNeedsUpdate = false;
      force = true;
    }
    const children = o.children;
    for (let i = 0, l = children.length; i < l; i++) {
      const c = children[i];
      if (c.visible === false) { c.__vmSkipped = true; continue; }
      const f = force || c.__vmSkipped === true;
      if (c.matrixWorldAutoUpdate !== true && !f) continue;       // three's own rule: such a child only follows a parent that changed
      // objects with their own way of doing this (cameras, skinned meshes...) keep it
      if (c.updateMatrixWorld !== proto) { c.__vmSkipped = false; c.updateMatrixWorld(f); }
      else walk(c, force);
    }
  }
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(scene)).updateMatrixWorld;   // Object3D's own
  scene.updateMatrixWorld = function (force) { walk(this, force); };
}
