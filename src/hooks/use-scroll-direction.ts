apshot);
}
    if (!trackingPageTouch || e.touches.length !== 1) return;
    trackingPageTouch = false;
    if (e.touches.length !== 1) return;
    // Resolve ownership once per gesture. Nested lists, tab strips and
    // drawers can move independently of the page behind them.
    let owner: HTMLElement | null = null;
    for (let node = e.target instanceof Element ? e.target : null;
         node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches('[role="dialog"], [role="alertdialog"], [data-vaul-drawer]')) return;
      if (node.matches(SCROLL_NAV_SOURCE_SELECTOR)) { owner = node; break; }
      const style = window.getComputedStyle(node);
      if ((/auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) ||
          (/auto|scroll/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1)) return;
    }
    activeScroller = owner;
    trackingPageTouch = true;
  let trackingPageTouch = false;
  else if (!holdUntilInput && stickyNavVisible && y >= TOP_THRESHOLD && y >= getStickyNavHideThreshold()) setStickyNavVisible(false);
