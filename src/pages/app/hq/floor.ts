export const desks = [
  { name: 'Echo', role: 'Requests', x: -2, z: 5 },
  { name: 'Mira', role: 'Web', x: 3, z: 3 },
  { name: 'Kai', role: 'Mobile', x: -3, z: 0 },
  { name: 'Juno', role: 'TV + Xbox', x: 3, z: -2 },
  { name: 'Atlas', role: 'All work', x: -2, z: -5 },
  { name: 'Alan', role: 'Legal', x: 2, z: -7 },
] as const;

/** Alan, from Legal, keeps to his chair and speaks when spoken to. The five before him walk, chat, dance and go for lunch. */
export const LEGAL = 5;
/** How much further back the room goes than it goes forward. */
export const annex = 2.4;

/** The high table by the door where the team has lunch. */
export const table = { x: 4, z: 7.1, reach: 0.98 };

/** Things that stand here for a while, and how close you can get to them. */
export const standing: { x: number; z: number; reach: number }[] = [];

export function walkable(x: number, z: number) {
  return Math.abs(x) < 6.25 && z < 8.6 && z > -8.6 - annex &&
    !(Math.abs(x)>5.98 && [-7.95,-.22,5.05].some(plant=>Math.abs(z-plant)<.59)) &&
    Math.hypot(x - table.x, z - table.z) > table.reach &&
    standing.every(one => Math.hypot(x - one.x, z - one.z) > one.reach) &&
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

/** Who you are standing right on top of, or -1. */
export function tooClose(x: number, z: number, team: { x: number; z: number }[]) {
  let best = -1, distance = 1.95;
  team.forEach((one, i) => {
    const delta = Math.hypot(x - one.x, z - one.z);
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
