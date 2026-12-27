import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { groupArcadeGames } from '@/config/arcade-creators';
import { getArcadeGame } from '@/config/arcade-games';

const read = (file: string) => readFileSync(resolve(process.cwd(), 'public/chess-game', file), 'utf8');

describe('Crownfall', () => {
  it('ships the court, rules and host bridge in the playable entry', () => {
    expect(getArcadeGame('kings-gambit')?.buildUrl()).toContain('/chess-game/crown.html');
    const html = read('crown.html');
    for (const name of ['rules.js', 'rival.js', 'three.min.js', 'sculpt.js', 'play.js', 'hall.css']) {
      expect(html).toContain('./crown/' + name);
      expect(read('crown/' + name).length).toBeGreaterThan(100);
    }
    expect(html).toContain('./index.html');
    // Taps made while the game is still loading are kept for play.js.
    expect(html.indexOf('./crown/early.js')).toBeLessThan(html.indexOf('./crown/rules.js'));
    expect(read('crown/play.js')).toContain('CrownReady');
  });

  it('plays a checkmate and restores the final position from server FEN', () => {
    const result = runInNewContext(read('crown/rules.js') + `
      const board = new window.CrownRules();
      for (const move of ['f3','e5','g4','Qh4#']) board.move(move);
      new window.CrownRules(board.fen()).isCheckmate()
    `, { window: {} });
    expect(result).toBe(true);
  });

  it('credits the creator, never Riftn, and ships their licence with the game', () => {
    const game = getArcadeGame('kings-gambit')!;
    expect(game.creator).toBeUndefined();
    expect(groupArcadeGames([game])[0]).toMatchObject({ id: 'github:alexngdev99', name: 'Alex Nguyen' });
    expect(game.description).not.toMatch(/riftn original/i);
    expect(read('crown.html')).toContain("Based on King's Gambit by Alex Nguyen");
    expect(read('crown.html')).not.toMatch(/riftn original/i);
    expect(read('LICENSE-KingsGambit.txt')).toBe(readFileSync(resolve(process.cwd(), 'LICENSE-KingsGambit'), 'utf8'));
  });

  it('gives the computer a legal move at every strength, and finds mate in one', async () => {
    const window: Record<string, unknown> = {};
    runInNewContext(read('crown/rules.js') + read('crown/rival.js'), { window, performance, setTimeout });
    const rival = window.crownRival as (fen: string, level: string) => Promise<{ from: string; to: string } | null>;
    for (const level of ['easy', 'medium', 'hard']) {
      expect(await rival('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', level)).toMatchObject({ from: 'a1', to: 'a8' });
    }
    expect(await rival('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 'hard')).toBeNull();
  }, 20_000);
});
