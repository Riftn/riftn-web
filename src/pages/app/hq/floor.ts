export const desks = [
  { name: 'Echo', role: 'Assistant', x: -2, z: 5, feed: 'Requests' },
  { name: 'Mira', role: 'Frontend', x: 3, z: 3, feed: 'Queued' },
  { name: 'Kai', role: 'Backend', x: -3, z: 0, feed: 'Code' },
  { name: 'Juno', role: 'Video studio', x: 3, z: -2, feed: 'Shipped' },
  { name: 'Atlas', role: 'CTO', x: -2, z: -5, feed: 'Overview' },
] as const;

export function walkable(x: number, z: number) {
  return Math.abs(x) < 5.6 && Math.abs(z) < 8.6 &&
    desks.every(d => Math.abs(z - d.z) > 1.02 || Math.abs(x - d.x) > 1.68);
}

export function nearby(x: number, z: number) {
  let best = -1, distance = 3.3;
  desks.forEach((d, i) => {
    const delta = Math.hypot(x - d.x, z - d.z);
    if (delta < distance) { best = i; distance = delta; }
  });
  return best;
}
