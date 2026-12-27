/** The click comes right behind the lifted finger; this is only the wait for it. */
const AFTER_RELEASE_MS = 350;

/**
 * A hold opens a menu while the finger is still down. The click that lifting
 * it makes lands on whatever is under it by then, so it pressed a row of the
 * menu that had just opened. Call this as the hold fires: that one click is
 * dropped, and the next press works as normal.
 */
export function swallowReleaseClick() {
  let timer = 0;
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('pointerup', onRelease, true);
    window.removeEventListener('pointercancel', onRelease, true);
    window.removeEventListener('pointerdown', onPress, true);
  };
  const onClick = (event: MouseEvent) => {
    // A key or a screen reader pressing a button has no finger behind it.
    if (!event.detail) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  const onRelease = (event: PointerEvent) => {
    if (event.isPrimary === false) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, AFTER_RELEASE_MS);
  };
  const onPress = (event: PointerEvent) => {
    if (event.isPrimary !== false) stop();
  };
  window.addEventListener('click', onClick, true);
  window.addEventListener('pointerup', onRelease, true);
  window.addEventListener('pointercancel', onRelease, true);
  window.addEventListener('pointerdown', onPress, true);
}
