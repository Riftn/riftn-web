import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { desks } from './floor';
import { lines, talks } from './lines';
import { draw } from './useTeam';

const recorded = (file: string) => existsSync('public/sounds/hq/voices/' + file + '.mp3');

describe('the HQ team talking', () => {
  it('says everything once before repeating itself', () => {
    const round = Array.from({ length: 7 }, () => draw('test', 7));
    expect(new Set(round).size).toBe(7);
    expect(draw('test', 7)).toBeLessThan(7);
  });

  it('has a recording for every line', () => {
    expect(lines).toHaveLength(desks.length);
    const missing = [
      ...lines.flatMap((moments, who) => Object.entries(moments).flatMap(([moment, said]) =>
        said.map((_, i) => desks[who].name.toLowerCase() + '/' + moment + '-' + i))),
      ...talks.flatMap((talk, i) => talk.map((_, turn) => 'talk-' + i + '-' + turn)),
    ].filter(file => !recorded(file));
    expect(missing).toEqual([]);
  });
});
