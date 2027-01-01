import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARCADE_GAMES } from '@/config/arcade-games';

/**
 * The Arcade on a TV (public/tv-play). The TV pages keep their own short list
 * so the TV app can read it without the site's bundle; these keep the two
 * lists, and the one line each game page carries, from drifting apart.
 */
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
type TvGame = { slug: string; art: string; url: string; source: string; saves?: boolean; own?: boolean; ram: number; siteOnly?: boolean; firstParty?: boolean; pad: { look?: boolean; sticks: string[]; buttons: [number, string, string?][] } };
const listed = (JSON.parse(read('public/tv-play/games.json')) as { games: TvGame[] }).games;
// Last Chad Standing has its own site and is not in the Arcade list.
const games = listed.filter((g) => g.url.startsWith('/'));
/**
 * Not on the TV yet: two are hosted on sites of their own, and Home for
 * Christmas stopped a test TV responding while it loaded, and Jungle Trail
 * stayed black there for eight minutes and then did the same. Crownfall shut the test TV down
 * within a minute, five times out of five.
 */
const NOT_YET = new Set(['last-chad-standing', 'smashed', 'barca', 'home-for-christmas', 'jungle-trail', 'kings-gambit']);
const player = read('public/tv-play/play.js');
const headers = read('public/_headers');

describe('games on a TV', () => {
  it('offers every Arcade game', () => {
    expect(games.map((g) => g.slug).sort()).toEqual(ARCADE_GAMES.map((g) => g.slug).filter((slug) => !NOT_YET.has(slug)).sort());
  });

  it.each(games.map((g) => [g.slug, g] as const))('%s matches the Arcade and loads the TV controls', (slug, tv) => {
    const game = ARCADE_GAMES.find((g) => g.slug === slug)!;
    const path = tv.url.split(/[?#]/)[0];
    expect(game.buildUrl().split(/[?#]/)[0]).toBe(path);
    expect(new URL(game.buildUrl(), 'https://riftn.com').searchParams.get('v')).toBe(new URL(tv.url, 'https://riftn.com').searchParams.get('v'));
    expect(tv.source).toBe(game.exitSource);
    expect(!!tv.saves).toBe(!!game.saves);
    expect(existsSync(resolve(process.cwd(), `public${tv.art}`))).toBe(true);
    // TVs draw a vector picture anew on every frame, and some newer ones stop responding on it.
    expect(tv.art).not.toMatch(/\.svg$/);
    const page = read(`public${path}`);
    const tag = page.indexOf(`<script src="/tv-play/play.js" data-game="${slug}"></script>`);
    expect(tag).toBeGreaterThan(-1);
    // First, so the game only ever sees the merged controller.
    expect(page.search(/<script/)).toBe(tag);
    expect(player).toContain(`source: '${tv.source}'`);
  });

  it.each(listed.map((g) => [g.slug, g] as const))('%s shows every control as a moving picture', (slug, tv) => {
    const has = (name: string) => existsSync(resolve(process.cwd(), `public/tv-play/moves/${slug}/${name}.webp`));
    // Tide Crown's Back closes a card, which has no move to show.
    for (const [, word, name] of tv.pad.buttons) expect(slug === 'tide-crown' && word === 'Back' ? !name : has(name ?? ''), `${slug}: ${word}`).toBe(true);
    expect(tv.pad.sticks).toHaveLength(tv.pad.look ? 2 : 1);
    for (const name of tv.pad.sticks) expect(has(name), `${slug}: ${name}`).toBe(true);
    // The Back menu on the TV names its pictures in the help rows.
    const help = player.split(`source: '${slug === 'last-chad-standing' ? 'none' : tv.source}'`)[1] ?? player.split("'last-chad-standing': {")[1];
    const rows = [...help.split('help: {')[1].split('\n      },')[0].matchAll(/\['[^']*', '[^']*'(?:, '([^']*)')?\]/g)];
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) expect(has(row[1] ?? ''), `${slug}: ${row[0]}`).toBe(true);
  });

  it('says how much memory a TV needs, with the light games first', () => {
    const ram = listed.map((g) => g.ram);
    for (const gb of ram) expect([1, 2, 4, 8]).toContain(gb);
    expect(ram).toEqual([...ram].sort((a, b) => a - b));
  });

  it('gives storage only to a game on another address', () => {
    for (const g of listed) expect(!!g.own, g.slug).toBe(g.url.startsWith('https://') && !g.url.startsWith('https://riftn.com'));
  });

  it('keeps wallets out of frames that are not ours', () => {
    const open = headers.split('# Playing on a TV.')[1];
    for (const g of games.filter((x) => x.firstParty)) {
      expect(g.siteOnly).toBe(true);
      expect(open).not.toContain(`/${g.url.split('/')[1]}/`);
    }
  });
});
