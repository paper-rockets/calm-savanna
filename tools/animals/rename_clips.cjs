// Renames the clips inside a .glb (only the names in its JSON part; nothing else changes).
// Run: node rename_clips.cjs <in.glb> <out.glb> "Old name=New name" ...
const fs = require('fs');
const [src, dst, ...pairs] = process.argv.slice(2);
const b = fs.readFileSync(src);
if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb');
const jsonLen = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jsonLen).toString('utf8'));
const rest = b.slice(20 + jsonLen);   // the binary chunk, header included
const map = Object.fromEntries(pairs.map((p) => p.split('=')));
for (const a of j.animations || []) {
  if (map[a.name]) { console.log(a.name, '->', map[a.name]); a.name = map[a.name]; }
}
let text = Buffer.from(JSON.stringify(j));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(20);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + rest.length, 8);
head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
fs.writeFileSync(dst, Buffer.concat([head, text, rest]));
console.log('WROTE', dst);
