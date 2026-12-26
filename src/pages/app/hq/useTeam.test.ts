import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { desks, LEGAL } from './floor';
import { lines, news, talks } from './lines';
import type { Work } from './live';
import { draw, heardIt, heardOf, pickFrom, pickNew, wasHeard } from './bag';
import { facts, nextNews } from './useTeam';

const recorded = (file: string) => existsSync('public/sounds/hq/voices/' + file + '.mp3');

describe('the HQ team talking', () => {
  it('says everything once before repeating itself', () => {
    const round = Array.from({ length: 7 }, () => draw('test', 7));
    expect(new Set(round).size).toBe(7);
    expect(draw('test', 7)).toBeLessThan(7);
  });

  it('remembers what was heard, also when there is more to choose from later', () => {
    const first = Array.from({ length: 12 }, () => draw('visits', 12));
    expect(JSON.parse(localStorage.getItem('riftn.hqHeard')!).visits).toHaveLength(3);
    const later = Array.from({ length: 988 }, () => draw('visits', 1000));
    expect(new Set([...first, ...later]).size).toBe(1000);
    expect(heardOf('visits', 1000)).toHaveLength(1000);
    expect(pickNew('visits', 1000)).toBeLessThan(1000);
    expect(heardOf('visits', 1000)).toEqual([]);
  });
  it('picks from those who are in, and starts only those again once they have all been heard', () => {
    [1, 2, 3].forEach(at => heardIt('lunch', at));
    expect(pickFrom('lunch', [1, 2, 7])).toBe(7);
    expect([1, 2]).toContain(pickFrom('lunch', [1, 2]));
    expect(wasHeard('lunch', 3)).toBe(true);
    expect(wasHeard('lunch', 1)).toBe(false);
  });

  it('has a recording for every line, but Legal\'s, which the server reads out', () => {
    expect(lines).toHaveLength(desks.length);
    const missing = [
      ...lines.slice(0, LEGAL).flatMap((moments, who) => Object.entries(moments).flatMap(([moment, said]) =>
        said.map((_, i) => desks[who].name.toLowerCase() + '/' + moment + '-' + i))),
      ...talks.flatMap((talk, i) => talk.map((_, turn) => 'talk-' + i + '-' + turn)),
      ...news.flatMap(({ said }, i) => said.map((_, turn) => 'news-' + i + '-' + turn)),
    ].filter(file => !recorded(file));
    expect(missing).toEqual([]);
  });

  it('only shares news that is true of something on the board', () => {
    const at = '2026-12-23T22:00:00Z', work = (id: string, over: Partial<Work>): Work => ({ id, app: 'web', title: id, stage: 'review', startedAt: at, at, ...over });
    const known = facts([work('open', {}), work('live', { stage: 'released' }), work('phones', { app: 'mobile', stage: 'merged' }), work('secret', { title: null })], [[{ id: 'r1', title: 'wish' }], [], []]);
    const told = new Map<string, number>(), heard = Array.from({ length: 80 }, () => nextNews(known, told)!);
    expect(new Set(heard.map(({ title }) => title))).toEqual(new Set(['open', 'live', 'phones', 'wish']));
    for (const { pick, title } of heard) {
      const { about, far } = news[pick];
      if (title === 'open' && about !== 'newest') expect([about, far]).toEqual(['web', 'open']);
      if (title === 'live' && about !== 'newest') expect([about, far]).toEqual(['web', 'released']);
      if (title === 'phones' && about !== 'newest') expect([about, far]).toEqual(['mobile', 'merged']);
    }
    expect(nextNews(facts([], [[], [], []]), told)).toBeUndefined();
  });
});
