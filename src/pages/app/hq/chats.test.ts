import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextReady } from './chats';
import { desks, LEGAL } from './floor';

type Chat = { id: string; mood: string; said: [who: number, words: string][] };
const folder = 'public/hq/chats/', EACH = 25;
const read = (file: string) => JSON.parse(readFileSync(folder + file, 'utf8'));
const files = readdirSync(folder).filter(file => file !== 'index.json');
const counts: Record<string, number> = read('index.json');
const chats: Chat[] = files.flatMap(read);
const plain = (words: string) => words.toLowerCase().replace(/[^a-z ]/g, '');

describe('the HQ team chats', () => {
  it('has every chat it promises, for every pair', () => {
    const talkers = desks.slice(0, LEGAL), pairs = talkers.flatMap((_, a) => talkers.slice(a + 1).map((_, i) => a + '-' + (a + 1 + i)));
    expect(Object.keys(counts).sort()).toEqual(pairs.sort());
    for (const [pair, count] of Object.entries(counts)) {
      const ids = Array.from({ length: Math.ceil(count / EACH) }, (_, n) => read(pair + '-' + n + '.json') as Chat[]).flat().map(({ id }) => id);
      expect(ids).toEqual(Array.from({ length: count }, (_, i) => pair + '-' + String(i).padStart(3, '0')));
    }
    expect(chats).toHaveLength(Object.values(counts).reduce((sum, count) => sum + count, 0));
  });

  it('is really the two of them talking, in lines short enough to say', () => {
    for (const { id, said } of chats) {
      const speakers = new Set(said.map(([who]) => who));
      expect(id.split('-').slice(0, 2).every(who => speakers.has(Number(who))), id).toBe(true);
      expect(said.length, id).toBeGreaterThanOrEqual(2);
      for (const [who, words] of said) {
        expect(desks[who], id).toBeDefined();
        expect(words.length, id + ' ' + words).toBeLessThanOrEqual(110);
      }
    }
  });

  it('never tells the same chat twice', () => {
    const openings = chats.map(({ said }) => plain(said[0][1] + ' ' + said[1][1]));
    expect(new Set(openings).size).toBe(chats.length);
    const words = chats.map(({ said }) => new Set(said.flatMap(([, line]) => plain(line).split(' ')).filter(word => word.length > 4)));
    const close: string[] = [];
    // Only chats that have a word in common get compared, so this stays quick with thousands of them.
    // The shortest ones can share two or three plain words by chance, so it takes more than that.
    const using = new Map<string, number[]>();
    words.forEach((one, i) => {
      const shared = new Map<number, number>();
      for (const word of one) {
        const earlier = using.get(word) ?? [];
        for (const j of earlier) shared.set(j, (shared.get(j) ?? 0) + 1);
        using.set(word, [...earlier, i]);
      }
      for (const [j, both] of shared) if (both > 3 && both / (one.size + words[j].size - both) > 0.4) close.push(chats[j].id + ' ' + chats[i].id);
    });
    expect(close).toEqual([]);
  });

  it('goes round the recorded ones, and tells the story only as far as it was read out', () => {
    const ids = ['0-1-007', '1-2-000', '1-2-001', '1-2-003', '1-2-104'], first = (_: string, choices: number[]) => choices[0];
    expect([0, 1, 2].map(told => nextReady(ids, told, first, () => 0))).toEqual(['1-2-000', '1-2-001', '1-2-000']);
    expect(nextReady(ids, 0, first, () => 0.5)).toBe('1-2-104');
    expect(nextReady(ids, 0, first, () => 0.4)).toBe('0-1-007');
    expect(nextReady(['1-2-000'], 5, first, () => 0.9)).toBe('1-2-000');
    expect(nextReady([], 0, first)).toBeUndefined();
  });
});
