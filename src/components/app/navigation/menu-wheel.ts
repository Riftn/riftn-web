/** One wheel gesture moves one tab. Nested lists keep native scrolling. */
export function bindMenuWheel(root: HTMLElement, move: (direction: number) => void) {
  let turned = 0;
  let at = -Infinity;
  const onWheel = (event: WheelEvent) => {
    if (event.defaultPrevented || event.ctrlKey || !event.cancelable) return;
    for (let el = event.target instanceof Element ? event.target : null; el && el !== root; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return;
    }
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    if (event.timeStamp - at < 160) return;
    if (Math.sign(turned) !== Math.sign(delta)) turned = 0;
    turned += delta * (event.deltaMode ? 30 : 1);
    if (Math.abs(turned) < 40) return;
    at = event.timeStamp;
    move(Math.sign(turned));
    turned = 0;
  };
  root.addEventListener('wheel', onWheel, { passive: false });
  return () => root.removeEventListener('wheel', onWheel);
}
