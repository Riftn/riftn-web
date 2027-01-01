import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { BACKDROPS, drawLoader } from '@/components/app/arcade/loaders/loader';
import { dismissCurtain, dropCurtain, gameAt, keepCurtainFor, openCurtain, raiseCurtain } from '@/components/app/arcade/loaders/curtain';

const up = () => document.querySelector<HTMLElement>('[data-game-curtain]')?.dataset.gameCurtain;

describe('the Riftn Games loading screen', () => {
  it('leaves a game with its own loading screen to that, and only such a game', () => {
    expect(ARCADE_GAMES.filter((game) => game.hasOwnBootScreen).map((game) => game.slug).sort())
      .toEqual(ARCADE_GAMES.filter((game) => BACKDROPS[game.slug]).map((game) => game.slug).sort());
  });

  it('writes the name as text', () => {
    expect(drawLoader('<img src=x>"', 1000)).not.toContain('<img');
  });
});

describe('the curtain', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { dismissCurtain(); vi.useRealTimers(); });

  it('knows which addresses open a game', () => {
    expect(gameAt('/arcade/okey')).toBe('okey');
    expect(gameAt('/arcade/kings-gambit/online')).toBe('kings-gambit');
    expect(gameAt('/app/playcoins')).toBe('playcoins');
    expect(gameAt('/build', '?hq=1')).toBe('hq');
    for (const path of ['/arcade', '/arcade/', '/app/arcade', '/arcade/street', '/build', '/square', '/arcadefan']) expect(gameAt(path), path).toBeNull();
  });

  it('is there with the tap, stays the same one for the page, and goes when the game is there', () => {
    openCurtain({ title: 'Okey 101' }, '/arcade/okey');
    expect(up()).toBe('okey');
    const box = document.querySelector('[data-game-curtain]');
    expect(raiseCurtain('okey')).toBe(box);
    dropCurtain();
    vi.advanceTimersByTime(2000);
    expect(up()).toBeUndefined();
  });

  it('does not follow somebody to another page', () => {
    raiseCurtain('okey');
    keepCurtainFor('okey');
    expect(up()).toBe('okey');
    keepCurtainFor(null);
    expect(up()).toBeUndefined();
  });

  it('leaves the square its own way in', () => {
    openCurtain({ title: 'Town Hall Square' }, '/square');
    expect(up()).toBeUndefined();
  });

  it('never holds anybody for good', () => {
    raiseCurtain('okey');
    vi.advanceTimersByTime(180_001);
    expect(up()).toBeUndefined();
  });
});
