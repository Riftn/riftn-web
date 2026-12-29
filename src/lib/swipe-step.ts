/** How far a slow drag must travel to turn the page. */
export const SWIPE_DISTANCE_PX = 80;
/** A release this fast (px/s) turns the page whatever the distance. */
export const SWIPE_VELOCITY = 300;

/**
 * Which way a released drag pages: 1 = next, -1 = previous, 0 = stay.
 * A flick back against the pull means "never mind": it returns the slide
 * rather than turning the page, in either direction.
 */
export function swipeStep(offset: number, velocity: number): 1 | -1 | 0 {
  if (Math.abs(velocity) > SWIPE_VELOCITY && offset !== 0) {
    if (Math.sign(velocity) !== Math.sign(offset)) return 0;
    return velocity < 0 ? 1 : -1;
  }
  if (offset < -SWIPE_DISTANCE_PX) return 1;
  return offset > SWIPE_DISTANCE_PX ? -1 : 0;
}
