/**
 * The parts of a comic's card that the page draws itself, before the app and
 * comic.css are there (src/boot/first-post-card.ts). ComicDeck uses the same
 * numbers, and a test holds the colours to the ones in comic.css.
 */
import { isComicBorder } from '@/lib/comic-borders';

/** Every comic page is shown from the copy of this width. */
export const COMIC_WIDTH = 720;

/** The art box takes the first page's shape, kept between tall and wide. */
export const comicRatio = (ratio?: number) => ratio ? Math.max(0.62, Math.min(1.5, ratio)) : undefined;

/** Light, accent and deep foil, and the face under it, per border preset and per theme. */
export const COMIC_FOILS: Record<string, string> = {
  silver: '#f5f7fa #b9c0c9 #7c858f #121418',
  bronze: '#f4d1a6 #b97a45 #6f4220 #170f0a',
  'matte-black': '#3a3a3f #2c2c30 #18181b #0e0e10',
  'carbon-fibre': '#3a3a40 #2a2a2e #121214 #0d0d0f',
  shiny: '#ffffff #c7ced6 #2c3137 #0f1114',
  holographic: '#fff1b8 #c9a6ff #6ea8ff #120f1c',
  glitter: '#f3eefc #d6c8f5 #9f92c4 #14111c',
  horror: '#ffd0d4 #ff6874 #a92c3a #150c0f',
  hazy: '#f1dcff #c08bff #6d3fb4 #150f20',
  cosmic: '#dfe3ff #8f9bff #3f47b4 #0f1120',
  osaka: '#ffd6ea #ff6fb5 #a3306b #180d16',
  jungle: '#eef3cf #b9d38a #5f7a33 #19140d',
  war: '#d4fffd #4fe3e0 #1d7f7d #08130f',
  hacker: '#d6ffe4 #39ff88 #138a43 #03100a',
  island: '#e0f4ff #7dd3fc #2a7fb0 #0e1828',
  winter: '#f2fbff #bae6fd #6aa6c9 #101823',
  lavalamp: '#ffe6cc #fdba74 #b5622a #1a0d08',
  gold: '#f7e7b4 #c9a24e #a9822f #15101a',
};

export function comicFoil(border: unknown, theme: string | undefined): { foil: string; face: string } {
  const [light, accent, deep, face] = (COMIC_FOILS[isComicBorder(border) ? border : theme || ''] || COMIC_FOILS.gold).split(' ');
  return { foil: `linear-gradient(160deg, ${light}, ${accent} 28%, ${light} 52%, ${deep} 76%, ${light})`, face };
}
