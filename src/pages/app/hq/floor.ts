export const desks = [
  { name: 'Echo', role: 'Assistant', x: -2, z: 5, feed: 'Requests' },
  { name: 'Mira', role: 'Frontend', x: 3, z: 3, feed: 'Queued' },
  { name: 'Kai', role: 'Backend', x: -3, z: 0, feed: 'Code' },
  { name: 'Juno', role: 'Video studio', x: 3, z: -2, feed: 'Shipped' },
  { name: 'Atlas', role: 'CTO', x: -2, z: -5, feed: 'Overview' },
] as const;

export function walkable(x: number, z: number) {
  return Math.abs(x) < 5.6 && Math.abs(z) < 8.6 &&
    !(Math.abs(x)>3.22 && [-7,-2.5,2.1,7].some(wall=>Math.abs(z-wall)<.26)) &&
    !(Math.abs(x)>4.78 && [-7.95,-.22,5.05].some(plant=>Math.abs(z-plant)<.59)) &&
    desks.every(d => z > d.z + 1.02 || z < d.z - 1.16 || Math.abs(x - d.x) > 1.68);
}

export function nearby(x: number, z: number) {
  let best = -1, distance = 3.3;
  desks.forEach((d, i) => {
    const delta = Math.hypot(x - d.x, z - d.z);
    if (delta < distance) { best = i; distance = delta; }
  });
  return best;
}

type Spot = {x:number;z:number};
export function route(start:Spot,end:Spot):Spot[] {
  const clear=(a:Spot,b:Spot)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*12));
    for(let i=1;i<=steps;i++){
      if(!walkable(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps))return false;
    }
    return true;
  };
  if(!walkable(end.x,end.z))return [];
  if(clear(start,end))return [end];
  const queue=[{x:start.x,z:start.z,parent:-1}];
  const seen=new Set<number>();
  for(let i=0;i<queue.length;i++){
    const p=queue[i];
    if(Math.hypot(p.x-end.x,p.z-end.z)<.6 && clear(p,end)){
      const path=[end];
      for(let j=i;j>0;j=queue[j].parent){
        if(!clear(queue[queue[j].parent],path[0]))path.unshift(queue[j]);
      }
      return path;
    }
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const x=Math.round(p.x*4)+dx,z=Math.round(p.z*4)+dz,key=x*100+z;
      if(seen.has(key))continue;
      const next={x:x/4,z:z/4,parent:i};
      if(!clear(p,next))continue;
      seen.add(key);queue.push(next);
    }
  }
  return [];
}
