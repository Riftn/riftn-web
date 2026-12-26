import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { isDesktopPointer } from '@/lib/desktop-pointer';
import { glideStops } from './use-hold-feed-place';
import { PHONE_PAGE_LEAD } from './use-next-page-ahead';

/** The same on a computer: a wheel or a trackpad covers less in one go. */
const COMPUTER_LEAD = 1600;
/** Pages read in a row while the reader stands still: lines that draw nothing must not read the whole chat. */
const MAX_WITHOUT_SCROLL = 3;
/** After a page that brought nothing (it failed), the next one waits this long. */
const AFTER_NOTHING_MS = 2000;
/** This long without a scroll, and the list is at rest. */
const STILL_MS = 150;
/** How long lines may take to be drawn once their page is in. */
const DRAWN_WITHIN_MS = 500;
/** The place is held this long after lines landed. */
const HOLD_AFTER_MS = 1000;
/** A line whose last bit is still under the top edge counts as above it. */
const NEARLY_ABOVE = 16;
/** Close enough to the top to be told that more is on its way. */
const AT_TOP = 120;

const holds = new WeakMap<HTMLElement, () => void>();
/** Keeps a list that was just opened on one of its lines where it is, until it is scrolled. */
export const holdUntilRead = (box: HTMLElement): void => holds.get(box)?.();

interface OlderLines {
  /** Another chat starts over: nothing is held, and nothing is read ahead until the reader scrolls. */
  chat: string | null | undefined;
  /** Finds the drawn lines, the oldest one first. */
  line: string;
  /** Id of the oldest line drawn, or null while the lines are not the whole chat (a search). */
  oldest: string | null | undefined;
  hasOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => unknown;
  /** How far from the top older lines are asked for until the reader scrolls by hand. */
  near: number;
  /** The space the box puts between its children (`space-y-2` is 8), so that `shift` takes none. */
  gap?: number;
}

/**
 * Scrolling back through a chat: asks for older lines well before the reader
 * gets to the top, and keeps the line being read where it is when they land.
 *
 * A list that waits for its top stops dead under every flick. Worse, the
 * browser holds no place in a list that stands at its very top: the older lines
 * pushed the reader past a whole page, and as nothing scrolled after that,
 * no more were asked for.
 *
 * Call `onScroll` and `onReader` (a touch or a wheel) from the scrolling box
 * and draw `shift` as its first child.
 */
export function useOlderLines(boxRef: RefObject<HTMLElement>, options: OlderLines) {
  const { chat, line, oldest, hasOlder, gap = 0 } = options;
  const latest = useRef(options);
  latest.current = options;

  const shift = useRef<HTMLDivElement>(null);
  /** The oldest line and how far down the list it was, shifted or not. */
  const mark = useRef<{ row: Element; at: number } | null>(null);
  /** Older lines are on their way. */
  const asked = useRef(false);
  /** Which ask this is: an earlier one that ends late must not end the next. */
  const turn = useRef(0);
  /** The browser keeps its hands off from the moment they are asked for until they are on screen. */
  const holding = useRef(false);
  /** How far down the list was opened on a line, until it is scrolled away from there. */
  const landed = useRef<number | null>(null);
  /** The height of every line, to notice one that changes above the reader. */
  const heights = useRef(new WeakMap<Element, number>());
  const sizes = useRef<ResizeObserver>();
  const inARow = useRef(0);
  const byHand = useRef(false);
  const readerAt = useRef(-Infinity);
  const quietUntil = useRef(0);
  const touched = useRef(false);
  const movedAt = useRef(-Infinity);
  /** How far the lines are shifted, for the box to take over at rest. */
  const owed = useRef(0);
  const timer = useRef(0);
  const release = useRef(0);
  const [atTop, setAtTop] = useState(false);

  const depth = useCallback((row: Element) => {
    const box = boxRef.current!;
    return row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop + owed.current;
  }, [boxRef]);
  const remember = useCallback(() => {
    const row = boxRef.current?.querySelector(line);
    mark.current = row ? { row, at: depth(row) } : null;
  }, [boxRef, line, depth]);

  const letGo = useCallback(() => {
    if (asked.current || landed.current !== null) return;
    holding.current = false;
    if (boxRef.current) boxRef.current.style.overflowAnchor = '';
  }, [boxRef]);

  const settle = useCallback(() => {
    window.clearTimeout(timer.current);
    const box = boxRef.current;
    if (!owed.current || !box || !shift.current) return;
    const moving = touched.current || performance.now() - movedAt.current < STILL_MS;
    if (moving && box.scrollTop > 0) {
      timer.current = window.setTimeout(settle, STILL_MS);
      return;
    }
    const by = owed.current;
    owed.current = 0;
    shift.current.style.removeProperty('margin-bottom');
    box.scrollTop += by;
  }, [boxRef]);
  /** Moves what is on screen down by `by`, to undo what grew above it. */
  const follow = useCallback((by: number) => {
    const box = boxRef.current!;
    if (landed.current !== null) landed.current += by;
    const moving = touched.current || performance.now() - movedAt.current < STILL_MS;
    if (!shift.current || !moving || box.scrollTop <= 0 || !glideStops()) {
      box.scrollTop += by;
      return;
    }
    // On iPhones moving the list ends the glide: the lines are shifted now and the list is moved at rest.
    owed.current += by;
    shift.current.style.marginBottom = `${-owed.current - gap}px`;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(settle, STILL_MS);
  }, [boxRef, gap, settle]);

  /** Whether older lines are on their way now because of this. */
  const ask = useCallback((): boolean => {
    const { hasOlder, loadingOlder, loadOlder } = latest.current;
    const box = boxRef.current;
    if (!box || !hasOlder || loadingOlder || asked.current) return false;
    remember();
    asked.current = true;
    inARow.current += 1;
    window.clearTimeout(release.current);
    holding.current = true;
    box.style.overflowAnchor = 'none';
    const was = latest.current.oldest;
    const mine = ++turn.current;
    const over = () => mine !== turn.current || !asked.current;
    void Promise.resolve(loadOlder()).catch(() => {}).finally(() => {
      if (over()) return;
      release.current = window.setTimeout(() => {
        if (over()) return;
        asked.current = false;
        letGo();
        if (latest.current.oldest === was) quietUntil.current = performance.now() + AFTER_NOTHING_MS;
      }, DRAWN_WITHIN_MS);
    });
    return true;
  }, [boxRef, remember, letGo]);

  const look = useCallback(() => {
    const box = boxRef.current;
    if (!box?.clientHeight) return;
    const { near, oldest: whole } = latest.current;
    // Part of a chat is a search: it reads on when its end is reached, not ahead.
    if (whole == null && box.scrollHeight <= box.clientHeight) return;
    const far = isDesktopPointer() ? COMPUTER_LEAD : PHONE_PAGE_LEAD;
    const lead = byHand.current && whole != null ? Math.max(near, far) : near;
    if (box.scrollTop + owed.current > lead || inARow.current >= MAX_WITHOUT_SCROLL || performance.now() < quietUntil.current) return;
    ask();
  }, [boxRef, ask]);

  const onScroll = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    movedAt.current = performance.now();
    if (landed.current !== null && Math.abs(box.scrollTop + owed.current - landed.current) > 2) {
      landed.current = null;
      letGo();
    }
    if (byHand.current) inARow.current = 0;
    if (owed.current && box.scrollTop <= 0) settle();
    setAtTop(box.scrollTop + owed.current < AT_TOP);
    look();
  }, [boxRef, letGo, settle, look]);
  /** A finger or a wheel, also when the list has no room to move: it stands at the top. */
  const onReader = useCallback(() => {
    const now = performance.now();
    if (now - readerAt.current > STILL_MS) inARow.current = 0;
    readerAt.current = now;
    byHand.current = true;
    look();
  }, [look]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    holds.set(box, () => {
      landed.current = box.scrollTop;
      holding.current = true;
      box.style.overflowAnchor = 'none';
    });
    return () => { holds.delete(box); };
  }, [boxRef]);

  useLayoutEffect(() => {
    mark.current = null;
    byHand.current = false;
    inARow.current = 0;
    quietUntil.current = 0;
    owed.current = 0;
    if (shift.current) shift.current.style.removeProperty('margin-bottom');
    window.clearTimeout(release.current);
    asked.current = false;
    landed.current = null;
    letGo();
    setAtTop(false);
  }, [chat, letGo]);

  // Before the older lines are painted.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const was = mark.current;
    // Also right after a page: the browser's hands are still off, and a list may take two goes to draw it.
    if (box && was && (asked.current || holding.current) && oldest != null && was.row.isConnected) {
      const grew = depth(was.row) - was.at;
      if (grew > 0.5) {
        window.clearTimeout(release.current);
        asked.current = false;
        follow(grew);
        // Link cards in the new lines still open or fold up for a moment. A browser
        // handed the place back in that very frame lets the lines jump.
        release.current = window.setTimeout(letGo, HOLD_AFTER_MS);
        requestAnimationFrame(() => requestAnimationFrame(look));
      }
    }
    if (oldest != null) remember();
    else mark.current = null;
  }, [boxRef, oldest, hasOlder, depth, remember, follow, letGo, look]);

  // Lines that came in out of sight end a wait without the oldest one changing.
  const { loadingOlder } = options;
  useEffect(() => {
    if (!loadingOlder && byHand.current && !asked.current) look();
  }, [loadingOlder, look]);

  // A link card or a picture that comes in above the reader changes its line's
  // height. Browsers hold the place through that, but not iPhones, and not
  // while the older lines are being put in.
  useLayoutEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const measure = (rows: Iterable<Element>) => {
      const box = boxRef.current;
      if (!box?.clientHeight) return;
      const edge = box.getBoundingClientRect().top + NEARLY_ABOVE;
      const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight <= 4;
      let grew = 0;
      const changed = Array.from(rows, (row) => ({ row, now: row.getBoundingClientRect() })).sort((a, b) => a.now.top - b.now.top);
      for (const { row, now: { height, bottom } } of changed) {
        const was = heights.current.get(row);
        heights.current.set(row, height);
        // Where it ended before it and the ones above it changed.
        if (was && height && bottom - grew - (height - was) <= edge) grew += height - was;
      }
      if (Math.abs(grew) > 0.5 && !atEnd && (holding.current || glideStops())) follow(grew);
    };
    const observer = new ResizeObserver((entries) => measure(entries.map(({ target }) => target)));
    sizes.current = observer;
    // By the time sizes are reported the browser has counted a jump, also one
    // that is undone before it is painted. What React puts in is seen before that.
    const drawn = new MutationObserver((records) => {
      if (!holding.current && !glideStops()) return;
      const rows = new Set<Element>();
      for (const { target } of records) {
        const row = (target instanceof Element ? target : target.parentElement)?.closest(line);
        if (row && heights.current.has(row)) rows.add(row);
      }
      if (rows.size) measure(rows);
    });
    if (boxRef.current) drawn.observe(boxRef.current, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      drawn.disconnect();
    };
  }, [boxRef, line, follow]);
  useLayoutEffect(() => {
    boxRef.current?.querySelectorAll(line).forEach((row) => {
      if (heights.current.has(row)) return;
      heights.current.set(row, row.getBoundingClientRect().height);
      sizes.current?.observe(row);
    });
  }, [boxRef, line, oldest]);

  useEffect(() => {
    const onTouch = (event: TouchEvent) => { touched.current = event.touches.length > 0; };
    const types = ['touchstart', 'touchend', 'touchcancel'] as const;
    for (const type of types) window.addEventListener(type, onTouch, { passive: true, capture: true });
    return () => {
      for (const type of types) window.removeEventListener(type, onTouch, { capture: true });
      window.clearTimeout(timer.current);
      window.clearTimeout(release.current);
    };
  }, []);

  return {
    onScroll,
    onReader,
    ask,
    /** The reader is at the top and older lines are still on their way. */
    waiting: atTop && options.loadingOlder,
    shift: createElement('div', { ref: shift, 'aria-hidden': true, style: gap ? { marginTop: -gap } : undefined }) as ReactElement,
  };
}
