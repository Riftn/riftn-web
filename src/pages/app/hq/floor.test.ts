import { describe, expect, it } from 'vitest';
import { desks, nearby, walkable, route } from './floor';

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
    for(let z=-8;z<=8;z+=.1) expect(walkable(0,z)).toBe(true);
    for(const side of [-1,1]) {
      expect(walkable(side*6,0)).toBe(false);
      expect(walkable(0,side*9)).toBe(false);
    }
  });
});

it('keeps the arrival point clear and blocks glass and planters',()=>{
  expect(walkable(-.62,6.52)).toBe(true);
  expect(nearby(-.62,6.52)).toBe(0);
  for(const side of [-1,1]){
    expect(walkable(4.5*side,7)).toBe(false);
    expect(walkable(5.2*side,5.05)).toBe(false);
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
