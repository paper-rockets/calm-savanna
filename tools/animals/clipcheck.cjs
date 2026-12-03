const fs=require('fs');const b=fs.readFileSync(process.argv[2]);const j=JSON.parse(b.slice(20,20+b.readUInt32LE(12)).toString('utf8'));
const skin=new Set((j.skins||[]).flatMap(s=>s.joints));
for(const a of j.animations||[]){const bones=new Set(a.channels.filter(c=>skin.has(c.target.node)).map(c=>c.target.node));let t=0;for(const s of a.samplers)t=Math.max(t,j.accessors[s.input].max[0]);console.log((a.name+'          ').slice(0,10),t.toFixed(2)+'s','channels',a.channels.length,'bones moved',bones.size,'of',skin.size);}
