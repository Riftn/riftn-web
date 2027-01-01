/**
 * Has the browser draw an element as if it were new, before anything is painted.
 *
 * Chrome compares where everything on screen was with where it is. It gets that
 * wrong for a post inside a rounded box that is being moved by a transform, and
 * for a list that gets a page of older lines and scrolls in one go: both count
 * as a jump of the whole screen. What has just been drawn is not compared.
 */
export function drawAfresh(element: HTMLElement): void {
  if (!('LayoutShift' in window)) return;
  const own = element.style.display;
  element.style.display = 'none';
  void getComputedStyle(element).display;
  element.style.display = own;
}
