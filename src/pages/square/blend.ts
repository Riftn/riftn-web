/**
 * Going from one move to the next. The graphics card mixes two moves, never
 * three, so a change that comes in the middle of another either turns round or
 * waits for its moment. Nobody's arms ever jump.
 */
export type Blend<M> = {
  now: M; at: number; pace: number; was: M; wasAt: number; wasPace: number;
  /** How far over from the one to the other, and whether something else is waiting. */
  ease: number; hurry: boolean;
};
/** From here on nobody sees what is left of the move before. */
const OVER = 0.93;
/** How much of the new move shows. */
export const mixed = (ease: number) => 1 - (1 - ease) ** 2 * (1 + 2 * ease);

/** Starts a move from `at`, or goes `back` to the one before. Nothing if it has to wait. */
export function change<M>(one: Blend<M>, next: M, at: number, back: boolean): 'new' | 'back' | null {
  if (one.ease >= OVER) { one.was = one.now; one.wasAt = one.at; one.wasPace = one.pace; one.now = next; one.at = at; one.ease = 0; one.hurry = false; return 'new'; }
  if (back && next === one.was) { [one.now, one.was] = [one.was, one.now]; [one.at, one.wasAt] = [one.wasAt, one.at]; [one.pace, one.wasPace] = [one.wasPace, one.pace]; one.ease = 1 - one.ease; one.hurry = false; return 'back'; }
  one.hurry = true; return null;
}

/** When the last pose of a recording comes that began its round before `at`: whoever goes on to something else stays in it, rather than begin again. */
export function last(at: number, count: number, rate: number) {
  const long = count / rate, end = (Math.floor(at / long) + 1) * long - 1 / rate; return at > end ? end + long : end;
}
