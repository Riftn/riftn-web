import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = resolve(process.cwd(), 'public/home-for-christmas-game/js');
const read = (file: string) => readFileSync(resolve(DIR, file), 'utf8');

// Places that end at a plain number, in the order the game plays them.
const PLACES: Record<number, string> = { 0: 'stage.js', 2: 'level3.js', 3: 'hall.js', 4: 'slope.js', 5: 'level4.js', 6: 'roofs.js' };

/** The border of each place, as joins.js writes it: `a: 1090` or `a: A => A.end - 28`. */
const borders = () => [...read('joins.js').matchAll(/^ {2}\{ (?:open: 1, )?(?:go: \d+, )?a: (?:A => )?([^,]+),/gm)].map(m => m[1].trim());

describe('Home for Christmas: one place runs into the next', () => {
  it('keeps every border close to where its place ends, so she can land', () => {
    const list = borders();
    expect(list).toHaveLength(9);
    for (const [i, file] of Object.entries(PLACES)) {
      const end = Number(/S\.end = (\d+);/.exec(read(file))?.[1]);
      expect(Math.abs(Number(list[Number(i)]) - end), file).toBeLessThan(80);
    }
  });

  it('moves the landing on the ice with the length of the owl flight', () => {
    expect(borders()[1]).toBe('A.end - 28');
  });
});
