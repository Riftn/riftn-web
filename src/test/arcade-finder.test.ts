import { expect, it } from 'vitest';
import { ARCADE_GAMES } from '@/config/arcade-games';
import ar from '@/i18n/locales/ar.json';
import en from '@/i18n/locales/en.json';
import es from '@/i18n/locales/es.json';
import fr from '@/i18n/locales/fr.json';
import nl from '@/i18n/locales/nl.json';
import tr from '@/i18n/locales/tr.json';
import { ANY, findGames, GAME_FACTS, inArcadeOrder, type Findable } from '@/config/arcade-finder';

const game = (id: string, title: string, creator: string, words = ''): Findable => ({ id, title, line: '', creator, words });
const GAMES = [game('tide-crown', 'Tide Crown', 'Arnoud'), game('okey', 'Okey 101', 'Çağla', 'Online'), game('faultline', 'Faultline', 'Jesse')];
const ids = (look: Partial<typeof ANY>) => findGames(GAMES, (one) => one, { ...ANY, ...look }).map(({ id }) => id);

it('knows the kind of every game that is listed', () => {
  expect(ARCADE_GAMES.filter((one) => !one.unlisted && !GAME_FACTS[one.slug]).map((one) => one.slug)).toEqual([]);
  // A game with an online mode of its own says so.
  for (const one of ARCADE_GAMES) if (one.online || one.onlineHref) expect(GAME_FACTS[one.slug].ways, one.slug).toContain('online');
});

it('says what every game is and the memory it needs, short enough for one line on its machine', () => {
  for (const [lang, { arcade }] of Object.entries({ en, ar, es, fr, nl, tr })) {
    const about: Record<string, string> = arcade.about;
    for (const id of [...Object.keys(GAME_FACTS), ...ARCADE_GAMES.filter((one) => !one.unlisted).map((one) => one.slug)]) {
      expect(about[id]?.length, `${lang} ${id}`).toBeGreaterThan(0);
      expect(about[id].length, `${lang} ${id}`).toBeLessThanOrEqual(42);
    }
  }
  for (const [id, { ram }] of Object.entries(GAME_FACTS)) expect([4, 8, 16, 32], id).toContain(ram);
});

it('finds by title, creator and kind, whatever the accents', () => {
  expect(ids({ query: 'crown arn' })).toEqual(['tide-crown']);
  expect(ids({ query: 'cagla' })).toEqual(['okey']);
  expect(ids({ query: 'online' })).toEqual(['okey']);
  expect(ids({ query: 'nothing' })).toEqual([]);
});

it('opens with Last Chad Standing, Smashed and the other originals, then the rest, newest first', () => {
  const made = ['square', 'barca', 'smashed', 'street-slayer', 'hq', 'last-chad-standing'].map(id => ({ ...game(id, id, 'Riftn'), original: true }));
  const others = ['okey', 'poker', 'gods-eye', 'frostline', 'tide-crown'].map(id => game(id, id, 'Maker'));
  expect(findGames([...others, ...made], one => one, ANY).map(one => one.id)).toEqual([
    'last-chad-standing', 'smashed', 'barca', 'hq', 'street-slayer', 'square', 'poker', 'frostline', 'tide-crown', 'okey', 'gods-eye',
  ]);
  const registry = inArcadeOrder(ARCADE_GAMES), after = registry.findIndex((one) => one.creator !== 'riftn');
  expect(registry.slice(0, 2).map((one) => one.slug)).toEqual(['last-chad-standing', 'smashed']);
  expect(registry.slice(after).filter((one) => one.creator === 'riftn')).toEqual([]);
});

it('sorts by newest with the square at the end', () => {
  const games = ['square', 'okey', 'hq', 'barca', 'last-chad-standing', 'frostline', 'tide-crown', 'home-for-christmas', 'smashed'].map(id => game(id, id, 'Maker'));
  expect(findGames(games, one => one, { ...ANY, sort: 'newest' }).map(one => one.id)).toEqual([
    'smashed', 'last-chad-standing', 'barca', 'hq', 'home-for-christmas', 'frostline', 'tide-crown', 'okey', 'square',
  ]);
});

it('filters and orders', () => {
  expect(ids({ way: 'multi' })).toEqual(['tide-crown', 'okey']);
  expect(ids({ way: 'multi', genre: 'table' })).toEqual(['okey']);
  expect(ids({ creator: 'Jesse' })).toEqual(['faultline']);
  expect(ids({ sort: 'name' })).toEqual(['faultline', 'okey', 'tide-crown']);
  expect(ids({ sort: 'newest' })).toEqual(['tide-crown', 'faultline', 'okey']);
});

it('finds a game however its name is typed', () => {
  const named = [game('gods-eye', "God’s Eye", 'Riftn'), game('kings-gambit', 'Crownfall', 'Riftn'), game('last-chad-standing', 'Last Chad Standing', 'Riftn'), game('home-for-christmas', 'Home for Christmas', 'Riftn')];
  const found = (query: string) => findGames(named, (one) => one, { ...ANY, query }).map(({ id }) => id);
  for (const query of ['gods eye', "god's eye", 'God’s', 'godseye']) expect(found(query), query).toEqual(['gods-eye']);
  for (const query of ["king's gambit", 'kings gambit', 'crownfall']) expect(found(query), query).toEqual(['kings-gambit']);
  expect(found('lastchad')).toEqual(['last-chad-standing']);
  expect(found('home-for')).toEqual(['home-for-christmas']);
  expect(found('@riftn')).toHaveLength(4);
});
