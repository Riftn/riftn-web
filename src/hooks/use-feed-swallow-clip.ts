import { useContext, useLayoutEffect, type RefObject } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

// The bar on these is the same clear glass as every box on the page. Words or a
// bright photo passing behind it would make its labels unreadable, so the page
// ends at the bar's LOWER edge and only the scenery is ever behind the glass.
const SCENE_THEMES = ['glass', 'cosmic', 'hazy', 'swarms', 'lavalamp', 'winter', 'war', 'osaka', 'jungle', 'island', 'hacker', 'horror'];
const GLASS_NAV_THEMES = [...SCENE_THEMES, 'system', 'immersive'];
// The feed stops below the pill's rounded top corners, so nothing peeks past
// them. Falls back to this when the pill reports no radius.
const PILL_CUT_INSET = 4;
// How many frames ahead the per-frame cut makes room on the way back up.
const RISE_FRAMES = 2;
type TimelineConstructor = new (options: { source: Element; axis: 'block' }) => AnimationTimeline;

function scrollSource(el: HTMLElement): HTMLElement {
  for (let node: HTMLElement | null = el; node && node !== document.documentElement; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return (document.scrollingElement || document.documentElement) as HTMLElement;
}

function navTranslation(value: string, nav: HTMLElement): number {
  // Resolve translateY before DOMMatrix: WebKit can accept calc() while
  // silently dropping its percentage term. Use the NAV's measured height,
  // never the much taller feed layer receiving the copied transition.
  const match = value.match(/^translateY\((.*)\)$/);
  if (match) {
    const terms = Array.from(match[1].matchAll(/([+-]?\s*(?:\d*\.)?\d+)\s*(px|%|rem)/g));
    if (!terms.length) throw new Error('Unresolved nav transform');
    const height = nav.getBoundingClientRect().height;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return terms.reduce((sum, term) => sum + parseFloat(term[1].replace(/\s/g, '')) * (term[2] === '%' ? height / 100 : term[2] === 'rem' ? rem : 1), 0);
  }
  return new DOMMatrixReadOnly(value).m42;
}

/** Scroll-driven cut: JS refreshes geometry and nav transitions, not each scroll frame. */
export function useFeedSwallowClip(
  containerRef: RefObject<HTMLElement | null>,
  cutSelector: string,
  deps: unknown[] = [],
  opts: { allThemes?: boolean; off?: boolean; edge?: 'top' | 'bottom'; frameOnly?: boolean; measureAfterLayout?: boolean } = {},
) {
  const isActivePage = useContext(CachedPageActiveContext);
  useLayoutEffect(() => {
    if (!isActivePage || opts.off) return;
    const el = containerRef.current;
    if (!el) return;
    const pageScope = el.closest<HTMLElement>('[data-cached-page]');
    const Timeline = opts.frameOnly ? undefined : (window as unknown as { ScrollTimeline?: TimelineConstructor }).ScrollTimeline;
    let frame: number | null = null;
    let cut: HTMLElement | null = null;
    let source: HTMLElement | null = null;
    let animation: Animation | null = null;
    let contentAnimation: Animation | null = null;
    let navAnimation: Animation | null = null;
    let inverseNavAnimation: Animation | null = null;
    let sourceNavAnimation: Animation | null = null;
    let animationSource: HTMLElement | null = null;
    let lastFrames = '';
    let lastClip = '';
    let lastShift = '';
    let shiftPx = 0;
    let clipTarget: HTMLElement = el;
    let findCut = true;
    let cutInset = PILL_CUT_INSET;
    let motionUntil = 0;
    let lastTop: number | null = null;
    const cutLayer = el.querySelector<HTMLElement>(':scope > [data-feed-swallow-cut]');
    const motion = cutLayer?.querySelector<HTMLElement>(':scope > [data-feed-swallow-motion]');
    const inverseNavLayer = motion?.querySelector<HTMLElement>(':scope > [data-feed-swallow-content]');
    const bounds = el.parentElement?.matches('[data-feed-swallow-bounds]') ? el.parentElement : null;
    const originalOverflow = bounds?.style.overflow || '';
    const visibleCut = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>(cutSelector)).find(candidate =>
      candidate.offsetParent !== null && getComputedStyle(candidate).visibility !== 'hidden',
    ) || null;
    const clearAnimation = () => {
      animation?.cancel();
      contentAnimation?.cancel();
      navAnimation?.cancel(); inverseNavAnimation?.cancel();
      animation = null;
      contentAnimation = null;
      navAnimation = null; inverseNavAnimation = null; sourceNavAnimation = null;
      animationSource = null;
      lastFrames = '';
      if (bounds) bounds.style.overflow = originalOverflow;
    };
    // The scroll-driven cut layer is NOT clipped with clip-path. clip-path
    // makes an element a backdrop root, so every frosted post card inside it
    // blurred an empty backdrop and the theme canvas showed through sharp.
    // Instead the layer is shifted down to the cut line and clips its own
    // overflow, and its content is shifted back up by the same distance.
    // `translate` composes with the animated `transform`s on both layers, and
    // neither overflow nor translate starts a backdrop root.
    //
    // A negative shift (the cut line sits ABOVE the content, as on a profile,
    // whose tab bar pins near the top while its grid starts far below) lifts
    // the layer, so its own bottom edge rose by the same distance and clipped
    // the grid away on phones. The layer grows downward by that distance with
    // a matching negative margin, and the driver becomes a flow root so the
    // margin cannot collapse through it: layout height is unchanged.
    const originalDisplay = el.style.display;
    const originalOverflowY = el.style.overflowY;
    const writeShift = (y: number | null) => {
      if (!cutLayer || !motion) return;
      // Keep inverse translations on physical pixels so text is not
      // resampled between pixels as the sticky edge moves.
      const dpr = window.devicePixelRatio || 1;
      if (y !== null) y = Math.round(y * dpr) / dpr;
      const value = y === null ? '' : `0 ${y.toFixed(2)}px`;
      if (value === lastShift) return;
      lastShift = value;
      shiftPx = y === null ? 0 : Number(y.toFixed(2));
      cutLayer.style.translate = value;
      cutLayer.style.overflow = y === null ? '' : 'clip';
      // Shifted down, the layer's own bottom edge sinks below the page, and the
      // document counts that as room to scroll: without this the page grew as
      // fast as it scrolled and led on into an empty screen under the last post.
      el.style.overflowY = y !== null && y > 0 ? 'clip' : originalOverflowY;
      motion.style.translate = y === null ? '' : `0 ${(-y).toFixed(2)}px`;
      const lift = y !== null && y < 0 ? -y : 0;
      if (lift) {
        cutLayer.style.paddingBottom = `${lift.toFixed(2)}px`;
        cutLayer.style.marginBottom = `${(-lift).toFixed(2)}px`;
      } else {
        cutLayer.style.removeProperty('padding-bottom');
        cutLayer.style.removeProperty('margin-bottom');
      }
      el.style.display = lift ? 'flow-root' : originalDisplay;
    };
    const writeClip = (clip: string, target = el, shiftY: number | null = null) => {
      if (shiftY === null) writeShift(null);
      if (clipTarget !== target) { clipTarget.style.clipPath = ''; lastClip = ''; clipTarget = target; }
      if (shiftY !== null) { if (lastClip) { target.style.clipPath = ''; lastClip = ''; } writeShift(shiftY); return; }
      if (clip !== lastClip) { target.style.clipPath = clip; lastClip = clip; }
    };
    // The per-frame cut (no scroll timeline: Safari/Firefox, frameOnly, the
    // post page). With the cut/motion layers present it shifts them like the
    // scroll-driven path instead of clip-path, so the frosted cards inside
    // still blur the canvas behind them. Without the layers it keeps clip-path.
    // Only for a feed scrolled by an ancestor with the pill outside it: a
    // scrollport or a pill inside the layer would move with the shift.
    //
    // The page scrolls on without waiting for this, so the cut is always a frame
    // or two behind. On the way down a post shows a little under the pill; on
    // the way back up it left a gap where the next post should be, as high as
    // the page is fast. `rise` opens the cut by as much as the page is about to
    // move, and it closes again as soon as the page slows down.
    const writeFrameCut = (cutY: number, y: number, shiftable: boolean, rise: number) => {
      if (shiftable && cutLayer && motion) {
        // Measured from the cut layer itself (it may sit below other children
        // of the driver), minus the shift it already carries.
        const layerY = cutY - (cutLayer.getBoundingClientRect().top - shiftPx);
        writeClip('', cutLayer, layerY > 0.5 ? Math.max(1, layerY - rise) : null);
      } else {
        const rail = railCut();
        writeClip(rail && rail.y > 0.5 ? railShape(y, rail) : y > 0.5 ? shape(y) : '');
      }
    };
    // The overhang passes the search box, which has no nav strip behind it to
    // hide the card. Stop that part under the box, level with the nav strip
    // where the strip is solid.
    const railCut = () => {
      if (!(parseFloat(el.style.getPropertyValue('--watch-extension')) > 0)) return null;
      const search = document.querySelector<HTMLElement>('[data-desktop-right-rail] [data-search-bento]');
      const column = search?.closest<HTMLElement>('[data-desktop-right-rail]');
      if (!search || !column) return null;
      const box = search.getBoundingClientRect();
      const page = el.getBoundingClientRect();
      const x = column.getBoundingClientRect().left - page.left;
      if (!box.height || x <= 0) return null;
      const strip = cut?.closest<HTMLElement>('[data-feed-nav-outer]');
      const solid = !!strip && /^rgb\(/.test(getComputedStyle(strip).backgroundColor);
      const bottom = solid ? Math.max(box.bottom, strip.getBoundingClientRect().bottom) : box.bottom;
      return { x, y: bottom - page.top };
    };
    const railShape = (y: number, rail: { x: number; y: number }) => {
      const reach = parseFloat(el.style.getPropertyValue('--watch-extension')) || 0;
      const top = `${y.toFixed(2)}px`, side = `${rail.x.toFixed(2)}px`, low = `${rail.y.toFixed(2)}px`, end = `calc(100% + ${reach}px)`;
      return `polygon(0 ${top}, ${side} ${top}, ${side} ${low}, ${end} ${low}, ${end} 100%, 0 100%)`;
    };
    // A desktop video post whose comments open beside it reaches past the
    // middle column into the right rail (--watch-extension, set by
    // WatchDiscussion). The cut only trims the top: let that overhang show.
    const shape = (y: number) => {
      const reach = parseFloat(el.style.getPropertyValue('--watch-extension')) || 0;
      return `inset(${y.toFixed(2)}px ${reach > 0 ? `${-reach}px` : '0'} 0 0)`;
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
    // A window resize can move a fixed-width pill without resizing it.
    // Request a single post-layout observation instead of forcing layout
    // from the animation frame that also swaps the responsive navigation.
    let viewportPending = false;
    const onResize = () => {
      if (viewportPending) return;
      viewportPending = true;
      findCut = true;
      resizeObserver.observe(document.documentElement);
    };
    const invalidate = () => {
      // The Home shell changes several attributes while mounting. As with
      // resizing, measure after the browser resolves their styles. A frame
      // callback here would force layout before the first observer delivery.
      if (opts.measureAfterLayout) {
        onResize();
        return;
      }
      findCut = true;
      schedule();
    };
    const resizeObserver = new ResizeObserver(() => {
      if (viewportPending) {
        viewportPending = false;
        resizeObserver.unobserve(document.documentElement);
      }
      // A new scroll range changes timeline progress immediately. Refresh
      // endpoints in this pre-paint callback, avoiding one stale range frame.
      findCut = true;
      if (frame !== null) cancelAnimationFrame(frame);
      update();
    });
    const update = () => {
      frame = null;
      // Running transform animations create a stacking context even when CSS
      // overrides their transform to none. Cancel them while the welcome card
      // needs to paint above the root frost, including its fade-out interval.
      if (document.documentElement.hasAttribute('data-feed-loading') && el.querySelector('.dehub-intro')) {
        clearAnimation(); writeClip(''); delete el.dataset.feedSwallowDriver; return;
      }
      const theme = document.documentElement.dataset.theme || '';
      if (!opts.allThemes && !GLASS_NAV_THEMES.includes(theme)) {
        clearAnimation(); writeClip(''); delete el.dataset.feedSwallowDriver; return;
      }
      if (findCut || !cut?.isConnected) {
        const next = (pageScope && visibleCut(pageScope)) || visibleCut(document);
        if (cut !== next) {
          if (cut) resizeObserver.unobserve(cut);
          cut = next;
          if (cut) resizeObserver.observe(cut);
        }
        // Themes change the pill's radius, so re-read it with the cut.
        cutInset = (cut && parseFloat(getComputedStyle(cut).borderTopLeftRadius)) || PILL_CUT_INSET;
        source = scrollSource(el);
        findCut = false;
      }
      if (!cut || !source) { clearAnimation(); writeClip(''); delete el.dataset.feedSwallowDriver; return; }

      // Read all geometry before writes. No selector traversal on ordinary scrolls.
      const pr = cut.getBoundingClientRect();
      const cr = el.getBoundingClientRect();
      const nested = el.contains(cut);
      // Profile headers explicitly request their bottom edge, and so does the
      // clear bar of a scene theme. Any other pill uses one full-width line at
      // its upper rim.
      const bottom = !nested && (opts.edge === 'bottom' || SCENE_THEMES.includes(theme));
      const cutY = bottom ? pr.bottom : pr.top + Math.min(cutInset, pr.height / 2);
      const currentY = cutY - cr.top;
      const outer = cut.closest<HTMLElement>('[data-feed-nav-outer], [data-kit-island-outer]');
      // The scroll timeline runs over the page's real scroll range. Once a phone
      // browser hides its toolbars the window is taller than clientHeight, so
      // that range is shorter; keyframes built from clientHeight then overshoot
      // and, on a short profile scrolled near its end, drop the cut a toolbar's
      // height below the pill.
      const viewportHeight = source === (document.scrollingElement || document.documentElement) ? Math.max(source.clientHeight, window.innerHeight) : source.clientHeight;
      const maxScroll = source.scrollHeight - viewportHeight;
      const top = source.scrollTop;
      const rise = lastTop === null ? 0 : Math.min(Math.max(lastTop - top, 0) * RISE_FRAMES, viewportHeight);
      lastTop = top;
      // The scrollport itself has a stationary clip; its descendants already
      // scroll within that cut on the compositor (including post overlays).
      if (Timeline && outer && !nested && source !== el && maxScroll > 0 && motion && bounds && cutLayer && inverseNavLayer) {
        let pinnedY = cutY;
        if (source.contains(outer)) {
          const outerRect = outer.getBoundingClientRect();
          const style = getComputedStyle(outer);
          const top = parseFloat(style.top);
          if (style.position === 'sticky' && Number.isFinite(top)) {
            const sourceTop = source === document.scrollingElement ? 0 : source.getBoundingClientRect().top + source.clientTop;
            const transformY = style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m42;
            pinnedY += sourceTop + top + transformY - outerRect.top;
          }
        }
        // Move the clipping surface against the document scroll, and move
        // its content back by the same distance. Both transforms composite;
        // the full-width cut stays stationary even while JS cannot run. Bounds
        // retain the original layout height, preventing transformed overflow
        // from enlarging the document's scroll range as the page scrolls.
        const currentTransform = animation ? getComputedStyle(el).transform : '';
        const counterOffset = currentTransform && currentTransform !== 'none' ? new DOMMatrixReadOnly(currentTransform).m42 : 0;
        // A resized document changes timeline progress before endpoints are
        // refreshed. Recover the layout origin from the actual transform,
        // rather than assuming the old animation still exactly cancels scroll.
        const cutRect = cutLayer.getBoundingClientRect();
        const cutTransform = getComputedStyle(cutLayer).transform;
        const cutOffset = cutTransform && cutTransform !== 'none' ? new DOMMatrixReadOnly(cutTransform).m42 : 0;
        // The cut's own shift (writeShift) is a `translate`, not part of `transform`.
        const layoutTop = cutRect.top + source.scrollTop - counterOffset - cutOffset - shiftPx;
        const navTransform = getComputedStyle(outer).transform;
        const navOffset = navTransform && navTransform !== 'none' ? new DOMMatrixReadOnly(navTransform).m42 : 0;
        const transition = outer.getAnimations().find(candidate =>
          'transitionProperty' in candidate && candidate.transitionProperty === 'transform' && candidate.playState === 'running',
        );
        const mirrorNav = !!transition && typeof transition.startTime === 'number';
        const y0 = pinnedY - layoutTop - (mirrorNav ? navOffset : 0);
        const frames: Keyframe[] = [{ transform: 'translateY(0px)' }, { transform: `translateY(${maxScroll}px)` }];
        const contentFrames: Keyframe[] = [{ transform: 'translateY(0px)' }, { transform: `translateY(${-maxScroll}px)` }];
        const key = String(maxScroll);
        if (source !== animationSource || !animation) {
          clearAnimation();
          try {
            const timing = { timeline: new Timeline({ source, axis: 'block' }), fill: 'both' as const, easing: 'linear' };
            animation = el.animate(frames, timing);
            contentAnimation = motion.animate(contentFrames, timing);
            bounds.style.overflow = 'clip';
            animationSource = source;
          } catch { clearAnimation(); /* Partial implementations keep the frame fallback. */ }
        } else if (key !== lastFrames) {
          (animation.effect as KeyframeEffect).setKeyframes(frames);
          (contentAnimation!.effect as KeyframeEffect).setKeyframes(contentFrames);
        }
        if (animation) {
          // Copy the nav's own transform transition onto the clipping layer,
          // with the inverse on its content. Shared start times keep the cut
          // attached to a returning pill even if JS stalls mid-transition.
          if (mirrorNav && transition !== sourceNavAnimation) {
            navAnimation?.cancel(); inverseNavAnimation?.cancel();
            const effect = transition.effect as KeyframeEffect;
            const navFrames = effect.getKeyframes().map(keyframe => ({ offset: keyframe.offset, easing: keyframe.easing, transform: `translateY(${navTranslation(String(keyframe.transform), outer)}px)` }));
            const inverseFrames = navFrames.map(keyframe => ({ ...keyframe, transform: `translateY(${-new DOMMatrixReadOnly(String(keyframe.transform)).m42}px)` }));
            const timing = { ...effect.getTiming(), fill: 'both' as const };
            navAnimation = cutLayer.animate(navFrames, timing);
            inverseNavAnimation = inverseNavLayer.animate(inverseFrames, timing);
            navAnimation.startTime = transition.startTime;
            inverseNavAnimation.startTime = transition.startTime;
            sourceNavAnimation = transition;
          } else if (!mirrorNav) {
            navAnimation?.cancel(); inverseNavAnimation?.cancel();
            navAnimation = null; inverseNavAnimation = null; sourceNavAnimation = null;
          }
          lastFrames = key; writeClip('', cutLayer, y0); el.dataset.feedSwallowDriver = 'scroll-transform';
        } else { writeFrameCut(cutY, currentY, source !== el && !nested, rise); el.dataset.feedSwallowDriver = 'frame'; }
      } else {
        clearAnimation(); writeFrameCut(cutY, currentY, source !== el && !nested, rise);
        el.dataset.feedSwallowDriver = source === el && !nested ? 'scrollport' : 'frame';
      }
      if (performance.now() < motionUntil || (rise && !animation)) schedule();
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      // Ignore chat, carousels and dialogs; only an ancestor moves this feed.
      if (target !== document && target !== event.currentTarget && !(target instanceof HTMLElement && target.contains(el))) return;
      if (!animation && !(source === el && !el.contains(cut))) schedule();
    };
    const onMotion = (event: TransitionEvent) => {
      if (event.propertyName !== 'transform' || !(event.target instanceof HTMLElement)) return;
      if (!event.target.contains(cut) && !event.target.contains(el)) return;
      motionUntil = event.type === 'transitionrun' ? performance.now() + 500 : 0;
      schedule();
    };
    resizeObserver.observe(el);
    if (el.parentElement) resizeObserver.observe(el.parentElement);
    const themeObserver = new MutationObserver(invalidate);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-feed-loading', 'data-theme', 'data-nav-hidden', 'data-sticky-nav-hidden', 'data-scroll-hidden', 'data-sticky-scroll-hidden', 'data-no-top-bar', 'data-overlay-open'] });
    const pageObserver = pageScope ? new MutationObserver(invalidate) : null;
    pageObserver?.observe(pageScope, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('transitionrun', onMotion, true);
    document.addEventListener('transitionend', onMotion, true);
    document.addEventListener('transitioncancel', onMotion, true);
    // Home observes its nonempty content and bounds. The first observer
    // delivery already runs after layout and before paint, so avoid forcing
    // a second layout synchronously in the React commit.
    if (!opts.measureAfterLayout) update();
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
      document.removeEventListener('transitionrun', onMotion, true);
      document.removeEventListener('transitionend', onMotion, true);
      document.removeEventListener('transitioncancel', onMotion, true);
      themeObserver.disconnect(); pageObserver?.disconnect(); resizeObserver.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      clearAnimation(); writeShift(null); clipTarget.style.clipPath = ''; el.style.clipPath = ''; delete el.dataset.feedSwallowDriver;
      cutLayer?.style.removeProperty('padding-bottom'); cutLayer?.style.removeProperty('margin-bottom');
      el.style.display = originalDisplay;
      el.style.overflowY = originalOverflowY;
      if (bounds) bounds.style.overflow = originalOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, cutSelector, opts.allThemes, opts.off, opts.edge, opts.frameOnly, opts.measureAfterLayout, isActivePage, ...deps]);
}
