// Where everything stands, in metres. `turn` is how far a desk is angled towards the lounge.
export const desks = [
  { name: 'Echo', role: 'Requests', x: -6.4, z: -1.2, turn: 0.55 },
  { name: 'Mira', role: 'Web', x: -3.1, z: -4.3, turn: 0.28 },
  { name: 'Kai', role: 'Mobile', x: 1.1, z: -5.1, turn: 0 },
  { name: 'Juno', role: 'TV + Xbox', x: 5.2, z: -4.3, turn: -0.28 },
  { name: 'Atlas', role: 'All work', x: 8.4, z: -1, turn: -0.55 },
] as const;

export const lounge = { x: 1, z: 0.5 };
export const plants = [
  { x: -12.4, z: -8.4, height: 2.6, leaves: 74, size: 0.62 },
  { x: 12.4, z: -8.6, height: 2.9, leaves: 80, size: 0.66 },
  { x: -12.6, z: 1.4, height: 1.7, leaves: 52, size: 0.5 },
  { x: -8.9, z: -8.8, height: 1.2, leaves: 40, size: 0.42 },
  { x: 4.9, z: 1.9, height: 0.9, leaves: 30, size: 0.36 },
  { x: 10.5, z: -4.8, height: 1.3, leaves: 40, size: 0.44 },
  { x: -3.5, z: 2.4, height: 0.8, leaves: 30, size: 0.34 },
];

/** A spot measured from a desk: `right` along it, `front` towards the visitor. */
export function beside(index: number, right: number, front: number) {
  const { x, z, turn } = desks[index];
  return { x: x + right * Math.cos(turn) + front * Math.sin(turn), z: z - right * Math.sin(turn) + front * Math.cos(turn) };
}

export function walkable(x: number, z: number) {
  if (Math.abs(x) > 12.7 || Math.abs(z) > 9.2) return false;
  if (plants.some(plant => Math.hypot(x - plant.x, z - plant.z) < 0.68)) return false;
  const middle = Math.hypot(x - lounge.x, z - lounge.z);
  if (middle < 1.05 || (middle > 2 && middle < 3.2 && z < -0.6)) return false;
  return desks.every(desk => {
    const dx = x - desk.x, dz = z - desk.z, cos = Math.cos(desk.turn), sin = Math.sin(desk.turn);
    const front = dx * sin + dz * cos;
    return Math.abs(dx * cos - dz * sin) > 1.5 || front > 0.8 || front < -0.95;
  });
}

export function nearby(x: number, z: number) {
  let best = -1, distance = 2.8;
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
