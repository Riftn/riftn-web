import { describe, expect, it } from 'vitest';
import { desks, nearby, walkable } from './floor';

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
