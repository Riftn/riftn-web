/**
 * Scroller Light is Scroller in daylight: white pages, the same flat panels in
 * pale grey, the same accent. It runs as Scroller everywhere (`theme` reads
 * 'scroller') with <html data-system-tone="light">, so the shared light rules
 * apply and styles/scroller.css re-dresses them in Scroller's look. The
 * Shorts slides on Home stay dark, as video does in every light theme.
 */
export const SCROLLER_LIGHT = 'scroller-light';
export const IMMERSIVE_LIGHT = 'immersive-light';

// Scroller Light shares the Scroller layout but keeps the standard avatar corners.
export function usesRoundProfileAvatar(choice: string): boolean {
  return choice === 'scroller' || choice === 'immersive' || choice === IMMERSIVE_LIGHT;
}

/** Choices that paint ink on white. */
export function isLightChoice(choice: string): boolean {
  return choice === IMMERSIVE_LIGHT || choice === 'system-light' || choice === SCROLLER_LIGHT || choice === 'light';
}

/**
 * The light and dark halves of the themes that have both. The light mode
 * toggle only switches inside one of these pairs; every other theme has no
 * light mode, so the toggle is hidden there instead of swapping themes.
 */
export const LIGHT_PAIRS: Record<string, string> = {
  system: 'system-light',
  minimal: 'light',
  scroller: SCROLLER_LIGHT,
  immersive: IMMERSIVE_LIGHT,
};
