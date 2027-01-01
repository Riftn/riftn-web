import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { TIMED_GAMES, WON_GAMES } from '@/lib/api/dehub/arcade-boards';
import * as THREE from 'three';
import { gateFraming, homeGate } from '@/components/app/arcade/street/home-gate';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { GAME_FACTS } from '@/config/arcade-finder';
import type { ArcadePlace } from '@/components/app/arcade/arcade-places';
import { everyGame, scoreGames, holders } from '@/components/app/arcade/score-sources';
import { NEXT, pickedScore, PREVIOUS } from '@/components/app/arcade/street/marquee';

vi.mock('@/lib/api/arcade-leaderboard', () => ({
  fetchRunBoard: async () => [{ wallet: 'first', value: '81.8%' }, { wallet: 'second', value: '81.8%' }],
  fetchChessLadder: async () => [{ wallet: 'rook', value: '1251', provisional: true }],
}));
vi.mock('@/lib/arena/arena-session', () => ({
  fetchArenaBoard: async () => ({ top: [{ name: 'Sage', rank: 1, kills: 12, wins: 3 }] }),
}));
vi.mock('@/lib/api/dehub/games', () => {
  const player = { username: 'ash', address: '0x1234abcd' };
  return {
    sillyState: async () => ({ leaderboard: [{ player, rank: 1, totalMined: 710 }] }),
    streamWichState: async () => ({ leaderboard: [{ player, rank: 1, totalEarned: 509 }] }),
    chestardState: async () => ({
      leaderboard: [{ player, rank: 1, best: 410 }], daily: { leaderboard: [{ player, rank: 1, best: 270 }] },
    }),
    playCoinsOverview: async () => ({ leaderboard: [{ symbol: 'CAT', name: 'Cat', holders: 41 }] }),
    playCoinState: async () => ({ leaderboard: [{ player, rank: 1, balance: 12 }] }),
  };
});

vi.mock('@/lib/api/dehub/arcade-boards', async (actual) => ({
  ...await actual<typeof import('@/lib/api/dehub/arcade-boards')>(),
  arcadeBoards: async () => {
    const player = { username: 'ash', address: '0x1234abcd' };
    return {
      barca: { unit: 'time', rows: [{ rank: 1, total: 5_400_000, player }] },
      okey: { unit: 'wins', rows: [{ rank: 1, total: 4, player }] },
    };
  },
}));

const ids = ['street-slayer','kings-gambit','chestard','claude-of-duty','sillycoin','streamwich','playcoins'];
const place = (id: string) => ({ id } as ArcadePlace);
const games = scoreGames(ids.map(place));
const read = (index: number) => games[index].read(new AbortController().signal);

describe('The Home scoreboard', () => {
  it.each([[360,800], [390,844], [844,390], [1440,900]])('keeps the board in frame at %i by %i', (width,height) => {
    const aspect = width / height, tall = aspect <= .85, distance = tall ? 22 : 19;
    const eye = new THREE.PerspectiveCamera(tall ? 66 : 54,aspect,.1,200);
    eye.zoom = gateFraming(distance,aspect,eye.fov,tall ? 1 : 1.38).zoom;
    eye.position.set(0,5.25,distance);
    eye.lookAt(0,7.7,0);
    eye.setViewOffset(width,height,0,height*(tall ? .065 : .01),width,height);
    eye.updateMatrixWorld();
    for (const x of [-10.35,10.35]) {
      const top = new THREE.Vector3(x,16.58,.6).project(eye);
      expect(Math.abs(top.x)).toBeLessThan(1);
      expect(top.y).toBeLessThan(.84);
      expect(new THREE.Vector3(x,0,0).project(eye).y).toBeGreaterThan(-1);
    }
  });

  it('leaves the centre open and picks the sign independently of the arch', () => {
    const kept: { dispose: () => void }[] = [];
    const keep = <T extends { dispose: () => void }>(item: T) => { kept.push(item); return item; };
    const pen = {
      canvas: { width: 768, height: 448 }, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      scale: vi.fn(), translate: vi.fn(), arc: vi.fn(), save: vi.fn(), restore: vi.fn(), fillRect: () => {},
      createRadialGradient: () => ({ addColorStop: vi.fn() }), createLinearGradient: () => ({ addColorStop: vi.fn() }),
    };
    const canvas: { getContext(kind: '2d'): CanvasRenderingContext2D | null } = HTMLCanvasElement.prototype;
    const context = vi.spyOn(canvas, 'getContext').mockReturnValue(pen as unknown as CanvasRenderingContext2D);
    try {
      const gate = homeGate(keep,4,true,vi.fn());
      const root = new THREE.Group();
      root.add(gate.group);
      root.scale.setScalar(4);
      root.updateMatrixWorld(true);
      const hit = (x: number,y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,18),new THREE.Vector3(0,0,-1))
        .intersectObject(root,true)[0]?.object.userData.part;
      expect(hit(0,5)).toBeUndefined();
      expect(hit(0,10.3)).toBeUndefined();
      expect(hit(5.1,5)).toBe('surround');
      expect(hit(-7.05,5)).toBe('surround');
      expect(hit(6.3,5)).toBeUndefined();
      expect(hit(0,13)).toBe('scores');
      gate.close();
    } finally { context.mockRestore(); kept.forEach(item => item.dispose()); }
  });

  it('only includes open competitions on this street, in the same order on both clients', () => {
    expect(scoreGames([...ids].reverse().map(place)).map(g => g.id)).toEqual(ids);
        expect(scoreGames([place('hq'), place('square'), { ...place('chestard'), soon: true },
      { ...place('sillycoin'), listing: { slug: 'sillycoin', hidden: true, editable: true } }])).toEqual([]);
  });

  it('keeps the game’s tie-break and provisional ratings intact', async () => {
    expect((await read(0)).rows.map(r => [r.wallet, r.rank])).toEqual([['first', 1], ['second', 2]]);
    expect((await read(1)).rows[0]).toMatchObject({ value: '1251', provisional: true });
  });

  it('has a board for every game that opens on Riftn', () => {
    // Last Chad Standing keeps its ladder itself, the server has no board for it yet.
    const notGames = ['square', 'hq', 'last-chad-standing', 'frostline'];
    const slugs = [...Object.keys(GAME_FACTS).filter(id => !notGames.includes(id)), ...ARCADE_GAMES.filter(g => !g.unlisted && !notGames.includes(g.slug)).map(g => g.slug)];
    const boards = scoreGames([...new Set(slugs)].map(place)).map(g => g.id as string);
    expect([...new Set(slugs)].filter(id => !boards.includes(id))).toEqual([]);
  });

  it('ranks games without a score by wins or by time played', async () => {
    const board = (id: string) => scoreGames([place(id)])[0].read(new AbortController().signal);
    expect((await board('okey')).rows).toEqual([expect.objectContaining({ username: 'ash', rank: 1, value: '4' })]);
    expect((await board('okey')).rows[0].unit).toBe('wins');
    expect((await board('barca')).rows[0]).toMatchObject({ unit: 'time', value: '5400000' });
    // The server may not know a new game yet.
    expect((await board('smashed')).rows).toEqual([]);
  });

  it('adds up places over every game, however each one counts', () => {
    const row = (username: string, rank: number) => ({ username, rank, name: username.toUpperCase() });
    const table = everyGame([[row('ash', 1), row('bo', 2), row('', 3)], [row('Bo', 1), row('cy', 10), row('dee', 11)], [row('ash', 2), row('ash', 3)]]);
    expect(table.map(r => [r.rank, r.name, r.value])).toEqual([[1, 'ASH', '19'], [1, 'BO', '19'], [3, 'CY', '1']]);
  });

  it('keeps daily scores separate and uses the public figure for each game', async () => {
    const chest = await read(2);
    expect(chest.daily?.[0].value).toBe('270');
    expect(chest.rows[0]).toMatchObject({ value: '410', name: 'ash' });
    expect((await read(3)).rows[0].value).toBe('12');
    expect((await read(4)).rows[0].value).toBe('710');
    expect((await read(5)).rows[0].value).toBe('509');
    expect((await read(6)).rows[0]).toEqual({ name: 'Cat', coin: 'CAT', rank: 1, value: '41' });
    expect((await holders('CAT')).rows[0]).toMatchObject({ name: 'ash', value: '12' });
  });

  it('turns the page at either end of the sign and opens the game shown between them', () => {
    const sign = { id: 'barca', title: 'Barca', rows: [], turns: true };
    expect([.03, .5, .97].map(u => pickedScore(sign, u))).toEqual([PREVIOUS, 'barca', NEXT]);
    expect([.03, .5, .97].map(u => pickedScore({ ...sign, turns: false }, u))).toEqual(['barca', 'barca', 'barca']);
  });

  it('has a logo for every game with a page', () => {
    for (const { id } of scoreGames([...ids, ...TIMED_GAMES, ...WON_GAMES].map(place))) expect(existsSync(`public/arcade/signs/${id}.svg`), id).toBe(true);
  });
});
