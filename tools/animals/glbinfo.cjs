// prints what is inside each .glb given on the command line: triangles, bones, clips, pictures, size
const fs = require('fs');
for (const file of process.argv.slice(2)) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) { console.log(file, 'not a glb'); continue; }
  const jsonLen = b.readUInt32LE(12);
  const j = JSON.parse(b.slice(20, 20 + jsonLen).toString('utf8'));
  const acc = j.accessors || [];
  let tris = 0, verts = 0;
  for (const m of j.meshes || []) for (const p of m.primitives) {
    verts += acc[p.attributes.POSITION]?.count || 0;
    tris += (p.indices != null ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3;
  }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const m of j.meshes || []) for (const p of m.primitives) { const a = acc[p.attributes.POSITION]; if (a?.min) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min[i]); hi[i] = Math.max(hi[i], a.max[i]); } }
  const clips = (j.animations || []).map(a => { let t = 0; for (const s of a.samplers) t = Math.max(t, acc[s.input]?.max?.[0] || 0); return `${a.name || '(no name)'} ${t.toFixed(2)}s`; });
  const imgs = (j.images || []).map(i => (i.mimeType || i.uri || '?'));
  console.log('\n' + file.split(/[\\/]/).pop() + '  ' + (b.length / 1048576).toFixed(1) + ' MB');
  console.log('  made by:', j.asset?.generator || '?', '| extensions:', (j.extensionsUsed || []).join(', ') || 'none');
  console.log('  triangles:', Math.round(tris), '| corners:', verts, '| meshes:', (j.meshes || []).length, '| materials:', (j.materials || []).length);
  console.log('  bones:', (j.skins || []).map(s => s.joints.length).join(', ') || 'none', '| pictures:', imgs.length, imgs.slice(0, 4).join(', '));
  console.log('  raw size (model units):', hi.map((v, i) => (v - lo[i]).toFixed(2)).join(' x '));
  console.log('  clips (' + clips.length + '):', clips.slice(0, 14).join(' | ') || 'none');
  const ex = j.asset?.extras || j.extras; if (ex) console.log('  notes in file:', JSON.stringify(ex).slice(0, 230));
}
