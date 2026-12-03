// Claude test helper for gemini-demo-2.html (paste-free: run via the browser tool). Not part of the game.
window.__measureGiraffe = async () => {
  const b = await fetch('assets/savanna-animals/giraffe_motions.glb').then((r) => r.blob());
  const dt = new DataTransfer(); dt.items.add(new File([b], 'giraffe_motions.glb'));
  const i = document.getElementById('file-input'); i.files = dt.files; i.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 5000));
  const { THREE, root, fixed, orig } = window.__dbg;
  const by = (n) => root.getObjectByName(n), W = (o) => o.getWorldPosition(new THREE.Vector3());
  const N = { hip: 'Giraffe_l_FrontLeg_HipSHJnt_08', knee: 'Giraffe_l_FrontLeg_KneeSHJnt_09', ankle: 'Giraffe_l_FrontLeg_AnkleSHJnt_010', ball: 'Giraffe_l_FrontLeg_BallSHJnt_011', rball: 'Giraffe_r_FrontLeg_BallSHJnt_00', jaw: 'Giraffe_Head_JawSHJnt_022' };
  const ang = (a, b, c) => Math.round(W(by(b)).sub(W(by(a))).angleTo(W(by(c)).sub(W(by(b)))) * 57.3);
  const out = {};
  for (const [set, map] of [['before', orig], ['after', fixed]]) {
    const mx = new THREE.AnimationMixer(root); mx.clipAction(map.get('loopDrinking')).play(); mx.setTime(0.3); root.updateMatrixWorld(true);
    out[set] = { jawY: +W(by(N.jaw)).y.toFixed(3), shoulderY: +W(by(N.hip)).y.toFixed(3), feetApart: +W(by(N.ball)).distanceTo(W(by(N.rball))).toFixed(2), elbow: ang(N.hip, N.knee, N.ankle), carpus: ang(N.knee, N.ankle, N.ball) };
    mx.stopAllAction(); mx.uncacheRoot(root);
  }
  return out;
};
