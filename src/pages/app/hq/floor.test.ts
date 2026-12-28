import { describe, expect, it } from 'vitest';
import { annex, desks, nearby, tooClose, walkable, route } from './floor';

describe('HQ navigation', () => {
  it('starts within talking distance of Echo', () => {
    expect(nearby(0,7.4)).toBe(0);
  });
  it('keeps each desk accessible from the central aisle', () => {
    desks.forEach(({x,z},i) => {
      expect(walkable(x,z)).toBe(false);
      expect(nearby(x,z+2.45)).toBe(i);
      for(let step=0;step<=100;step++) expect(walkable(x*step/100,z+2.45)).toBe(true);
    });
  });
  it('blocks windows and keeps the aisle clear', () => {
    for(let z=-8-annex;z<=8;z+=.1) expect(walkable(0,z)).toBe(true);
    for(const side of [-1,1]) {
      expect(walkable(side*7,0)).toBe(false);
      expect(walkable(0,side>0?9:-9-annex)).toBe(false);
    }
  });
});

it('keeps the arrival point clear and blocks planters',()=>{
  expect(walkable(-.62,6.52)).toBe(true);
  expect(nearby(-.62,6.52)).toBe(0);
  for(const side of [-1,1]){
    expect(walkable(6*side,7)).toBe(true);
    expect(walkable(6.1*side,5.05)).toBe(false);
  }
  for(const d of desks)expect(walkable(d.x,d.z+1.17)).toBe(true);
});

it('walks down the aisle from spawn and routes around workstations',()=>{
  const start={x:0,z:7.45};
  expect(route(start,{x:0,z:-8})).toHaveLength(1);
  expect(route(start,desks[0])).toEqual([]);
  const path=route({x:-2,z:7},{x:-2,z:3});
  expect(path.length).toBeGreaterThan(1);
  expect(path.at(-1)).toMatchObject({x:-2,z:3});
});

it('only counts as too close once you lean over the desk', () => {
  const seats = desks.map(({ x, z }) => ({ x: x - Math.sign(x) * .56, z: z - .61 }));
  desks.forEach(({ x, z }, i) => {
    expect(tooClose(x, z + 2.45, seats)).toBe(-1);
    expect(tooClose(seats[i].x, z + 1.05, seats)).toBe(i);
  });
});
