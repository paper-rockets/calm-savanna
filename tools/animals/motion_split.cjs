// Splits a motion JSON (from motion_export.cjs) into one small text file per clip, so an AI can read it whole.
// Channels that never change are left out (motion_import.cjs keeps them as they are).
// node tools/animals/motion_split.cjs <animal-motion.json> <out folder> <animal name>
const fs = require('fs'), path = require('path');
const [src, outDir, animal] = process.argv.slice(2);
const doc = JSON.parse(fs.readFileSync(src, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const clip of doc.clips) {
  if (!clip.channels.length || clip.seconds === 0) continue;
  const moving = clip.channels.filter((c) => c.values.some((v) => !same(v, c.values[0])));
  const used = new Set(moving.map((c) => c.bone));
  // keep every node on the way from a moving bone up to the top, so the chain is complete
  const byName = new Map(doc.bones.map((b) => [b.name, b]));
  for (const name of [...used]) { let p = byName.get(name)?.parent; while (p && !used.has(p)) { used.add(p); p = byName.get(p)?.parent; } }
  const still = clip.channels.filter((c) => !moving.includes(c)).map((c) => ({ bone: c.bone, path: c.path, value: c.values[0] }));
  const part = {
    animal, file: doc.file, clip: clip.name, seconds: clip.seconds, format: doc.format,
    note: 'Only the bones that move in this clip, and their parents, are listed. "heldStill" channels keep one pose for the whole clip.',
    bones: doc.bones.filter((b) => used.has(b.name)),
    heldStill: still,
    clips: [{ name: clip.name, seconds: clip.seconds, channels: moving }],
  };
  const out = path.join(outDir, `${animal}-${clip.name.replace(/[^\w-]+/g, '_')}.txt`);
  fs.writeFileSync(out, JSON.stringify(part).replace(/\{"bone"/g, '\n{"bone"').replace(/\{"name"/g, '\n{"name"'));
  console.log(path.basename(out), (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
}
