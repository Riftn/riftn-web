// Use physical edges so the same adjustment works with negative RTL scrollLeft.
export function railDelta(row: DOMRect, chip: DOMRect, inset: number, rtl: boolean) {
  const start = chip.left - row.left - inset;
  const end = chip.right - row.right + inset;
  if (chip.width > row.width - 2 * inset) return rtl ? end : start;
  return Math.min(0, start) || Math.max(0, end);
}

// Only move this strip. scrollIntoView can also move the surrounding cached feed.
export function followSelection(row: HTMLElement, track: HTMLElement, inset: number) {
  const selected = '[aria-pressed="true"], [aria-selected="true"], [data-active="true"]';
  let last: HTMLElement | null = null;
  function reveal() {
    if (!last?.matches(selected) || !track.contains(last)) last = track.querySelector<HTMLElement>(selected);
    const chip = last;
    if (!chip || !row.clientWidth) return;
    const left = railDelta(row.getBoundingClientRect(), chip.getBoundingClientRect(), inset, getComputedStyle(row).direction === 'rtl');
    if (Math.abs(left) >= 1) row.scrollBy({ left, behavior: 'instant' });
  }
  reveal();
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);
  resize?.observe(row);
  resize?.observe(track);
  const changes = new MutationObserver(records => {
    // Category filters can have several selections. Follow the newest one.
    for (const { type, target } of records) {
      if (type === 'attributes' && target instanceof HTMLElement && target.matches(selected)) last = target;
    }
    reveal();
  });
  changes.observe(track, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['aria-pressed', 'aria-selected', 'data-active'],
  });
  return () => {
    changes.disconnect();
    resize?.disconnect();
  };
}
