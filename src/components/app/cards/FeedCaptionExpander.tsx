/**
 * Feed caption "Show more".
 *
 * Long captions show three lines and a "Show more" button. Opening it does not
 * pour the whole text into the feed: the caption opens inside a box with a
 * height cap (about 40% of the screen on desktop, 36% on phones) and the rest
 * scrolls inside that box. When the box reaches its end the scroll carries on
 * into the feed, so nobody gets stuck. "Show less" closes it and keeps the post
 * where it was on screen, so the feed never jumps.
 *
 * Both ways the box glides to its new height and the feed below moves with it.
 * There is no scroll bar: a deep fade at the bottom says there is more to read.
 *
 * Used for photo, text and video posts in the feed. Post pages (`stage`) keep
 * their own inline "more".
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation as _useCopy } from 'react-i18next';
import { flushSync } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { glideHeight, heightOf } from '@/lib/glide-height';
import { squeezeBlankLines } from '@/lib/post-caption';

const CLAMP_LINES = 3;
const BOX_MAX_DESKTOP = 'min(40vh, 300px)';
const BOX_MAX_PHONE = 'min(36dvh, 260px)';

export { squeezeBlankLines };

// Measured "Show more" verdicts, by caption text. Feed cards unmount far off
// screen and mount again on the way back; without this each remount drew the
// caption without its button, then added it a frame later, nudging every post
// below by a line. Same idea as the app's FeedCaption cache.
const overflowVerdicts = new Map<string, boolean>();
const VERDICT_CACHE_MAX = 500;

/**
 * Whether a line-clamped box is hiding text. Only a hidden part of at least
 * half a line counts: emoji and mixed fonts make line boxes a pixel or two
 * taller than the clamp, which used to put "Show more" under text that fits.
 */
export function isClamped(el: HTMLElement): boolean {
  const hidden = el.scrollHeight - el.clientHeight;
  if (hidden <= 2) return false;
  // The text's own line height; the clamp box usually inherits "normal".
  const text = el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el;
  const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
  return hidden >= (Number.isFinite(lineHeight) ? lineHeight / 2 : 8);
}

// Asking for `fonts.ready` makes the browser finish all pending layout first, and
// every card asked as it was drawn. Once the first set is in, later ones only
// ever arrive through `loadingdone`.
let firstFonts: Promise<unknown> | undefined;
let firstFontsIn = false;

/** Runs `measure` once web fonts have loaded, and again whenever more load. */
export function onFontsSettled(measure: () => void): () => void {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts) return () => {};
  let live = true;
  if (!firstFontsIn) {
    firstFonts ??= fonts.ready.then(() => { firstFontsIn = true; });
    void firstFonts.then(() => { if (live) measure(); });
  }
  const onDone = () => { if (live) measure(); };
  fonts.addEventListener?.('loadingdone', onDone);
  return () => {
    live = false;
    fonts.removeEventListener?.('loadingdone', onDone);
  };
}

interface FeedCaptionExpanderProps {
  /** The full caption. */
  children: ReactNode;
  /** What the closed three lines show (defaults to children). */
  preview?: ReactNode;
  /** Changes when the text changes (translation, edit), to re-measure. */
  textKey?: string;
  className?: string;
  /** Lines shown before "Show more" (3 for captions, more for text posts). */
  lines?: number;
}

export function FeedCaptionExpander({ children, preview, textKey, className, lines = CLAMP_LINES }: FeedCaptionExpanderProps) {
  const { t: _copy } = _useCopy();
  const isPhone = useIsMobile();
  // Both texts are drawn while the box moves: the short one over the long one.
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const open = phase !== 'closed';
  const verdictKey = textKey ? `${lines}|${isPhone ? 'p' : 'd'}|${textKey}` : null;
  // null until measured, so an unmeasured caption is not mistaken for one that fits.
  const [overflows, setOverflows] = useState<boolean | null>(() => (verdictKey ? overflowVerdicts.get(verdictKey) ?? null : null));
  // The squeezed preview fits without "Show more", so squeezing saves nothing
  // and there is no button to get the blank lines back: show it as written.
  const squeezed = preview != null;
  const showFull = !open && overflows === false && squeezed;
  const [fadeTop, setFadeTop] = useState(false);
  const [fadeBottom, setFadeBottom] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const clampRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Does the closed caption run past three lines? ResizeObserver rather than
  // reading scrollHeight on every render keeps the feed free of forced layout.
  // A layout effect, so the first report comes in the frame that draws the post.
  const remeasure = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (open || showFull) return;
    const el = clampRef.current;
    if (!el) return;
    const measure = () => {
      const next = isClamped(el);
      if (verdictKey) {
        if (overflowVerdicts.size >= VERDICT_CACHE_MAX) overflowVerdicts.clear();
        overflowVerdicts.set(verdictKey, next);
      }
      return next;
    };
    if (typeof ResizeObserver === 'undefined') { setOverflows(measure()); return; }
    // No first read here: an observer reports every element once right after
    // layout, where reading sizes is free. Reading in the effect forced an
    // extra layout of the whole feed for every caption as cards mounted.
    const ro = new ResizeObserver(() => {
      // Drawn in this same frame: a moment later the button pushed the rest of
      // the feed down by a line, under a finger that was already reading it.
      const next = measure();
      // A caption that fits looks the same measured or not, unless it was squeezed.
      flushSync(() => setOverflows(before => (next || before || squeezed ? next : before)));
    });
    ro.observe(el);
    remeasure.current = () => {
      ro.unobserve(el);
      ro.observe(el);
    };
    return () => { ro.disconnect(); remeasure.current = null; };
  }, [open, showFull, squeezed, textKey, verdictKey]);

  // A web font landing can rewrap the text without changing the clamped
  // box's size, so the observer never hears of it: the caption then fits
  // but kept the "Show more" it was given in the fallback font.
  // A font promise can resolve in the middle of a React commit. Re-arm
  // the observer so even an unchanged clamp is checked after layout.
  useEffect(() => onFontsSettled(() => remeasure.current?.()), []);

  // A new text (translation) closes the box again and is measured afresh.
  useEffect(() => {
    used.current = false;
    setPhase('closed');
    // A translation is about as long as the words it replaces. Keep the button
    // until the new text is measured, or the feed hops up a line and back.
    setOverflows(before => (verdictKey ? overflowVerdicts.get(verdictKey) : undefined) ?? (before || null));
  }, [textKey, verdictKey]);

  const updateFades = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    setFadeTop(el.scrollTop > 4);
    setFadeBottom(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  // Where the box starts from when it is asked to open or close.
  const startHeight = useRef(0);
  const used = useRef(false);
  const move = (next: 'opening' | 'closing') => {
    startHeight.current = heightOf(open ? boxRef.current : clampRef.current);
    used.current = true;
    setPhase(next);
  };
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    if (phase === 'opening') {
      updateFades();
      return glideHeight(box, startHeight.current, heightOf(box), { done: () => { updateFades(); setPhase('open'); } }).stop;
    }
    if (phase !== 'closing') return;
    setFadeTop(false);
    setFadeBottom(false);
    const scrolled = box.scrollTop;
    const top = rootRef.current?.getBoundingClientRect().top ?? 0;
    let gliding = false;
    const glide = glideHeight(box, startHeight.current, heightOf(clampRef.current), {
      closing: true,
      onStep: (progress) => {
        box.scrollTop = scrolled * (1 - progress);
        // The post's top scrolled above the screen: keep it in the same place, so
        // closing never throws the reader further down the feed.
        const now = rootRef.current?.getBoundingClientRect().top ?? 0;
        if (top < 0 && Math.abs(now - top) >= 1) window.scrollBy(0, now - top);
      },
      // Drawn at once, before the box lets go of its last height.
      done: () => { if (gliding) flushSync(() => setPhase('closed')); else setPhase('closed'); },
    });
    gliding = true;
    return glide.stop;
  }, [phase, updateFades]);

  const showMoreLabel = _copy('copy.d7cb0dc5c172', { defaultValue: 'Show more ' }).trim();
  const showLessLabel = _copy('copy.c0aab98fd372', { defaultValue: 'Show less ' }).trim();

  const moving = phase === 'opening' || phase === 'closing';
  const headingOpen = phase === 'opening' || phase === 'open';

  return (
    <div ref={rootRef} className={cn(className, 'relative')} data-caption-open={open || undefined} data-caption-used={used.current || undefined}>
      {open && (
        <div
          key="box"
          ref={boxRef}
          onScroll={phase === 'closing' ? undefined : updateFades}
          data-caption-scroll
          data-fade-top={fadeTop || undefined}
          data-fade-bottom={fadeBottom || undefined}
          // The short text has its blank lines squeezed, so its lines sit elsewhere: blend the two.
          data-caption-blend={preview != null && moving ? phase : undefined}
          className="overflow-y-auto"
          style={{ maxHeight: isPhone ? BOX_MAX_PHONE : BOX_MAX_DESKTOP }}
        >
          {children}
        </div>
      )}
      {phase !== 'open' && (
        <div
          key="clamp"
          ref={clampRef}
          aria-hidden={moving || undefined}
          data-caption-short={moving ? (preview != null ? phase : 'same') : undefined}
          className={cn('overflow-hidden', moving && 'pointer-events-none absolute inset-x-0 top-0')}
          style={showFull ? undefined : { display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical' }}
        >
          {showFull ? children : preview ?? children}
        </div>
      )}
      {(open || overflows) && (
        <button
          type="button"
          data-caption-more={headingOpen ? undefined : ''}
          aria-expanded={headingOpen}
          onClick={(event) => { event.stopPropagation(); move(headingOpen ? 'closing' : 'opening'); }}
          className="mt-1 inline-flex items-center gap-0.5 text-[13px] font-semibold text-zinc-300 hover:text-white transition-colors"
        >
          {headingOpen ? showLessLabel : showMoreLabel}{' '}
          <ChevronDown className={cn('w-3.5 h-3.5 transition-transform duration-300 motion-reduce:transition-none', headingOpen && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
