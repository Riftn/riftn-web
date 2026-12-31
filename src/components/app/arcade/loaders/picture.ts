import { getArcadeGame } from '@/config/arcade-games';
import { wantsMotion } from '../arcade-view';
import { BACKDROPS, drawLoader, OPEN_MS } from './loader';

export { OPEN_MS };

/** Names for somebody who comes in by a link. From the street a game brings its own. */
const NAMES: Record<string, string> = {
  okey: 'Okey 101', sillycoin: 'SillyCoin', streamwich: 'StreamWich', playcoins: 'PlayCoin', chestard: 'Chestard', splurge: 'Splurge',
  spend: 'SPEND!', gratitude: 'Gratitude pen pals', 'correspondence-chess': 'Correspondence chess', 'santa-dash': 'Santa Dash',
};

/** How long each game took the last time, so its bar arrives about when the game does. */
const TOOK = 'riftn.arcade.took';
const times = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(TOOK) ?? '{}') ?? {}; } catch { return {}; } };
export const remember = (slug: string, ms: number) => {
  try { localStorage.setItem(TOOK, JSON.stringify({ ...times(), [slug]: Math.round(ms) })); } catch { /* a private window forgets it */ }
};

/** The loading screen for a game, as HTML. `drawn` is false where the game has its own and this is only its backdrop. */
export function picture(slug: string, title?: string): { html: string; drawn: boolean } {
  if (BACKDROPS[slug]) return { html: `<div style="position:absolute;inset:0;background:${BACKDROPS[slug]}"></div>`, drawn: false };
  const game = getArcadeGame(slug), last = times()[slug];
  const tau = last ? Math.min(60_000, Math.max(500, last / 2.2)) : game?.bootTauMs ?? 900;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches && !wantsMotion();
  return { html: drawLoader(title ?? game?.title ?? NAMES[slug] ?? '', tau, still), drawn: true };
}
