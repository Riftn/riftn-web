/**
 * Turning a page of the wrap up by hand. The viewer knows the hand and which page is next, the scene
 * draws the change; this is all they tell each other.
 */
export interface YearTurn {
  /** Where a hand has the page right now, 0 to 1. Null when nobody holds it. */
  pull: number | null;
  /** Let go too early: run when the old page is whole again. */
  undo: (() => void) | null;
  /** 1 on, -1 back. Set when a hand starts a turn; otherwise the scene works it out. */
  way: 1 | -1 | null;
  /** The scene is drawing, so a page can be held halfway. */
  live: boolean;
  /** A video is being drawn: the page behind the sheet stands still, so the video gets the whole machine. */
  asleep: boolean;
}

export const yearTurn: YearTurn = { pull: null, undo: null, way: null, live: false, asleep: false };

/** How far across the page a hand goes for a whole turn. */
const REACH = 0.7;

export const pullOf = (dx: number, way: 1 | -1, width: number) => Math.min(1, Math.max(0, (-dx * way) / (width * REACH)));
/** Far enough, or thrown: `speed` is in page widths a second. */
export const turnsOver = (pull: number, speed: number) => (pull > 0.3 && speed > -0.4) || (pull > 0.04 && speed > 0.9);
