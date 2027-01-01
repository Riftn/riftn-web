/**
 * /app/book/<slug>/<chapterNo>: the reader.
 *
 * Opens as a real book: the cover swings open and you turn paper pages (see
 * PagedBook), or as one long scroll for people who switch to it. Literata on
 * a page look of your choice (Paper, Night, Day or the theme), text size and
 * font, contents, your place synced across devices, and a select-text
 * menu: three highlight colours, a note, Ask @assistant (it only sees the
 * book up to this chapter), Translate and a quote card. A locked chapter
 * arrives from the server as a preview only.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Globe, List, Lock, MessageCircle, Quote, Share2, StickyNote, Type } from 'lucide-react';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Gift from '@/components/ui/cut-icons/gifts';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { useAuth } from '@/contexts/AuthContext';
import { isLightChoice, useAppTheme } from '@/contexts/ThemeContext';
import { useUserLanguage, LANGUAGE_NAMES } from '@/hooks/use-user-language';
import { supabase } from '@/integrations/supabase/client';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { booksApi, bookErrorText, BOOK_COVER_URL, type ChapterRead, type ChapterRow, type Highlight, type HighlightColor } from '@/lib/api/dehub/books';
import { BookCover, BooksSheet, COVER_PALETTES, FIT_BUTTON, SERIF, authorName, bookByline, useAhead, useBookFonts, useBooksCopy } from '@/components/app/books/BookParts';
import { PagedBook, type BookPlace, type PaperLook } from '@/components/app/books/PagedBook';
import { overlayRoot } from '@/lib/overlay-root';
import { isRtlBook } from '@/lib/book-pages';
import { UnlockSheet, type UnlockTarget } from '@/components/app/books/UnlockSheet';

type Look = 'night' | 'paper' | 'day' | 'theme';
type FontKey = 'serif' | 'sans' | 'easy';
type Turning = 'pages' | 'scroll';
interface ReaderPrefs { look: Look; size: number; font: FontKey; mode: Turning }

const PREFS_KEY = 'riftn.books.reader';
const placeKey = (bookId: string) => `riftn.books.pos.${bookId}`;
interface SavedPlace { no: number; pct: number; para?: number; at?: number; t?: number }

function readPlace(bookId: string): SavedPlace | null {
  try {
    const s = JSON.parse(localStorage.getItem(placeKey(bookId)) || 'null') as SavedPlace | null;
    return s && s.no > 0 ? s : null;
  } catch { return null; }
}
const LOOKS: Record<Look, { bg: string; ink: string; muted: string; mark: Record<HighlightColor, string> } | null> = {
  night: { bg: '#0d0d0f', ink: '#e4e0d6', muted: 'rgba(228,224,214,.6)', mark: { yellow: 'rgba(233,196,106,.32)', teal: 'rgba(56,200,200,.3)', pink: 'rgba(236,112,180,.3)' } },
  paper: { bg: '#f4ecd8', ink: '#3b3127', muted: 'rgba(59,49,39,.72)', mark: { yellow: 'rgba(233,180,40,.38)', teal: 'rgba(40,170,170,.3)', pink: 'rgba(220,90,160,.28)' } },
  day: { bg: '#ffffff', ink: '#16161a', muted: 'rgba(22,22,26,.7)', mark: { yellow: 'rgba(250,204,21,.4)', teal: 'rgba(45,212,191,.35)', pink: 'rgba(244,114,182,.32)' } },
  theme: null,
};
const THEME_MARK: Record<HighlightColor, string> = { yellow: 'rgba(233,196,106,.34)', teal: 'rgba(56,200,200,.3)', pink: 'rgba(236,112,180,.3)' };
const SWATCH: Record<HighlightColor, string> = { yellow: '#f5c84c', teal: '#4fd1c5', pink: '#f472b6' };
const FONTS: Record<FontKey, string> = { serif: SERIF, sans: "'Manrope', system-ui, sans-serif", easy: "'Lexend', 'Manrope', system-ui, sans-serif" };
/** Boxes and buttons printed on the page take the page's own ink. */
const PAPER_BOX = { background: 'color-mix(in srgb, currentColor 6%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, currentColor 18%, transparent)' } as const;
const PAPER_BTN = 'flex min-w-0 items-center justify-center gap-1.5 rounded-[10px] px-3 text-center text-[14px] font-semibold transition-transform active:scale-[0.97]';
const CHIP = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;

function readPrefs(): ReaderPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<ReaderPrefs>;
    // Before pages there was no `mode`, and the look was saved without anyone
    // choosing it: those readers get the book as a new reader would.
    const look = p.look && p.look in LOOKS && (p.mode || p.look !== 'theme') ? p.look : 'paper';
    return { look, size: Math.min(26, Math.max(15, Number(p.size) || 19)), font: p.font && p.font in FONTS ? p.font : 'serif', mode: p.mode === 'scroll' ? 'scroll' : 'pages' };
  } catch { return { look: 'paper', size: 19, font: 'serif', mode: 'pages' }; }
}

function paragraphsOf(body: string): string[] {
  // The classics mark italics as _this_; on the page that is just noise.
  return body.split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').replace(/(^|[^\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/gu, '$1$2').trim()).filter(Boolean);
}

/** Character offset of (node, offset) inside a paragraph element. */
function offsetIn(root: Element, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(root);
  r.setEnd(node, offset);
  return r.toString().length;
}

interface Picked { no: number; para: number; start: number; end: number; text: string; x: number; y: number; below: boolean }

let easyFontAsked = false;
function loadEasyFont() {
  if (easyFontAsked) return;
  easyFontAsked = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;600&display=swap';
  document.head.appendChild(link);
}

async function translate(text: string, lang: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('translate-text', { body: { text, targetLang: lang, public: true } });
  if (error) return null;
  const out = (data as { translatedText?: string } | null)?.translatedText;
  return typeof out === 'string' && out.trim() ? out : null;
}

export default function BookReaderPage() {
  const { slug = '', no: noParam = '1' } = useParams();
  const no = Math.max(1, parseInt(noParam, 10) || 1);
  const tx = useBooksCopy();
  const ahead = useAhead();
  useBookFonts();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [tipOpen, setTipOpen] = useState(false);
  const { language } = useUserLanguage();
  const { themeChoice } = useAppTheme();
  const [chapters, setChapters] = useState<Record<number, ChapterRead>>({});
  const data = chapters[no] || null;
  /** Undefined while the last place read is being looked up. */
  const [start, setStart] = useState<BookPlace | null | undefined>(undefined);
  const [contents, setContents] = useState<ChapterRow[] | null>(null);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPrefs>(readPrefs);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [noteFor, setNoteFor] = useState<{ h?: Highlight; pick?: Picked } | null>(null);
  const [askOpen, setAskOpen] = useState<{ about?: string } | null>(null);
  const [quote, setQuote] = useState<string | null>(null);
  const [snippet, setSnippet] = useState<{ text: string; out: string | null } | null>(null);
  const [translations, setTranslations] = useState<Record<number, string[]>>({});
  const translated = translations[no] || null;
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [unlock, setUnlock] = useState<UnlockTarget | null>(null);
  const articleRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number>();
  const lastPct = useRef(0);
  const unsent = useRef<(() => void) | null>(null);
  const lockedRef = useRef<Record<number, boolean>>({});
  const restored = useRef(0);
  const asked = useRef(new Set<number>());

  const look = LOOKS[prefs.look];
  const markColors = look?.mark || THEME_MARK;

  useEffect(() => {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
    if (prefs.font === 'easy') loadEasyFont();
  }, [prefs]);

  const paged = prefs.mode === 'pages';
  // Printed on a paper page, so buttons take the page's ink, not the theme's.
  const onPaper = paged || !!look;
  // The open book covers the screen, so the page behind it keeps still.
  const bookUp = paged && !missing;
  useEffect(() => {
    if (!bookUp) return;
    const root = document.documentElement;
    const was = [root.style.overflow, root.style.scrollbarGutter];
    root.style.overflow = 'hidden';
    root.style.scrollbarGutter = 'auto';
    return () => { [root.style.overflow, root.style.scrollbarGutter] = was; };
  }, [bookUp]);

  const fetchChapter = useCallback(async (n: number, quiet = false) => {
    if (asked.current.has(n)) return;
    asked.current.add(n);
    try {
      const d = await booksApi.chapter(slug, n);
      setChapters((all) => ({ ...all, [n]: d }));
      setHighlights((list) => [...list.filter((h) => h.chapterNo !== n), ...(d.highlights || [])]);
      if (!quiet) setMissing(false);
    } catch (err) {
      asked.current.delete(n);
      if (quiet) return;
      if ((err as { httpStatus?: number })?.httpStatus === 404) setMissing(true);
      else toast.error(tx('errGeneric'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  /** After an unlock every chapter may read differently, so ask again. */
  const reload = async () => {
    asked.current.clear();
    const d = await booksApi.chapter(slug, no).catch(() => null);
    if (!d) return;
    asked.current.add(no);
    setChapters({ [no]: d });
    setContents(null);
  };

  // Another book: nothing carries over.
  useEffect(() => {
    asked.current.clear(); restored.current = 0;
    setChapters({}); setTranslations({}); setContents(null); setStart(undefined); setHighlights([]);
  }, [slug]);

  useEffect(() => {
    setPicked(null); setShowOriginal(false); setMissing(false);
    lastPct.current = -1;
    if (!paged) window.scrollTo({ top: 0 });
    fetchChapter(no);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [no, fetchChapter]);

  const paras = useMemo(() => (data ? paragraphsOf(data.chapter.body) : []), [data]);
  const book = data?.book || Object.values(chapters)[0]?.book;
  const ch = data?.chapter;
  const bookLang = (book?.language || 'en').slice(0, 2);
  const readerLang = (language || 'en').slice(0, 2);
  const langName = LANGUAGE_NAMES[bookLang] || bookLang.toUpperCase();

  const paraCache = useRef(new WeakMap<ChapterRead, string[]>());
  const parasOf = (c: ChapterRead): string[] => {
    const t = !showOriginal ? translations[c.chapter.no] : undefined;
    if (t) return t;
    const kept = paraCache.current.get(c);
    if (kept) return kept;
    const list = paragraphsOf(c.chapter.body);
    paraCache.current.set(c, list);
    return list;
  };

  // Where you left off: this device's own note, or your account's when that
  // is newer (you read on another phone since). Decided once per visit.
  const bookId = book?.id;
  useEffect(() => {
    if (!bookId || start !== undefined) return;
    const mine = readPlace(bookId);
    const here = mine && mine.no === no ? { no, pct: mine.pct, para: mine.para ?? -1, at: mine.at ?? 0 } : null;
    if (!isAuthenticated) { setStart(here); return; }
    let on = true;
    const settle = (p: BookPlace | null) => { if (on) { on = false; setStart(p); } };
    const id = window.setTimeout(() => settle(here), 1500);
    booksApi.detail(slug).then((d) => {
      setContents(d.chapters);
      const p = d.progress;
      if (p && p.chapterNo === no && p.pct < 1 && new Date(p.updatedAt).getTime() > (mine?.t || 0) + 5000) settle({ no, pct: p.pct * 100, para: -1, at: 0 });
      else settle(here);
    }).catch(() => settle(here));
    return () => { on = false; window.clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, isAuthenticated]);

  useEffect(() => {
    if (!contentsOpen || contents) return;
    booksApi.detail(slug).then((d) => setContents(d.chapters)).catch(() => toast.error(tx('errGeneric')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentsOpen, contents, slug]);

  lockedRef.current = Object.fromEntries(Object.entries(chapters).map(([n, c]) => [n, c.chapter.locked]));
  const savePlace = useCallback((p: BookPlace) => {
    if (!bookId) return;
    const pct = Math.min(100, Math.max(0, Math.round(p.pct)));
    try { localStorage.setItem(placeKey(bookId), JSON.stringify({ no: p.no, pct, ...(p.para >= 0 ? { para: p.para, at: p.at } : {}), t: Date.now() })); } catch { /* private */ }
    if (!isAuthenticated || lockedRef.current[p.no]) return;
    window.clearTimeout(saveTimer.current);
    const send = () => { unsent.current = null; booksApi.progress(bookId, p.no, pct).catch(() => undefined); };
    unsent.current = send;
    saveTimer.current = window.setTimeout(send, pct === 100 ? 200 : 1500);
  }, [bookId, isAuthenticated]);
  // Closing the book straight after a turn still keeps that page.
  useEffect(() => () => { window.clearTimeout(saveTimer.current); unsent.current?.(); }, []);

  // Scroll mode: pick up where you left off in this chapter.
  useEffect(() => {
    if (paged || !data || start === undefined || restored.current === no) return;
    const first = restored.current === 0;
    restored.current = no;
    const pct = first && start?.no === no ? start.pct : 0;
    if (isAuthenticated && !data.chapter.locked) booksApi.progress(data.book.id, no, pct).catch(() => undefined);
    if (pct > 2 && pct < 98) requestAnimationFrame(() => {
      const el = articleRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight * 0.5) * (pct / 100) });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, no, paged, start]);

  // Scroll mode: save your place as you go.
  useEffect(() => {
    if (paged || !data || data.chapter.locked) return;
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = Math.max(1, el.offsetHeight - window.innerHeight * 0.5);
      const pct = Math.round(Math.min(100, Math.max(0, (-rect.top / span) * 100)));
      if (pct === lastPct.current || (Math.abs(pct - lastPct.current) < 2 && pct !== 100)) return;
      lastPct.current = pct;
      savePlace({ no, pct, para: -1, at: 0 });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [data, no, paged, savePlace]);

  const noRef = useRef(no);
  noRef.current = no;
  // Select-text menu.
  useEffect(() => {
    const onUp = () => {
      window.setTimeout(() => {
        const sel = window.getSelection();
        const root = document.querySelector('[data-book-text]');
        if (!sel || sel.isCollapsed || !root || !sel.rangeCount) { setPicked(null); return; }
        const range = sel.getRangeAt(0);
        const startP = (range.startContainer.nodeType === 1 ? range.startContainer as Element : range.startContainer.parentElement)?.closest('[data-para]');
        const endP = (range.endContainer.nodeType === 1 ? range.endContainer as Element : range.endContainer.parentElement)?.closest('[data-para]');
        if (!startP || !root.contains(startP)) { setPicked(null); return; }
        const para = Number(startP.getAttribute('data-para'));
        // On paper a paragraph can start mid-way, carried over from the page before.
        const base = Number(startP.getAttribute('data-from')) || 0;
        const from = offsetIn(startP, range.startContainer, range.startOffset);
        const to = endP === startP ? offsetIn(startP, range.endContainer, range.endOffset) : (startP.textContent || '').length;
        const text = (startP.textContent || '').slice(from, to).trim();
        if (!text) { setPicked(null); return; }
        const r = range.getBoundingClientRect();
        const below = r.top < 140;
        setPicked({ no: Number(startP.getAttribute('data-chapter')) || noRef.current, para, start: base + from, end: base + to, text, x: Math.min(window.innerWidth - 16, Math.max(16, r.left + r.width / 2)), y: below ? r.bottom + 10 : r.top - 10, below });
      }, 10);
    };
    document.addEventListener('mouseup', onUp);
    document.addEventListener('touchend', onUp);
    document.addEventListener('keyup', onUp);
    const onScroll = () => setPicked(null);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { document.removeEventListener('mouseup', onUp); document.removeEventListener('touchend', onUp); document.removeEventListener('keyup', onUp); window.removeEventListener('scroll', onScroll); };
  }, []);

  const needSignIn = (msg: string) => {
    toast(msg);
    openLoginModal({ intent: 'login', path: `/app/book/${slug}/${no}` });
  };

  const addHighlight = async (color: HighlightColor, pick = picked, note?: string) => {
    if (!pick || !book) return;
    if (!isAuthenticated) { needSignIn(tx('signInToHighlight')); return; }
    window.getSelection()?.removeAllRanges();
    setPicked(null);
    try {
      const h = await booksApi.addHighlight(book.id, { chapterNo: pick.no, para: pick.para, start: pick.start, end: pick.end, text: pick.text.slice(0, 2000), color, note });
      setHighlights((list) => [...list, h]);
      toast.success(tx('saved'));
    } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); }
  };

  const translateChapter = async () => {
    if (translated) { setShowOriginal((s) => !s); return; }
    setTranslating(true);
    try {
      const chunks: string[][] = [];
      let cur: string[] = [];
      let len = 0;
      for (const p of paras) {
        if (len + p.length > 3500 && cur.length) { chunks.push(cur); cur = []; len = 0; }
        cur.push(p); len += p.length + 2;
      }
      if (cur.length) chunks.push(cur);
      const out: string[] = [];
      for (const c of chunks) {
        const t = await translate(c.join('\n\n'), readerLang);
        const parts = t ? t.split(/\n{2,}/) : null;
        if (!parts) throw new Error('translate');
        if (parts.length === c.length) out.push(...parts);
        else out.push(...c.map((_, i) => (i === 0 ? parts.join(' ') : '')));
      }
      setTranslations((all) => ({ ...all, [no]: out }));
      setShowOriginal(false);
    } catch { toast.error(tx('translateFailed')); } finally { setTranslating(false); }
  };

  const translateSnippet = async (text: string) => {
    setPicked(null);
    setSnippet({ text, out: null });
    const out = await translate(text, readerLang);
    if (!out) { setSnippet(null); toast.error(tx('translateFailed')); return; }
    setSnippet({ text, out });
  };

  // One reader entry in history however many chapters are turned, so Back from
  // the reader and then from the book never bounces between the two.
  const goChapter = (n: number) => navigate(`/app/book/${slug}/${n}`, { replace: true, state: location.state });
  const toBook = () => {
    if ((location.state as { fromBook?: boolean } | null)?.fromBook) navigate(-1);
    else navigate(`/app/book/${slug}`, { replace: true });
  };

  if (missing) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <PageIsland back backFallback={`/app/book/${slug}`} icon="books" title={tx('title')} />
        <PageBody><PageEmpty icon="books" title={tx('notFoundTitle')} body={tx('notFoundBody')} action={<button type="button" data-kit-button="primary" onClick={toBook}>{tx('backToBook')}</button>} /></PageBody>
      </div>
    );
  }

  const pageStyle: CSSProperties = look ? { background: look.bg, color: look.ink } : {};
  const textStyle: CSSProperties = { fontFamily: FONTS[prefs.font], fontSize: prefs.size, lineHeight: 1.65 };
  const muted = look ? { color: look.muted } : undefined;
  const light = isLightChoice(themeChoice);
  // The theme's own paper: its tint in the sheet, never see-through.
  const paper: PaperLook = look
    ? { paper: look.bg, ink: look.ink, muted: look.muted, dark: prefs.look === 'night' }
    : light
      ? { paper: '#ffffff', ink: '#16161a', muted: 'rgba(22,22,26,.72)', dark: false }
      : { paper: 'color-mix(in srgb, var(--tint-accent) 9%, #17171b)', ink: '#ecebf0', muted: 'rgba(236,235,240,.66)', dark: true };
  const paperPrimary: CSSProperties = { background: paper.ink, color: paper.dark ? '#141416' : '#ffffff' };
  const mutedStyle: CSSProperties = paged ? { color: paper.muted } : muted ?? { color: 'rgb(161 161 170)' };
  const showTranslated = !!translated && !showOriginal;

  /** Letters [from, to) of a paragraph, with this reader's highlights in place. */
  const renderText = (chapterNo: number, i: number, text: string, from: number, to: number, plain = false) => {
    const marks = plain ? [] : highlights.filter((h) => h.chapterNo === chapterNo && h.para === i && h.end > from && h.start < to && h.end > h.start).sort((a, b) => a.start - b.start);
    if (!marks.length) return text.slice(from, to);
    const out: (string | ReactElement)[] = [];
    let at = from;
    for (const h of marks) {
      const s = Math.max(at, h.start);
      const e = Math.min(to, h.end);
      if (e <= s) continue;
      if (s > at) out.push(text.slice(at, s));
      out.push(
        <mark key={h.id} data-book-mark={h.color} onClick={() => setNoteFor({ h })} className={cn('cursor-pointer rounded-[3px]', !paged && 'px-[1px]')} style={{ background: markColors[h.color], color: 'inherit' }}>
          {text.slice(s, e)}
          {h.note && !paged ? <StickyNote className="ml-0.5 inline h-3 w-3 align-baseline opacity-70" /> : null}
          {h.note && paged ? <span className="relative inline-block w-0"><StickyNote className="absolute -top-3.5 left-0 h-2.5 w-2.5 opacity-70" /></span> : null}
        </mark>,
      );
      at = e;
    }
    if (at < to) out.push(text.slice(at, to));
    return out;
  };
  const renderPara = (text: string, i: number) => renderText(no, i, text, 0, text.length, showTranslated);

  const shareChapter = async () => {
    const url = `https://riftn.com/app/book/${slug}/${no}`;
    try { if (navigator.share) await navigator.share({ title: `${ch?.title} · ${book?.title}`, url }); else { await navigator.clipboard.writeText(url); toast.success(tx('linkCopied')); } } catch { /* closed */ }
  };
  const askRecap = () => (isAuthenticated ? setAskOpen({}) : needSignIn(tx('signInToAsk')));

  const lockCard = ({ book: b, chapter: c }: ChapterRead) => (
    <section className="mt-4 rounded-2xl p-4 text-center" style={onPaper ? PAPER_BOX : CHIP} data-book-locked data-keep-bento={onPaper ? '' : undefined}>
      <Lock className="mx-auto h-5 w-5" />
      <h2 className="mt-2 text-[17px] font-semibold">{tx('lockedTitle')}</h2>
      <p className="mt-1 text-[13px] leading-snug" style={mutedStyle}>
        {c.access === 'early' ? (b.mode === 'book' ? tx('lockedChapterSale') : c.freeAt ? tx('lockedEarly', { when: ahead(c.freeAt) }) : tx('lockedEarlyNoFree')) : tx('lockedBook')}
      </p>
      {c.access === 'early' ? (
        <button type="button" data-kit-button={onPaper ? undefined : 'primary'} className={cn('mt-3 !h-auto min-h-[42px] w-full !py-2 leading-tight', onPaper && PAPER_BTN)} style={onPaper ? paperPrimary : undefined} onClick={() => setUnlock({ book: b, chapterNo: c.no, chapterTitle: c.title, freeAt: c.freeAt })}>
          {tx('unlockChapter', { n: formatCount(c.price || b.earlyPrice) })}
        </button>
      ) : null}
      {b.bookPrice ? (
        <button type="button" data-kit-button={onPaper ? undefined : c.access === 'early' ? 'quiet' : 'primary'} className={cn('mt-2 !h-auto min-h-[42px] w-full !py-2 leading-tight', onPaper && PAPER_BTN)} style={onPaper ? (c.access === 'early' ? PAPER_BOX : paperPrimary) : undefined} onClick={() => setUnlock({ book: b, chapterNo: 0 })}>
          {tx('buyWhole', { n: formatCount(b.bookPrice) })}
        </button>
      ) : null}
    </section>
  );

  // A classic's writer has no account to pay, and nobody tips themselves.
  const canTip = !!book && !book.classic && book.author.address.toLowerCase() !== walletAddress?.toLowerCase();
  const openTip = () => setTipOpen(true);

  const endCard = (c: ChapterRead) => (
    <EndCard
      no={c.chapter.no}
      isLast={!c.next}
      title={c.book.title}
      nextTitle={c.next?.title}
      nextLocked={c.next?.access === 'early' || c.next?.access === 'locked'}
      muted={mutedStyle}
      paper={onPaper ? paperPrimary : undefined}
      flush={paged}
      onNext={() => c.next && goChapter(c.next.no)}
      onPrev={c.prev && !paged ? () => goChapter(c.prev!.no) : undefined}
      onBook={toBook}
      onAsk={askRecap}
      onShare={shareChapter}
      onTip={canTip ? openTip : undefined}
    />
  );

  const header = (
    <PageIsland
      back
      backFallback={`/app/book/${slug}`}
      onBack={toBook}
      icon="books"
      title={showTranslated ? `${tx('chapterShort', { n: no })} · ${LANGUAGE_NAMES[readerLang] || readerLang}` : tx('chapterShort', { n: no })}
      actions={
        <>
          {bookLang !== readerLang && ch && !ch.locked ? <IslandAction label={tx('translateTo')} onClick={translateChapter} active={showTranslated} disabled={translating}><Globe className="h-4 w-4" /></IslandAction> : null}
          {canTip ? <IslandAction label={tx('tipAuthor')} onClick={openTip}><Gift className="h-4 w-4" /></IslandAction> : null}
          <IslandAction label={tx('contents')} onClick={() => setContentsOpen(true)}><List className="h-4 w-4" /></IslandAction>
          <IslandAction label={tx('readingSettings')} onClick={() => setSettingsOpen(true)}><Type className="h-4 w-4" /></IslandAction>
        </>
      }
    />
  );

  return (
    <>
      <SEOHead
        title={book && ch ? `${ch.title} · ${book.title} | Riftn Books` : tx('metaTitle')}
        description={paras[0]?.slice(0, 160) || tx('metaDescription')}
        url={`https://riftn.com/app/book/${slug}/${no}`}
        image={BOOK_COVER_URL(slug, true, no)}
        jsonLd={book && ch ? { '@context': 'https://schema.org', '@type': 'Chapter', name: ch.title, position: no, isPartOf: { '@type': 'Book', name: book.title, url: `https://riftn.com/app/book/${slug}`, author: { '@type': 'Person', name: bookByline(book) } } } : undefined}
      />
      {paged ? createPortal(
        <div data-book-reader data-book-desk data-look={prefs.look} className="fixed inset-0 z-50 flex flex-col" style={{ background: light ? 'color-mix(in srgb, var(--tint-accent) 8%, #e9e7e2)' : 'radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--tint-accent) 13%, #17171a), color-mix(in srgb, var(--tint-accent) 5%, #0a0a0c))', ['--book-desk-ink' as string]: light ? '#16161a' : '#f2f2f4', paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="flex h-12 w-full shrink-0 items-center gap-1 px-2 lg:h-14 lg:px-4" data-book-bar>
            <DeskButton label={tx('backToBook')} onClick={toBook} back><ArrowLeft className="h-[18px] w-[18px]" /></DeskButton>
            <h1 className="min-w-0 flex-1 truncate px-1 text-[14px] font-semibold leading-tight" style={{ color: 'var(--book-desk-ink)' }}>
              {book?.title}{showTranslated ? ` · ${LANGUAGE_NAMES[readerLang] || readerLang}` : ''}
            </h1>
            {bookLang !== readerLang && ch && !ch.locked ? <DeskButton label={tx('translateTo')} onClick={translateChapter} active={showTranslated} disabled={translating}><Globe className="h-[18px] w-[18px]" /></DeskButton> : null}
            {canTip ? <DeskButton label={tx('tipAuthor')} onClick={openTip}><Gift className="h-[18px] w-[18px]" /></DeskButton> : null}
            <DeskButton label={tx('contents')} onClick={() => setContentsOpen(true)}><List className="h-[18px] w-[18px]" /></DeskButton>
            <DeskButton label={tx('readingSettings')} onClick={() => setSettingsOpen(true)}><Type className="h-[18px] w-[18px]" /></DeskButton>
          </div>
          <PagedBook
            key={slug}
            book={book || null}
            no={no}
            chapters={chapters}
            parasOf={parasOf}
            look={paper}
            font={FONTS[prefs.font]}
            size={prefs.size}
            rtl={isRtlBook(showTranslated ? readerLang : bookLang)}
            lang={showTranslated ? readerLang : bookLang}
            start={start}
            cover
            renderText={(n, i, text, from, to) => renderText(n, i, text, from, to, !!translations[n] && !showOriginal)}
            lockCard={lockCard}
            endCard={endCard}
            onPlace={savePlace}
            onChapter={goChapter}
            onNeed={(n) => fetchChapter(n, true)}
            held={settingsOpen || contentsOpen || !!noteFor || !!askOpen || !!quote || !!snippet || !!unlock || tipOpen}
          />
        </div>, overlayRoot()) : (
      <div className="mx-auto w-full max-w-[760px]" data-book-reader data-look={prefs.look}>
        {header}
        <PageBody className="px-0 pb-24 sm:px-3">
          <div className={cn('min-h-[70vh] px-5 py-6 [overflow-wrap:anywhere] sm:rounded-2xl sm:px-10', look && 'shadow-[0_8px_40px_rgba(0,0,0,.25)]')} style={pageStyle} data-keep-dark={prefs.look === 'night' ? '' : undefined}>
            {!data ? (
              <div className="space-y-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-4 animate-pulse rounded" style={{ ...CHIP, width: `${90 - (i % 3) * 12}%` }} />)}</div>
            ) : (
              <>
                <p className="text-[13px] font-semibold uppercase tracking-wide" style={muted ?? { color: 'rgb(161 161 170)' }}>{book?.title}</p>
                <h1 className="mt-1 text-[26px] font-bold leading-tight" style={{ fontFamily: SERIF, color: look?.ink }}>{ch?.title}</h1>
                <p className="mt-1 text-[13px]" style={muted ?? { color: 'rgb(161 161 170)' }}>{tx('readTime', { n: ch?.readMinutes || 1 })}</p>
                {translating ? <p className="mt-4 text-[13px]" style={muted}>{tx('translating')}</p> : null}
                {translated ? (
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[12px]" style={CHIP}>
                    <span className="flex min-w-0 items-center gap-1.5 truncate"><Globe className="h-3.5 w-3.5 shrink-0" />{tx('autoTranslated', { lang: langName })}</span>
                    <button type="button" className="shrink-0 font-semibold" onClick={() => setShowOriginal((s) => !s)}>{showOriginal ? tx('showTranslation') : tx('seeOriginal')}</button>
                  </div>
                ) : null}
                <div ref={articleRef} className={cn('relative mt-6', ch?.locked && 'max-h-[60vh] overflow-hidden')} style={textStyle} data-book-text>
                  {(showTranslated ? translated! : paras).map((p, i) => (
                    <p key={i} data-para={showTranslated ? undefined : i} className={cn('mb-[0.9em]', i > 0 && 'indent-[1.4em]')} style={{ color: look?.ink, fontFamily: FONTS[prefs.font] }}>
                      {renderPara(p, i)}
                    </p>
                  ))}
                  {ch?.locked ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40" style={{ background: `linear-gradient(180deg, transparent, ${look?.bg || 'hsl(var(--background))'})` }} /> : null}
                </div>
                {ch?.locked && data ? lockCard(data) : data ? endCard(data) : null}
              </>
            )}
          </div>
        </PageBody>
      </div>
      )}

      {picked ? (
        <div
          data-book-select-menu
          data-glass-menu
          className="fixed z-[90] flex max-w-[calc(100vw-16px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[13px] font-semibold text-white"
          style={{ left: picked.x, top: picked.y, transform: `translate(-50%, ${picked.below ? '0' : '-100%'})`, background: 'rgba(24,24,28,.92)', boxShadow: '0 8px 30px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.1)' }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {(Object.keys(SWATCH) as HighlightColor[]).map((c) => (
            <button key={c} type="button" aria-label={`${tx('highlight')} ${c}`} onClick={() => addHighlight(c)} className="h-7 w-7 rounded-full p-1"><span className="block h-5 w-5 rounded-full" style={{ background: SWATCH[c] }} /></button>
          ))}
          <span className="mx-1 h-5 w-px bg-white/15" />
          <MenuBtn icon={<StickyNote className="h-3.5 w-3.5" />} label={tx('note')} onClick={() => { if (!isAuthenticated) return needSignIn(tx('signInToHighlight')); setNoteFor({ pick: picked }); setPicked(null); }} />
          <MenuBtn icon={<MessageCircle className="h-3.5 w-3.5" />} label={tx('ask')} onClick={() => { if (!isAuthenticated) return needSignIn(tx('signInToAsk')); setAskOpen({ about: picked.text }); setPicked(null); }} />
          <MenuBtn icon={<Globe className="h-3.5 w-3.5" />} label={tx('translate')} onClick={() => translateSnippet(picked.text)} />
          <MenuBtn icon={<Quote className="h-3.5 w-3.5" />} label={tx('quote')} onClick={() => { setQuote(picked.text); setPicked(null); }} />
        </div>
      ) : null}

      <BooksSheet open={settingsOpen} onOpenChange={setSettingsOpen} title={tx('readingSettings')}>
        <div className="mb-4 grid grid-cols-2 gap-2">
          {(['pages', 'scroll'] as Turning[]).map((m) => (
            <button key={m} type="button" aria-pressed={prefs.mode === m} data-book-chip data-active={prefs.mode === m ? 'true' : undefined}
              onClick={() => { if (prefs.mode === m) return; const p = bookId ? readPlace(bookId) : null; restored.current = 0; setStart(p && p.no === no ? { no, pct: p.pct, para: p.para ?? -1, at: p.at ?? 0 } : null); setPrefs((v) => ({ ...v, mode: m })); }}
              className={cn('h-10 min-w-0 truncate rounded-[10px] px-2 text-[14px] font-semibold', prefs.mode === m ? 'bg-white text-black' : 'text-white')} style={prefs.mode === m ? undefined : CHIP}>
              {tx(m === 'pages' ? 'pageTurn' : 'scroll')}
            </button>
          ))}
        </div>
        <p className="text-[13px] font-semibold text-white">{tx('pageLook')}</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {(['paper', 'night', 'day', 'theme'] as Look[]).map((k) => {
            const l = LOOKS[k];
            return (
              <button key={k} type="button" onClick={() => setPrefs((p) => ({ ...p, look: k }))} className="flex flex-col items-center gap-1" aria-pressed={prefs.look === k}>
                <span className="w-full rounded-[12px] p-[3px] text-white" style={{ boxShadow: prefs.look === k ? '0 0 0 2px currentColor' : undefined }}>
                  <span className="flex h-11 w-full items-center justify-center rounded-[9px] text-[17px]" style={{ fontFamily: SERIF, background: l ? l.bg : 'linear-gradient(135deg, var(--tint-accent, #8b5cf6), rgba(255,255,255,.15))', color: l ? l.ink : '#fff', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>Aa</span>
                </span>
                <span className="text-[12px] text-zinc-300">{tx(k === 'night' ? 'lookNight' : k === 'paper' ? 'lookPaper' : k === 'day' ? 'lookDay' : 'lookTheme')}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="flex-1 text-[13px] text-zinc-300">{tx('textSize')}</span>
          <span className="text-[12px] text-zinc-400">A</span>
          <input type="range" min={15} max={26} value={prefs.size} onChange={(e) => setPrefs((p) => ({ ...p, size: Number(e.target.value) }))} className="w-36" aria-label={tx('textSize')} />
          <span className="text-[18px] text-zinc-200">A</span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="min-w-0 flex-1 text-[13px] text-zinc-300">{tx('font')}</span>
          <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
            {(['serif', 'sans', 'easy'] as FontKey[]).map((f) => (
              <button aria-pressed={prefs.font === f} key={f} type="button" onClick={() => setPrefs((p) => ({ ...p, font: f }))} data-book-chip data-active={prefs.font === f ? 'true' : undefined}
                className={cn('h-8 rounded-lg px-2.5 text-[13px] font-semibold', prefs.font === f ? 'bg-white text-black' : 'text-white')}
                style={prefs.font === f ? { fontFamily: FONTS[f] } : { ...CHIP, fontFamily: FONTS[f] }}>
                {tx(f === 'serif' ? 'fontSerif' : f === 'sans' ? 'fontSans' : 'fontEasy')}
              </button>
            ))}
          </div>
        </div>
        {book && isAuthenticated && highlights.length ? (
          <button type="button" data-kit-button="quiet" className="mt-5 !h-[42px] w-full" onClick={async () => {
            try {
              const all = await booksApi.highlights(book.id);
              await navigator.clipboard.writeText(highlightsMd(book, all.items));
              toast.success(tx('highlightsCopied'));
            } catch { toast.error(tx('errGeneric')); }
          }}>{tx('exportHighlights')}</button>
        ) : null}
      </BooksSheet>

      <BooksSheet open={contentsOpen} onOpenChange={setContentsOpen} title={tx('contents')} subtitle={book?.title}>
        <ol data-book-contents>
          {(contents || []).filter((c) => c.access !== 'scheduled' && c.status !== 'draft').map((c) => (
            <li key={c.no}>
              <button type="button" aria-current={c.no === no ? 'page' : undefined} onClick={() => { setContentsOpen(false); if (c.no !== no) goChapter(c.no); }}
                className="flex min-h-11 w-full items-center gap-3 border-b py-2 text-start" style={{ borderColor: 'var(--kit-hairline)' }}>
                <span className={cn('w-6 shrink-0 text-[13px] tabular-nums', c.no === no ? 'font-semibold text-white' : 'text-zinc-400')}>{c.no}</span>
                <span className={cn('min-w-0 flex-1 truncate text-[15px] text-white', c.no === no && 'font-semibold')} style={{ fontFamily: SERIF }}>{c.title}</span>
                {c.no === no ? <Check className="h-4 w-4 shrink-0 text-white" /> : c.access === 'early' || c.access === 'locked' ? <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" /> : null}
              </button>
            </li>
          ))}
          {!contents ? [0, 1, 2, 3, 4].map((i) => <li key={i} className="my-3 h-5 animate-pulse rounded" style={CHIP} />) : null}
        </ol>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" data-kit-button="quiet" className={cn(FIT_BUTTON, 'min-h-10')} onClick={() => { setContentsOpen(false); askRecap(); }}><MessageCircle className="h-4 w-4 shrink-0" />{tx('recapSoFar')}</button>
          <button type="button" data-kit-button="quiet" className={cn(FIT_BUTTON, 'min-h-10')} onClick={shareChapter}><Share2 className="h-4 w-4 shrink-0" />{tx('share')}</button>
        </div>
      </BooksSheet>

      {canTip && book ? <TipModalLazy open={tipOpen} onOpenChange={setTipOpen} creatorAddress={book.author.address} creatorName={authorName(book.author)} /> : null}

      <NoteSheet
        target={noteFor}
        onClose={() => setNoteFor(null)}
        onSaveNew={(note, pick) => { setNoteFor(null); addHighlight('yellow', pick, note); }}
        onUpdate={async (h, note) => {
          setNoteFor(null);
          try { const next = await booksApi.updateHighlight(h.id, { note }); setHighlights((l) => l.map((x) => (x.id === h.id ? { ...x, ...next } : x))); } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); }
        }}
        onRecolor={async (h, color) => {
          setHighlights((l) => l.map((x) => (x.id === h.id ? { ...x, color } : x)));
          booksApi.updateHighlight(h.id, { color }).catch(() => undefined);
        }}
        onDelete={async (h) => {
          setNoteFor(null);
          setHighlights((l) => l.filter((x) => x.id !== h.id));
          booksApi.deleteHighlight(h.id).catch(() => toast.error(tx('errGeneric')));
        }}
      />

      {book ? <AskSheet open={!!askOpen} about={askOpen?.about} bookId={book.id} bookTitle={book.title} author={bookByline(book)} chapterNo={no} language={readerLang} onClose={() => setAskOpen(null)} /> : null}

      <BooksSheet open={!!snippet} onOpenChange={(o) => { if (!o) setSnippet(null); }} title={tx('translate')}>
        {snippet ? (
          <>
            <p className="text-[16px] leading-relaxed text-white" style={{ fontFamily: SERIF }}>{snippet.out ?? tx('translating')}</p>
            <p className="mt-3 text-[13px] italic text-zinc-400">{snippet.text}</p>
            <p className="mt-2 text-[12px] text-zinc-500">{tx('autoTranslated', { lang: langName })}</p>
          </>
        ) : null}
      </BooksSheet>

      {book ? <QuoteSheet text={quote} book={book} slug={slug} no={no} onClose={() => setQuote(null)} /> : null}

      <UnlockSheet target={unlock} onClose={() => setUnlock(null)} onDone={() => { setUnlock(null); reload(); }} />
    </>
  );
}

function highlightsMd(book: ChapterRead['book'], items: Highlight[]): string {
  const lines = [`# ${book.title}`, '', bookByline(book), `https://riftn.com/app/book/${book.slug}`, ''];
  let last = 0;
  for (const h of [...items].sort((a, b) => a.chapterNo - b.chapterNo || a.para - b.para || a.start - b.start)) {
    if (h.chapterNo !== last) { lines.push('', `## Chapter ${h.chapterNo}`, ''); last = h.chapterNo; }
    lines.push(`> ${h.text.replace(/\n+/g, ' ')}`);
    if (h.note) lines.push('', h.note);
    lines.push('');
  }
  return lines.join('\n');
}

/** A button on the desk around the book: the desk's ink, no box. */
function DeskButton({ label, onClick, active, disabled, back, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; back?: boolean; children: ReactElement }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={active} data-swipe-back={back ? '' : undefined}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] transition-transform active:scale-[0.97] disabled:opacity-45 [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,currentColor_9%,transparent)]"
      style={{ color: 'var(--book-desk-ink)', background: active ? 'color-mix(in srgb, currentColor 16%, transparent)' : undefined }}>
      {children}
    </button>
  );
}

function MenuBtn({ icon, label, onClick }: { icon: ReactElement; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-8 items-center gap-1 rounded-lg px-2 [@media(hover:hover)]:hover:bg-white/10">
      {icon}<span>{label}</span>
    </button>
  );
}

function EndCard({ no, isLast, title, nextTitle, nextLocked, muted, paper, flush, onNext, onPrev, onBook, onAsk, onShare, onTip }: {
  no: number; isLast: boolean; title: string; nextTitle?: string; nextLocked: boolean; muted?: CSSProperties; paper?: CSSProperties; flush?: boolean;
  onNext: () => void; onPrev?: () => void; onBook: () => void; onAsk: () => void; onShare: () => void; onTip?: () => void;
}) {
  const tx = useBooksCopy();
  const quiet = paper ? { className: cn(PAPER_BTN, 'min-h-10 !text-[13px] leading-tight'), style: PAPER_BOX } : { 'data-kit-button': 'quiet', className: cn(FIT_BUTTON, 'min-h-10') };
  return (
    <section className={cn('text-center', !flush && 'mt-10 border-t pt-6')} style={{ borderColor: paper ? 'color-mix(in srgb, currentColor 18%, transparent)' : 'var(--kit-hairline)' }} data-book-endcard data-keep-bento={paper ? '' : undefined}>
      <p className="text-[13px] font-semibold uppercase tracking-wide" style={muted ?? { color: 'rgb(161 161 170)' }}>{isLast ? tx('theEnd') : tx('endOfChapter', { n: no })}</p>
      {isLast ? <p className="mt-1 text-[17px] font-semibold" style={{ fontFamily: SERIF }}>{tx('finishedBook', { title })}</p> : null}
      {!isLast ? (
        <button type="button" data-kit-button={paper ? undefined : 'primary'} className={cn('mt-4 !h-auto min-h-[42px] w-full min-w-0 !py-2', paper && PAPER_BTN)} style={paper} onClick={onNext}>
          {nextLocked ? <Lock className="h-4 w-4 shrink-0" /> : null}
          <span className="min-w-0 truncate">{tx('nextChapter')}{nextTitle ? ` · ${nextTitle}` : ''}</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </button>
      ) : null}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {onPrev ? <button type="button" {...quiet} onClick={onPrev}><ChevronLeft className="h-4 w-4 shrink-0" />{tx('prevChapter')}</button> : <button type="button" {...quiet} onClick={onBook}>{tx('backToBook')}</button>}
        <button type="button" {...quiet} onClick={onPrev ? onBook : onShare}>{onPrev ? tx('backToBook') : <><Share2 className="h-4 w-4 shrink-0" />{tx('share')}</>}</button>
        <button type="button" {...quiet} className={cn(quiet.className, !onPrev && !onTip && 'col-span-2')} onClick={onAsk}><MessageCircle className="h-4 w-4 shrink-0" />{tx('recapSoFar')}</button>
        {onPrev ? <button type="button" {...quiet} onClick={onShare}><Share2 className="h-4 w-4 shrink-0" />{tx('share')}</button> : null}
        {onTip ? <button type="button" {...quiet} className={cn(quiet.className, onPrev && 'col-span-2')} onClick={onTip}><Gift className="h-4 w-4 shrink-0" />{tx('tipAuthor')}</button> : null}
      </div>
    </section>
  );
}

function NoteSheet({ target, onClose, onSaveNew, onUpdate, onRecolor, onDelete }: {
  target: { h?: Highlight; pick?: Picked } | null;
  onClose: () => void;
  onSaveNew: (note: string, pick: Picked) => void;
  onUpdate: (h: Highlight, note: string) => void;
  onRecolor: (h: Highlight, c: HighlightColor) => void;
  onDelete: (h: Highlight) => void;
}) {
  const tx = useBooksCopy();
  const [note, setNote] = useState('');
  useEffect(() => { setNote(target?.h?.note || ''); }, [target]);
  const text = target?.h?.text || target?.pick?.text || '';
  return (
    <BooksSheet open={!!target} onOpenChange={(o) => { if (!o) onClose(); }} title={tx('note')}>
      <p className="text-[14px] italic leading-relaxed text-white" style={{ fontFamily: SERIF }}>
        <span className="box-decoration-clone rounded-[3px] px-0.5" style={{ background: `${SWATCH[target?.h?.color || 'yellow']}4d` }}>{text.slice(0, 400)}</span>
      </p>
      {target?.h ? (
        <div className="mt-3 flex gap-2">
          {(Object.keys(SWATCH) as HighlightColor[]).map((c) => (
            <button key={c} aria-pressed={target.h?.color === c} type="button" aria-label={c} onClick={() => target.h && onRecolor(target.h, c)} className="h-8 w-8 rounded-full" style={{ background: SWATCH[c], boxShadow: target.h?.color === c ? '0 0 0 2px #fff' : undefined }} />
          ))}
        </div>
      ) : null}
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder={tx('notePlaceholder')} className="mt-3 w-full rounded-xl bg-transparent p-3 text-[16px] text-white outline-none" style={CHIP} />
      <div className="mt-3 flex gap-2">
        {target?.h ? <button type="button" className="h-[42px] flex-1 rounded-[10px] bg-red-500/15 text-[14px] font-semibold text-red-400" onClick={() => target.h && onDelete(target.h)}>{tx('delete')}</button> : null}
        <button type="button" data-kit-button="primary" className="!h-[42px] flex-1" onClick={() => { if (target?.h) onUpdate(target.h, note.trim()); else if (target?.pick) onSaveNew(note.trim(), target.pick); }}>{tx('save')}</button>
      </div>
    </BooksSheet>
  );
}

interface AskMsg { role: 'user' | 'assistant'; content: string }

function AskSheet({ open, about, bookId, bookTitle, author, chapterNo, language, onClose }: {
  open: boolean; about?: string; bookId: string; bookTitle: string; author: string; chapterNo: number; language: string; onClose: () => void;
}) {
  const tx = useBooksCopy();
  const [msgs, setMsgs] = useState<AskMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const ctx = useRef<{ upTo: number; text: string } | null>(null);

  useEffect(() => { if (!open) { setMsgs([]); setInput(''); } }, [open]);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    const next = [...msgs, { role: 'user' as const, content: question }];
    setMsgs(next);
    setInput('');
    setBusy(true);
    try {
      if (!ctx.current || ctx.current.upTo !== chapterNo) {
        const c = await booksApi.assistantContext(bookId, chapterNo);
        ctx.current = { upTo: chapterNo, text: c.text };
      }
      const guard = `You are helping someone reading "${bookTitle}" by ${author}. They have read up to the end of chapter ${chapterNo}. Answer only from the text below. Never reveal or hint at anything that happens after chapter ${chapterNo}; if asked, say the book hasn't said yet. Keep it short.`;
      const { data, error } = await supabase.functions.invoke('general-ai-chat', {
        body: {
          messages: next.map((m, i) => ({ role: m.role, content: i === 0 ? `${guard}\n\n${m.content}` : m.content })),
          postContext: { type: 'text', title: `${bookTitle} (up to chapter ${chapterNo})`, author, caption: ctx.current.text },
          userLanguage: language,
          dehubToken: localStorage.getItem('dehub_token') || undefined,
        },
      });
      if (error) throw error;
      setMsgs((m) => [...m, { role: 'assistant', content: (data as { response?: string })?.response || tx('assistantFailed') }]);
    } catch {
      setMsgs((m) => [...m, { role: 'assistant', content: tx('assistantFailed') }]);
    } finally { setBusy(false); }
  };

  const nameLike = about && /^[A-Z][\p{L}'-]{1,24}$/u.test(about.trim()) ? about.trim() : null;
  const quick = [
    tx('recapSoFar'),
    ...(nameLike ? [tx('whoIs', { name: nameLike })] : []),
    ...(about && !nameLike ? [tx('explain', { text: about.length > 40 ? `${about.slice(0, 40)}…` : about })] : []),
  ];

  return (
    <BooksSheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={tx('assistantTitle', { n: chapterNo })} wide>
      <div className="space-y-2">
        {msgs.map((m, i) => (
          <div key={i} className={cn('max-w-[92%] whitespace-pre-line rounded-xl px-3 py-2 text-[14px] leading-relaxed', m.role === 'user' ? 'ml-auto bg-white text-black' : 'text-white')} style={m.role === 'user' ? undefined : CHIP}>{m.content}</div>
        ))}
        {busy ? <p className="text-[13px] text-zinc-400">{tx('thinking')}</p> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button key={q} type="button" onClick={() => send(about && q !== tx('recapSoFar') ? `${q}\n\n"${about}"` : q)} className="h-8 rounded-lg px-3 text-[13px] font-semibold text-white" style={CHIP}>{q}</button>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={tx('askPlaceholder')} className="h-11 min-w-0 flex-1 rounded-xl bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
        <button type="submit" data-kit-button="primary" disabled={busy || !input.trim()} className="!h-11 !px-4">{tx('ask')}</button>
      </form>
    </BooksSheet>
  );
}

function QuoteSheet({ text, book, slug, no, onClose }: { text: string | null; book: ChapterRead['book']; slug: string; no: number; onClose: () => void }) {
  const tx = useBooksCopy();
  const p = COVER_PALETTES[Math.abs(book.coverStyle || 0) % COVER_PALETTES.length];
  const url = `https://riftn.com/app/book/${slug}/${no}`;
  const body = text ? `“${text.slice(0, 500)}”\n\n${book.title} · ${bookByline(book)}\n${url}` : '';
  return (
    <BooksSheet open={!!text} onOpenChange={(o) => { if (!o) onClose(); }} title={tx('quoteCard')}>
      {text ? (
        <>
          <div className="rounded-2xl p-5" style={{ background: `linear-gradient(160deg, ${p.top}, ${p.bottom})`, color: p.ink }} data-keep-dark data-book-quote-card>
            <Quote className="h-6 w-6 opacity-70" />
            <p className="mt-2 text-[19px] leading-snug" style={{ fontFamily: SERIF }}>{text.slice(0, 280)}{text.length > 280 ? '…' : ''}</p>
            <div className="mt-4 flex items-center gap-3">
              <BookCover book={book} width={34} rounded={4} />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{book.title}</p>
                <p className="truncate text-[12px]" style={{ color: p.accent }}>{bookByline(book)} · riftn.com</p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" data-kit-button="quiet" className="!h-[42px] flex-1" onClick={async () => { try { await navigator.clipboard.writeText(body); toast.success(tx('quoteCopied')); } catch { toast.error(tx('errGeneric')); } }}>{tx('copy')}</button>
            <button type="button" data-kit-button="primary" className="!h-[42px] flex-1" onClick={async () => {
              try { if (navigator.share) await navigator.share({ text: body, url }); else { await navigator.clipboard.writeText(body); toast.success(tx('quoteCopied')); } } catch { /* closed */ }
            }}><Share2 className="h-4 w-4" />{tx('shareQuote')}</button>
          </div>
        </>
      ) : null}
    </BooksSheet>
  );
}
