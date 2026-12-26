/**
 * The book itself: a cover that opens, and paper pages you turn.
 *
 * One page on phones, an open hardback with two on computers. Turning folds
 * the sheet over along a moving line, like a real page: what is under it
 * shows as it lifts, its other side travels with it, and it follows the
 * finger. Swipe, tap the page edge, use the arrow keys, or scroll sideways.
 *
 * Everything that moves is a transform on an already drawn box, so a turn
 * never lays text out again.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { BookCover, COVER_PALETTES, SERIF, useBooksCopy } from '@/components/app/books/BookParts';
import { cn } from '@/lib/utils';
import { PAGE_INDENT, pageOfAnchor, paginate, type PageSlice } from '@/lib/book-pages';
import type { Book, ChapterRead } from '@/lib/api/dehub/books';

export interface PaperLook { paper: string; ink: string; muted: string; dark: boolean }
export interface BookPlace { no: number; pct: number; para: number; at: number }

type Page =
  | { kind: 'text'; slices: PageSlice[]; opener: boolean; num: number }
  | { kind: 'lock' | 'end' | 'blank'; num: number };
interface Pos { no: number; page: number }
interface Turn { from: Pos; to: Pos; dir: 1 | -1 }

export interface PagedBookProps {
  book: Book | null;
  no: number;
  chapters: Record<number, ChapterRead>;
  parasOf: (c: ChapterRead) => string[];
  look: PaperLook;
  font: string;
  size: number;
  rtl: boolean;
  lang: string;
  /** Where to open, once known. Undefined while it is still being looked up. */
  start: BookPlace | null | undefined;
  /** Play the cover opening. */
  cover: boolean;
  renderText: (chapterNo: number, para: number, text: string, from: number, to: number) => ReactNode;
  lockCard: (c: ChapterRead) => ReactNode;
  endCard: (c: ChapterRead) => ReactNode;
  onPlace: (p: BookPlace) => void;
  onChapter: (no: number) => void;
  onNeed: (no: number) => void;
  /** Pages stay put while a sheet or a text selection is up. */
  held: boolean;
}

const TURN_MS = 620;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function useSize(ref: React.RefObject<HTMLElement>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Page size, margins and the text grid for the room there is. */
function layoutFor(w: number, h: number, size: number) {
  const phone = w < 640;
  const spread = w >= 1000 && h >= 420;
  const boards = phone ? 0 : 10;
  const pageH = phone ? h : Math.min(h - 40 - boards * 2, 940);
  const pageW = Math.round(phone ? w : spread ? Math.min(pageH * 0.74, (w - 168) / 2) : Math.min(pageH * 0.76, w - 120));
  const padX = phone ? 26 : Math.round(clamp(pageW * 0.1, 36, 64));
  const top = phone ? 22 : 58;
  const foot = phone ? 40 : 54;
  const line = Math.round(size * 1.6);
  const rows = Math.max(4, Math.floor((pageH - top - foot) / line));
  return { phone, spread, boards, pageH, pageW, padX, top, foot, line, rows, textW: pageW - padX * 2, textH: rows * line, per: spread ? 2 : 1 };
}

export function PagedBook(props: PagedBookProps) {
  const { book, no, chapters, parasOf, look, font, size, rtl, lang, start, cover, renderText, lockCard, endCard, onPlace, onChapter, onNeed, held } = props;
  const tx = useBooksCopy();
  const reduce = useReducedMotion();
  const room = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(room);
  const L = useMemo(() => layoutFor(w, h, size), [w, h, size]);
  const [fontsTick, setFontsTick] = useState(0);
  const [fontReady, setFontReady] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [opened, setOpened] = useState(!cover);
  const anchor = useRef<{ para: number; at: number } | null>(null);
  const markFor = useRef(no);
  const placedGrid = useRef('');
  const placeFn = useRef(onPlace);
  placeFn.current = onPlace;
  const reported = useRef(no);

  // Page breaks depend on the real letter widths: wait a moment for the type,
  // and cut again if it still arrives after the first cut.
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts?.load) { setFontReady(true); return; }
    let on = true;
    const go = () => { if (on) setFontReady(true); };
    const id = window.setTimeout(go, 1500);
    const ask = (tries: number) => {
      fonts.load(`${size}px ${font}`).then((got) => {
        // Nothing back means the stylesheet itself is still on its way.
        if (!on) return;
        if (got.length || tries > 12) { go(); setFontsTick((t) => t + 1); } else window.setTimeout(() => ask(tries + 1), 100);
      }).catch(go);
    };
    ask(0);
    const again = () => setFontsTick((t) => t + 1);
    fonts.addEventListener?.('loadingdone', again);
    return () => { on = false; window.clearTimeout(id); fonts.removeEventListener?.('loadingdone', again); };
  }, [font, size]);

  const cuts = useRef(new Map<string, Page[]>());
  const gridKey = `${L.textW}|${L.textH}|${L.line}|${L.per}|${size}|${font}|${rtl}|${lang}|${fontsTick}`;
  const lastGrid = useRef(gridKey);
  if (lastGrid.current !== gridKey) { lastGrid.current = gridKey; cuts.current.clear(); }
  const seen = useRef(new Map<number, { c: ChapterRead; paras: string[] }>());

  /** The pages of one chapter, cut on first use and kept until the type or the room changes. */
  const pagesOf = (n: number): Page[] | null => {
    const c = chapters[n];
    if (!c || !fontReady || L.textW < 80) return null;
    const paras = parasOf(c);
    const was = seen.current.get(n);
    const key = String(n);
    if (!was || was.c.chapter.body !== c.chapter.body || was.c.next?.no !== c.next?.no || was.c.chapter.locked !== c.chapter.locked || was.paras !== paras) {
      cuts.current.delete(key);
      seen.current.set(n, { c, paras });
    }
    const kept = cuts.current.get(key);
    if (kept) return kept;
    const pages: Page[] = paginate(paras, {
      width: L.textW, height: L.textH, line: L.line, size, font, rtl, lang, openerLines: openerLines(L.rows),
    }).map((slices, i) => ({ kind: 'text', slices, opener: i === 0, num: i + 1 }));
    if (c.chapter.locked) pages.push({ kind: 'lock', num: pages.length + 1 });
    else if (!c.next) pages.push({ kind: 'end', num: pages.length + 1 });
    if (L.per === 2 && pages.length % 2) pages.push({ kind: 'blank', num: pages.length + 1 });
    cuts.current.set(key, pages);
    return pages;
  };

  const snap = (page: number) => page - (page % L.per);

  // Open at the saved place, and stay on the same words when the text size,
  // the font or the window changes.
  const pagesNow = pagesOf(pos?.no ?? no);
  useLayoutEffect(() => {
    if (!pagesNow || start === undefined) return;
    const textPages = pagesNow.map((p) => (p.kind === 'text' ? p.slices : []));
    if (!pos) {
      let page = 0;
      if (start && start.no === no) {
        if (start.para >= 0) page = pageOfAnchor(textPages.filter((s) => s.length), start.para, start.at);
        else if (start.pct > 0) page = Math.round((clamp(start.pct, 0, 100) / 100) * (pagesNow.length - 1));
      }
      if (start && start.no === no && start.para >= 0) { anchor.current = { para: start.para, at: start.at }; markFor.current = no; }
      setPos({ no, page: snap(clamp(page, 0, pagesNow.length - 1)) });
      return;
    }
    if (anchor.current) {
      const page = snap(pageOfAnchor(textPages.filter((s) => s.length), anchor.current.para, anchor.current.at));
      if (page !== pos.page) setPos({ no: pos.no, page });
    } else if (pos.page > pagesNow.length - 1) setPos({ no: pos.no, page: snap(pagesNow.length - 1) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridKey, !!pagesNow, start === undefined]);

  // Contents, or a link, picked another chapter.
  useEffect(() => {
    if (!pos || no === reported.current) return;
    reported.current = no;
    if (pos.no !== no) { stop(); setTurn(null); anchor.current = null; setPos({ no, page: 0 }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [no]);

  // Tell the page where we are, and keep the chapters either side ready.
  useEffect(() => {
    if (!pos || !pagesNow) return;
    if (placedGrid.current !== gridKey && anchor.current && markFor.current === pos.no) {
      // The pages were just cut again and the book is about to move to the
      // page your words are on now: wait for that, or the mark is lost.
      const texts = pagesNow.map((p) => (p.kind === 'text' ? p.slices : [])).filter((s) => s.length);
      if (snap(pageOfAnchor(texts, anchor.current.para, anchor.current.at)) !== pos.page) return;
    }
    placedGrid.current = gridKey;
    const here = pagesNow[pos.page];
    const first = here?.kind === 'text' ? here.slices[0] : undefined;
    // Cutting the pages again must not walk your place back a few lines each
    // time, so the words you were on stay the mark while they are on the page.
    const kept = anchor.current;
    const last = here?.kind === 'text' ? here.slices[here.slices.length - 1] : undefined;
    const still = kept && markFor.current === pos.no && first && last
      && (kept.para > first.para || (kept.para === first.para && kept.at >= first.start))
      && (kept.para < last.para || (kept.para === last.para && kept.at < last.end));
    if (!still) anchor.current = first ? { para: first.para, at: first.start } : null;
    markFor.current = pos.no;
    const lastShown = Math.min(pagesNow.length, pos.page + L.per);
    const pct = pagesNow.length <= L.per ? 100 : Math.round(((lastShown - L.per) / (pagesNow.length - L.per)) * 100);
    placeFn.current({ no: pos.no, pct, para: anchor.current?.para ?? -1, at: anchor.current?.at ?? 0 });
    if (reported.current !== pos.no) { reported.current = pos.no; onChapter(pos.no); }
    const c = chapters[pos.no];
    if (c?.next && !chapters[c.next.no]) onNeed(c.next.no);
    if (c?.prev && !chapters[c.prev.no] && pos.page < 4) onNeed(c.prev.no);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, pagesNow, chapters]);

  const neighbour = (p: Pos, dir: 1 | -1): Pos | null => {
    const pages = pagesOf(p.no);
    if (!pages) return null;
    const page = p.page + dir * L.per;
    if (page >= 0 && page < pages.length) return { no: p.no, page };
    const other = dir > 0 ? chapters[p.no]?.next?.no : chapters[p.no]?.prev?.no;
    if (!other) return null;
    const their = pagesOf(other);
    if (!their) { onNeed(other); return null; }
    return { no: other, page: dir > 0 ? 0 : snap(their.length - 1) };
  };

  // ── Turning ────────────────────────────────────────────────────────────
  const leaf = {
    front: useRef<HTMLDivElement>(null), frontIn: useRef<HTMLDivElement>(null),
    clip: useRef<HTMLDivElement>(null), flap: useRef<HTMLDivElement>(null),
    cast: useRef<HTMLDivElement>(null), lift: useRef<HTMLDivElement>(null),
  };
  const raf = useRef(0);
  const at = useRef(0);
  const live = useRef<Turn | null>(null);
  const sign = rtl ? -1 : 1;

  /** Draw the sheet folded over by p: 0 lies flat, 1 is fully turned. */
  const paint = (p: number) => {
    at.current = p;
    const W = L.pageW;
    const fold = W * (1 - p);
    const move = (el: HTMLElement | null, x: number) => { if (el) el.style.transform = `translate3d(${(x * sign).toFixed(2)}px,0,0)`; };
    move(leaf.front.current, fold - W);
    move(leaf.frontIn.current, W - fold);
    move(leaf.clip.current, fold - W);
    // Inside the clip box, whose far edge is the fold: the other side of the sheet.
    move(leaf.flap.current, fold);
    move(leaf.cast.current, fold);
    move(leaf.lift.current, 2 * fold - W);
    const depth = Math.sin(Math.PI * clamp(p, 0, 1));
    if (leaf.cast.current) leaf.cast.current.style.opacity = String(Math.min(1, depth * 1.6));
    if (leaf.lift.current) leaf.lift.current.style.opacity = String(Math.min(1, depth * 1.6));
  };
  const stop = () => { cancelAnimationFrame(raf.current); live.current = null; };

  const settle = (to: Pos | null) => {
    stop();
    flushSync(() => { if (to) setPos(to); setTurn(null); });
  };

  const begin = (dir: 1 | -1): Turn | null => {
    // A quick second turn lands the first one straight away.
    const going = live.current;
    const from = going ? going.to : pos;
    if (going) settle(going.to);
    if (!from) return null;
    const to = neighbour(from, dir);
    if (!to) return null;
    const t: Turn = { from, to, dir };
    flushSync(() => setTurn(t));
    live.current = t;
    paint(dir > 0 ? 0 : 1);
    return t;
  };

  const run = (t: Turn, keep: boolean, ms: number, curve: (x: number) => number) => {
    const goal = (t.dir > 0) === keep ? 1 : 0;
    const from = at.current;
    const t0 = performance.now();
    const len = Math.max(140, ms * Math.abs(goal - from));
    cancelAnimationFrame(raf.current);
    const tick = (now: number) => {
      const k = clamp((now - t0) / len, 0, 1);
      paint(from + (goal - from) * curve(k));
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else settle(keep ? t.to : null);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const go = (dir: 1 | -1) => {
    if (!opened || held) return;
    if (reduce) {
      const to = pos && neighbour(pos, dir);
      if (to) setPos(to);
      return;
    }
    const t = begin(dir);
    if (t) run(t, true, TURN_MS, ease);
  };
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable="true"],[role="dialog"]')) return;
      const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
      const back = rtl ? 'ArrowRight' : 'ArrowLeft';
      if (e.shiftKey && e.key !== ' ') return;
      if (e.key === fwd || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && !(e.target as HTMLElement | null)?.closest?.('button,a'))) { e.preventDefault(); goRef.current(1); }
      else if (e.key === back || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) { e.preventDefault(); goRef.current(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rtl]);

  // One wheel or trackpad push turns one page.
  const wheel = useRef({ sum: 0, at: 0, quietUntil: 0 });
  const onWheel = (e: React.WheelEvent) => {
    const now = e.timeStamp;
    const s = wheel.current;
    if (now < s.quietUntil) { s.quietUntil = Math.max(s.quietUntil, now + 90); return; }
    if (now - s.at > 220) s.sum = 0;
    s.at = now;
    s.sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX * sign : e.deltaY;
    if (Math.abs(s.sum) > 50) { goRef.current(s.sum > 0 ? 1 : -1); s.sum = 0; s.quietUntil = now + 420; }
  };

  // Finger: the page edge follows it, and letting go finishes or drops it.
  const drag = useRef<{ id: number; x: number; y: number; t: Turn | null; lastX: number; lastT: number; v: number; dead: boolean } | null>(null);
  const picking = () => { const s = window.getSelection(); return !!s && !s.isCollapsed; };
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || !opened || held) return;
    const edge = rtl ? window.innerWidth - e.clientX : e.clientX;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: null, lastX: e.clientX, lastT: e.timeStamp, v: 0, dead: edge <= 24 || picking() };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.dead) return;
    const dx = (e.clientX - d.x) * sign;
    if (!d.t) {
      if (Math.abs(dx) < 10 && Math.abs(e.clientY - d.y) < 10) return;
      if (Math.abs(dx) < Math.abs(e.clientY - d.y) || picking() || reduce) {
        d.dead = !reduce;
        if (!reduce) return;
      }
      if (reduce) { d.dead = true; go(dx < 0 ? 1 : -1); return; }
      d.t = begin(dx < 0 ? 1 : -1);
      if (!d.t) { d.dead = true; return; }
      d.x = e.clientX;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = 0.6 * d.v + 0.4 * (((e.clientX - d.lastX) * sign) / dt);
    d.lastX = e.clientX; d.lastT = e.timeStamp;
    const travel = dx / (L.pageW * 1.15);
    paint(clamp(d.t.dir > 0 ? -travel : 1 - travel, 0, 1));
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.t || live.current !== d.t) return;
    const done = d.t.dir > 0 ? at.current : 1 - at.current;
    const push = -d.v * d.t.dir;
    const keep = e.type !== 'pointercancel' && (push > 0.35 || (done > 0.3 && push > -0.25));
    run(d.t, keep, 460, easeOut);
    suppressClick.current = e.timeStamp + 350;
  };
  const suppressClick = useRef(0);

  // A tap near the side of the page turns it; the middle is for reading.
  const onClick = (e: React.MouseEvent) => {
    if (e.timeStamp < suppressClick.current || held || picking()) return;
    if ((e.target as HTMLElement).closest('button,a,mark,input')) return;
    const box = room.current?.getBoundingClientRect();
    if (!box) return;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let x = (e.clientX - box.left) / box.width;
    if (rtl) x = 1 - x;
    // With a mouse the words stay free to select, so only the margins turn.
    if (!touch && (e.target as HTMLElement).closest('[data-para]')) return;
    if (touch ? x > 0.6 : x > 0.5) go(1);
    else if (touch ? x < 0.3 : x < 0.5) go(-1);
  };

  // ── Drawing ────────────────────────────────────────────────────────────
  const paper = look.paper;
  const faceStyle: CSSProperties = { width: L.pageW, height: L.pageH, background: paper, color: look.ink };

  const face = (p: Pos | null, side: 'left' | 'right' | 'only') => {
    const pages = p && pagesOf(p.no);
    const page = p && pages?.[p.page];
    const c = p ? chapters[p.no] : null;
    const gutter = side === 'only' ? (rtl ? 'right' : 'left') : side === 'left' ? 'right' : 'left';
    return (
      <div className="absolute left-0 top-0 overflow-hidden" style={faceStyle} data-book-page={page ? `${p!.no}-${page.num}` : ''} data-kind={page?.kind}>
        {page && c ? (
          <>
            {!L.phone && page.kind === 'text' && !page.opener ? (
              <p className="absolute inset-x-0 truncate text-center text-[12px] italic" style={{ top: 24, paddingInline: L.padX, color: look.muted, fontFamily: SERIF }}>
                {side === 'left' || side === 'only' ? c.book.title : c.chapter.title}
              </p>
            ) : null}
            <div className="absolute" dir={rtl ? 'rtl' : 'ltr'} lang={lang} style={{ left: L.padX, top: L.top, width: L.textW, height: L.textH, fontFamily: font, fontSize: size, lineHeight: `${L.line}px`, overflowWrap: 'anywhere', textAlign: 'start' }}>
              {page.kind === 'text' ? (
                <>
                  {page.opener ? <Opener c={c} height={openerLines(L.rows) * L.line} look={look} label={tx('chapterShort', { n: c.chapter.no })} minutes={tx('readTime', { n: c.chapter.readMinutes || 1 })} compact={L.rows < 14} /> : null}
                  {page.slices.map((s) => {
                    const text = parasOf(c)[s.para] || '';
                    return (
                      <p key={`${s.para}-${s.start}`} data-para={s.para} data-from={s.start} data-chapter={p!.no} style={{ margin: 0, fontFamily: font, color: look.ink, textIndent: s.para && !s.start ? PAGE_INDENT : 0 }}>
                        {renderText(p!.no, s.para, text, s.start, s.end)}
                      </p>
                    );
                  })}
                </>
              ) : page.kind === 'blank' ? null : (
                <div className="flex h-full flex-col justify-center overflow-y-auto" style={{ fontFamily: "'Manrope', system-ui, sans-serif", fontSize: 14, lineHeight: 1.45 }}>
                  <div className="mx-auto w-full max-w-[380px]">{page.kind === 'lock' ? lockCard(c) : endCard(c)}</div>
                </div>
              )}
            </div>
            {page.kind !== 'blank' ? (
              <p className="absolute inset-x-0 text-center text-[12px] tabular-nums" style={{ bottom: L.phone ? 'max(12px, calc(env(safe-area-inset-bottom) * .6))' : 22, color: look.muted, fontFamily: SERIF }} data-book-folio>
                {page.num} / {pages!.length - (pages![pages!.length - 1].kind === 'blank' ? 1 : 0)}
              </p>
            ) : null}
          </>
        ) : null}
        {/* The paper dips into the binding. */}
        <span aria-hidden className="pointer-events-none absolute inset-y-0" style={{ [gutter]: 0, width: L.phone ? 18 : 64, background: `linear-gradient(to ${gutter === 'left' ? 'right' : 'left'}, rgba(0,0,0,${look.dark ? 0.42 : L.phone ? 0.1 : 0.2}), rgba(0,0,0,${look.dark ? 0.12 : 0.04}) 38%, transparent)` }} />
      </div>
    );
  };

  // A is the earlier opening, B the later one: turning on lays A's sheet over
  // onto B, turning back is the same picture run the other way.
  const A = turn ? (turn.dir > 0 ? turn.from : turn.to) : pos;
  const B = turn ? (turn.dir > 0 ? turn.to : turn.from) : pos;
  const second = (p: Pos | null) => (p ? { no: p.no, page: p.page + 1 } : null);
  const sheetX = L.spread ? (rtl ? 0 : L.pageW) : 0;
  const bookW = L.pageW * L.per;

  // How thick the pages are on each side of where you are in the whole book.
  const total = Math.max(1, book?.chapterCount || 1);
  const inChapter = pos && pagesNow ? pos.page / Math.max(1, pagesNow.length) : 0;
  const read = clamp(((pos?.no ?? no) - 1 + inChapter) / total, 0, 1);
  const stack = (part: number) => Math.round(3 + part * 9);
  const before = L.phone ? 0 : L.spread ? stack(read) : 0;
  const after = L.phone ? 0 : stack(1 - read);
  const edges = (dir: string): CSSProperties => ({
    background: `repeating-linear-gradient(to ${dir}, rgba(0,0,0,${look.dark ? 0.5 : 0.22}) 0 1px, transparent 1px 3px), ${paper}`,
  });
  const palette = COVER_PALETTES[Math.abs(book?.coverStyle || 0) % COVER_PALETTES.length];
  const ready = !!pos && !!pagesNow;
  const shade = look.dark ? 0.55 : 0.26;
  const canBack = !!pos && (pos.page > 0 || !!chapters[pos.no]?.prev);
  const canNext = !!pos && !!pagesNow && (pos.page + L.per < pagesNow.length || !!chapters[pos.no]?.next);

  return (
    <div
      ref={room}
      data-paged-book
      data-no-swipe
      data-spread={L.spread ? '' : undefined}
      className={cn('relative flex min-h-0 flex-1 select-none items-center justify-center', opened && 'overflow-hidden')}
      style={{ touchAction: 'none' }}
      onWheel={onWheel}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClick={onClick}
    >
      {w ? (
        <OpeningBook book={book} show={cover} ready={ready} reduce={!!reduce} L={L} rtl={rtl} onOpened={() => setOpened(true)}>
          <div className="relative" style={{ width: bookW, height: L.pageH }}>
            {!L.phone ? (
              <>
                <span aria-hidden className="absolute rounded-[10px]" style={{ inset: `-${L.boards}px`, left: -(L.boards + (rtl ? after : before)), right: -(L.boards + (rtl ? before : after)), background: `linear-gradient(180deg, ${palette.top}, ${palette.bottom})`, boxShadow: '0 30px 60px -18px rgba(0,0,0,.55), 0 4px 14px rgba(0,0,0,.3)' }} />
                <span aria-hidden className="absolute inset-y-[2px] rounded-s-[2px]" style={{ width: rtl ? after : before, left: -(rtl ? after : before), ...edges('right') }} />
                <span aria-hidden className="absolute inset-y-[2px] rounded-e-[2px]" style={{ width: rtl ? before : after, right: -(rtl ? before : after), ...edges('left') }} />
              </>
            ) : null}
            <div className="absolute inset-0 select-text overflow-hidden" data-book-text>
              {L.spread ? (
                <>
                  <div className="absolute top-0" style={{ left: rtl ? L.pageW : 0 }}>{face(A, rtl ? 'right' : 'left')}</div>
                  <div className="absolute top-0" style={{ left: sheetX }}>{face(second(B), rtl ? 'left' : 'right')}</div>
                </>
              ) : face(B, 'only')}
              {turn ? (
                <div className="pointer-events-none absolute top-0 select-none" aria-hidden data-book-turning style={{ left: sheetX, width: L.pageW, height: L.pageH }}>
                  {/* The part still lying flat. */}
                  <div ref={leaf.front} className="absolute inset-0 overflow-hidden" style={{ willChange: 'transform' }}>
                    <div ref={leaf.frontIn} className="absolute inset-0" style={{ willChange: 'transform' }}>
                      {face(L.spread ? second(A) : A, L.spread ? (rtl ? 'left' : 'right') : 'only')}
                    </div>
                  </div>
                  {/* Shade on the page underneath, beside the fold. */}
                  <div ref={leaf.cast} className="absolute inset-y-0" style={{ width: 70, [rtl ? 'right' : 'left']: 0, background: `linear-gradient(to ${rtl ? 'left' : 'right'}, rgba(0,0,0,${shade}), transparent)`, willChange: 'transform' }} />
                  {/* Shade ahead of the travelling edge. */}
                  <div ref={leaf.lift} className="absolute inset-y-0" style={{ width: 0, [rtl ? 'right' : 'left']: 0, willChange: 'transform' }}>
                    <span className="absolute inset-y-0" style={{ width: 44, [rtl ? 'left' : 'right']: 0, background: `linear-gradient(to ${rtl ? 'right' : 'left'}, rgba(0,0,0,${shade * 0.8}), transparent)` }} />
                  </div>
                  {/* The sheet's other side, folded over. */}
                  <div ref={leaf.clip} className="absolute inset-y-0 overflow-hidden" style={{ width: L.pageW * 2, [rtl ? 'right' : 'left']: -L.pageW, willChange: 'transform' }}>
                    <div ref={leaf.flap} className="absolute inset-y-0" style={{ width: L.pageW, [rtl ? 'right' : 'left']: L.pageW, willChange: 'transform' }}>
                      {L.spread ? face(B, rtl ? 'right' : 'left') : (
                        <div className="absolute inset-0 overflow-hidden" style={{ background: paper }}>
                          <div className="absolute inset-0" style={{ transform: 'scaleX(-1)', opacity: look.dark ? 0.1 : 0.13 }}>{face(A, 'only')}</div>
                        </div>
                      )}
                    </div>
                    <span className="absolute inset-y-0" style={{ width: Math.min(120, L.pageW * 0.3), [rtl ? 'left' : 'right']: 0, background: `linear-gradient(to ${rtl ? 'right' : 'left'}, rgba(0,0,0,${look.dark ? 0.5 : 0.24}), rgba(255,255,255,${look.dark ? 0.07 : 0.4}) 34%, rgba(0,0,0,${look.dark ? 0.16 : 0.05}) 62%, transparent)` }} />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </OpeningBook>
      ) : null}
      {!L.phone && opened && ready ? (
        <>
          <TurnButton side={rtl ? 'right' : 'left'} label={tx('prevPage')} show={canBack} onClick={() => go(-1)} />
          <TurnButton side={rtl ? 'left' : 'right'} label={tx('nextPage')} show={canNext} onClick={() => go(1)} />
        </>
      ) : null}
      <p className="sr-only" aria-live="polite">{pos && pagesNow ? tx('pageOf', { n: pos.page + 1, total: pagesNow.length }) : ''}</p>
    </div>
  );
}

function openerLines(rows: number): number {
  return rows < 14 ? 4 : Math.min(8, Math.round(rows * 0.3));
}

function Opener({ c, height, look, label, minutes, compact }: { c: ChapterRead; height: number; look: PaperLook; label: string; minutes: string; compact: boolean }) {
  const long = c.chapter.title.length > 42;
  return (
    <div className="flex flex-col justify-center overflow-hidden text-center" style={{ height, lineHeight: 1.2 }}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: look.muted, fontFamily: SERIF }}>{label}</p>
      <h1 className="mt-1.5 line-clamp-3 font-bold" style={{ fontFamily: SERIF, color: look.ink, fontSize: compact ? 19 : long ? 21 : 25 }}>{c.chapter.title}</h1>
      <p className="mt-1.5 text-[12px]" style={{ color: look.muted, fontFamily: SERIF }}>{minutes}</p>
    </div>
  );
}

function TurnButton({ side, label, show, onClick }: { side: 'left' | 'right'; label: string; show: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={!show}
      data-book-turn={side}
      className="absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[10px] transition-opacity disabled:opacity-0 [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,currentColor_9%,transparent)]"
      style={{ [side]: 16, color: 'var(--book-desk-ink)' }}
    >
      {side === 'left' ? <ChevronLeft className="h-6 w-6" /> : <ChevronRight className="h-6 w-6" />}
    </button>
  );
}

/** The closed book, lying on the desk until the pages are ready, then opened. */
function OpeningBook({ book, show, ready, reduce, L, rtl, onOpened, children }: {
  book: Book | null; show: boolean; ready: boolean; reduce: boolean; L: ReturnType<typeof layoutFor>; rtl: boolean; onOpened: () => void; children: ReactNode;
}) {
  const [stage, setStage] = useState<'closed' | 'opening' | 'open'>(show ? 'closed' : 'open');
  const born = useRef(performance.now());
  const done = useRef(onOpened);
  done.current = onOpened;
  const finish = useCallback(() => { setStage('open'); done.current(); }, []);
  useEffect(() => {
    if (stage !== 'closed' || !ready || !book) return;
    if (reduce) { finish(); return; }
    // Long enough to see which book it is, never longer.
    const wait = Math.max(60, 480 - (performance.now() - born.current));
    const id = window.setTimeout(() => setStage('opening'), wait);
    return () => window.clearTimeout(id);
  }, [stage, ready, book, reduce, finish]);
  useEffect(() => {
    if (stage !== 'opening') return;
    const id = window.setTimeout(finish, OPEN_MS + 40);
    return () => window.clearTimeout(id);
  }, [stage, finish]);

  const closed = stage === 'closed';
  const shift = L.spread && closed ? (rtl ? 1 : -1) * (L.pageW / 2) : 0;
  const scale = closed ? (L.phone ? 0.78 : 0.9) : 1;
  const move = `${OPEN_MS}ms cubic-bezier(0.45,0,0.15,1)`;
  return (
    <div className="relative" onClick={stage === 'opening' ? (e) => { e.stopPropagation(); finish(); } : undefined}
      style={{ transform: stage === 'open' ? undefined : `translate3d(${shift}px,0,0) scale(${scale})`, transition: stage === 'opening' ? `transform ${move}` : undefined }}>
      {/* Before it opens there is only the closed book: the left page is under the cover. */}
      <div style={stage === 'open' ? undefined : { clipPath: L.phone ? (closed ? 'inset(1px round 6px)' : 'inset(0 round 0px)') : L.spread && closed ? (rtl ? `inset(-60px ${L.pageW}px -60px -60px)` : `inset(-60px -60px -60px ${L.pageW}px)`) : 'inset(-60px)', transition: stage === 'opening' ? `clip-path ${OPEN_MS * 0.5}ms linear ${OPEN_MS * 0.42}ms` : undefined, opacity: book ? 1 : 0 }}>
        {children}
      </div>
      {stage !== 'open' && book ? (
        <div className="absolute top-0" data-book-opening={stage} style={{ left: L.spread && !rtl ? L.pageW : 0, width: L.pageW, height: L.pageH, perspective: 3200, perspectiveOrigin: rtl ? '100% 50%' : '0% 50%',
          // The fade sits out here: opacity on the turning board itself would flatten its two sides into one.
          opacity: stage === 'opening' ? 0 : 1, transition: stage === 'opening' ? `opacity ${OPEN_MS * 0.18}ms linear ${OPEN_MS * 0.8}ms` : undefined }}>
          <div className="absolute" style={{
            inset: `-${L.boards}px`, transformOrigin: rtl ? '100% 50%' : '0% 50%', transformStyle: 'preserve-3d',
            transform: stage === 'opening' ? `rotateY(${rtl ? 180 : -180}deg)` : 'rotateY(0deg)',
            transition: stage === 'opening' ? `transform ${move}` : undefined,
          }}>
            <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
              <BookCover book={book} width={L.pageW + L.boards * 2} rounded={L.phone ? 6 : 10} style={{ height: L.pageH + L.boards * 2, boxShadow: '0 24px 60px rgba(0,0,0,.45)' }} />
            </div>
            <div className="absolute inset-0 rounded-[10px]" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', background: '#e9dfc9', boxShadow: 'inset 0 0 0 10px rgba(0,0,0,.12)' }} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

const OPEN_MS = 950;
