// Retain the seeded nearest-first pending work until the camera changes cells.
export function streamLifeCells(owner, cx, cz, range, limit, build) {
  let demand=owner.cellDemand;
  if(!demand||demand.cx!==cx||demand.cz!==cz||demand.range!==range){
    for(const key of owner.cells.keys()){
      const comma=key.indexOf(','),x=Number(key.slice(0,comma)),z=Number(key.slice(comma+1));
      if(Math.abs(x-cx)>range+1||Math.abs(z-cz)>range+1){owner.cells.delete(key);owner.dirty=true;}
    }
    const queue=[];
    for(let d=0;d<=range;d++)for(let j=-d;j<=d;j++)for(let i=-d;i<=d;i++){
      if(Math.max(Math.abs(i),Math.abs(j))!==d)continue;
      const x=cx+i,z=cz+j,key=x+','+z;
      if(!owner.cells.has(key))queue.push({key,x,z});
    }
    demand=owner.cellDemand={cx,cz,range,queue,next:0};
  }
  let made=0;
  while(demand.next<demand.queue.length&&made<limit){
    const cell=demand.queue[demand.next++];
    if(owner.cells.has(cell.key))continue;
    owner.cells.set(cell.key,build(cell.x,cell.z));owner.dirty=true;made++;
  }
  return made;
}
