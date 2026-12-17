import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { getArcadeGame } from '@/config/arcade-games';

const read = (file: string) => readFileSync(resolve(process.cwd(), 'public/chess-game', file), 'utf8');

describe('Crownfall', () => {
  it('ships the court, rules and host bridge in the playable entry', () => {
    expect(getArcadeGame('kings-gambit')?.buildUrl()).toContain('/chess-game/crown.html');
    const html = read('crown.html');
    for (const name of ['rules.js', 'three.min.js', 'sculpt.js', 'play.js', 'hall.css']) {
      expect(html).toContain('./crown/' + name);
      expect(read('crown/' + name).length).toBeGreaterThan(100);
    }
    expect(html).toContain('./index.html');
  });

  it('plays a checkmate and restores the final position from server FEN', () => {
    const result = runInNewContext(read('crown/rules.js') + `
      const board = new window.CrownRules();
      for (const move of ['f3','e5','g4','Qh4#']) board.move(move);
      new window.CrownRules(board.fen()).isCheckmate()
    `, { window: {} });
    expect(result).toBe(true);
  });
});
