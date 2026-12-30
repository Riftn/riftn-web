/**
 * Bottom bar colour "My badge colour" (Settings > Appearance): the bar's rim,
 * icons and glow in the colour of the badge tier you hold, taken from each
 * badge's own art. Megalodon is the gold one. Same table on the app
 * (libs/navBadgeColours.ts).
 */

export interface NavTint {
  /** Resting icons and the rim. */
  ink: string;
  /** The open tab and the middle button's glyph. */
  hi: string;
  /** Glow colour as "r g b". */
  glow: string;
}

export const GOLD_TINT: NavTint = { ink: '#e8b647', hi: '#ffd56e', glow: '255 186 56' };

export const BADGE_NAV_TINTS: Record<string, NavTint> = {
  'Giant Tortoise': { ink: '#c98a5c', hi: '#e8b08a', glow: '201 138 92' },
  'Crab': { ink: '#e3824f', hi: '#ffab80', glow: '227 130 79' },
  'Piranha': { ink: '#3aa8f0', hi: '#8fd0ff', glow: '58 168 240' },
  'Ghost Lobster': { ink: '#cfd6de', hi: '#ffffff', glow: '207 214 222' },
  'Octopus': { ink: '#a46bff', hi: '#cfb0ff', glow: '164 107 255' },
  'King Cobra': { ink: '#3fc98a', hi: '#8ff0c0', glow: '63 201 138' },
  'Crocodile': { ink: '#b9c0c8', hi: '#eef1f4', glow: '185 192 200' },
  'Dolphin': { ink: '#4d9bff', hi: '#9cc8ff', glow: '77 155 255' },
  'Tiger Shark': { ink: '#c8d0d9', hi: '#ffffff', glow: '200 208 217' },
  'Great White Shark': { ink: '#dde4ea', hi: '#ffffff', glow: '221 228 234' },
  'Killer Whale': { ink: '#e9edf1', hi: '#ffffff', glow: '233 237 241' },
  'Blue Whale': { ink: '#4a86ff', hi: '#9dbcff', glow: '74 134 255' },
  'Megalodon': GOLD_TINT,
};

/** The tint for a tier, gold when there is no badge yet. */
export function navTintFor(tier: string | null | undefined): NavTint {
  return (tier && BADGE_NAV_TINTS[tier]) || GOLD_TINT;
}
