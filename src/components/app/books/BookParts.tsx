/**
 * Shared pieces for Riftn Books: copy, drawn covers, the sheet, progress bar,
 * small avatars and time words. The same eight cover palettes are drawn by
 * the app (components/Books/BookCover.tsx) and the server's share cards.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { cn } from '@/lib/utils';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, deviceWidth, fitImage } from '@/lib/media-url';
import { BOOKS_COPY, type BooksCopyKey } from '@/lib/books-copy';
import type { Book, BookPerson } from '@/lib/api/dehub/books';

export function useBooksCopy() {
  const { t } = useTranslation();
  return (key: BooksCopyKey, opts?: Record<string, unknown>) =>
    t(`books.${key}`, { defaultValue: BOOKS_COPY[key], defaultValue_one: (BOOKS_COPY as Record<string, string>)[`${key}_one`], ...opts }) as string;
}
export type BooksTx = ReturnType<typeof useBooksCopy>;

export const COVER_PALETTES: readonly { top: string; bottom: string; ink: string; accent: string }[] = [
  { top: '#123f3c', bottom: '#0b2a28', ink: '#e9c46a', accent: '#f4d58d' },
  { top: '#5b2a86', bottom: '#d14d9b', ink: '#ffffff', accent: '#ffd6f0' },
  { top: '#f2a93b', bottom: '#c46b1a', ink: '#3b1f05', accent: '#5a300a' },
  { top: '#1ec8d6', bottom: '#0a3d62', ink: '#f2fbff', accent: '#bdf4ff' },
  { top: '#5a1010', bottom: '#240606', ink: '#f1e3d3', accent: '#d9a38c' },
  { top: '#2e4a2a', bottom: '#14240f', ink: '#e8e2c8', accent: '#c7d59f' },
  { top: '#1b1f3b', bottom: '#0a0c1c', ink: '#e6e8ff', accent: '#9fa8ff' },
  { top: '#efe3cf', bottom: '#d9c4a3', ink: '#3a2a1a', accent: '#7a4e2a' },
];

// Reserve the same space as RightSidebar even while the selected book loads.
export const BOOK_COLUMNS = 'mx-auto w-full max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]';

export const SERIF = "'Literata', 'Iowan Old Style', Georgia, serif";

/** Kit button in a grid cell: a long label wraps inside the button and the button grows, instead of spilling into its neighbour. */
export const FIT_BUTTON = '!h-auto min-h-9 min-w-0 !px-2 !py-1.5 !text-[13px] leading-tight text-center [overflow-wrap:anywhere]';

let fontsAsked = false;
/** Literata (reading) and OpenDyslexic, loaded the first time a book surface opens. */
export function useBookFonts() {
  useEffect(() => {
    if (fontsAsked || typeof document === 'undefined') return;
    fontsAsked = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;0,7..72,700;1,7..72,400&display=swap';
    document.head.appendChild(link);
  }, []);
}

export function authorName(p: BookPerson | null | undefined, fallback = ''): string {
  if (!p) return fallback;
  return p.displayName || (p.username ? `@${p.username}` : fallback);
}

export function bookByline(book: Book): string {
  return book.byline || authorName(book.author);
}

/**
 * A drawn cover (title set in Literata on one of eight palettes), or the
 * writer's own image. Sized by the parent: pass a width, the 2:3 shape follows.
 */
export function BookCover({ book, width, className, style, rounded = 8 }: {
  book: Pick<Book, 'title' | 'coverStyle' | 'coverUrl' | 'byline'> & { author?: BookPerson };
  width: number;
  className?: string;
  style?: CSSProperties;
  rounded?: number;
}) {
  const p = COVER_PALETTES[Math.abs(book.coverStyle || 0) % COVER_PALETTES.length];
  const height = Math.round(width * 1.5);
  const { main, sub, size: titleSize, subSize } = coverTitleLayout(book.title, width);
  const byline = (book.byline || authorName(book.author || null)).toUpperCase();
  return (
    <span
      data-book-cover
      aria-hidden
      className={cn('relative block shrink-0 overflow-hidden lg:text-start', className)}
      style={{ width, height, borderRadius: rounded, background: `linear-gradient(180deg, ${p.top}, ${p.bottom})`, ...style }}
    >
      {book.coverUrl ? (
        <img src={fitImage(book.coverUrl, width)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <span className="absolute inset-y-0 left-0" style={{ width: Math.max(3, width * 0.06), background: 'linear-gradient(90deg, rgba(0,0,0,.35), rgba(0,0,0,0))' }} />
          <span className="absolute left-[12%] right-[10%] top-[10%] block">
            <span
              className="line-clamp-5 block pb-[0.2em] font-bold"
              style={{ fontFamily: SERIF, color: p.ink, fontSize: titleSize, lineHeight: 1.05, letterSpacing: '-0.01em' }}
            >
              {main}
            </span>
            {sub && subSize ? (
              <span className="mt-[0.4em] line-clamp-3 block" style={{ fontFamily: SERIF, color: p.accent, fontSize: subSize, lineHeight: 1.15 }}>
                {sub}
              </span>
            ) : null}
          </span>
          {width >= 56 && byline ? (
            <span
              className="absolute bottom-[8%] left-[12%] right-[10%] truncate font-semibold"
              style={{ color: p.accent, fontSize: Math.max(6, Math.round(width * 0.055)), letterSpacing: '0.06em' }}
            >
              {byline}
            </span>
          ) : null}
        </>
      )}
    </span>
  );
}

/**
 * Title, subtitle and type sizes for a drawn cover. A long title such as
 * "The Bell of Alderbrook: A Tale of ..." keeps its main part big and moves
 * the part after the colon (or dash) into a small line under it, and the
 * size steps down until the whole main title fits in five lines, so a cover
 * never ends in "...". Shared idea with the app's BookCover.
 */
export function coverTitleLayout(title: string, width: number): { main: string; sub: string; size: number; subSize: number } {
  const clean = title.trim();
  const cut = clean.search(/\s*(?::|\s[-–—]\s)\s*/);
  const main = cut > 2 ? clean.slice(0, cut).trim() : clean;
  const sub = cut > 2 ? clean.slice(cut).replace(/^\s*(?::|[-–—])\s*/, '').trim() : '';
  const column = width * 0.78;
  const longest = main.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
  const floor = width < 56 ? 5 : 8;
  let size = Math.min(Math.round(width * 0.15), Math.floor(column / (Math.max(1, longest.length) * 0.6)));
  const lines = (s: number) => {
    const perLine = Math.max(1, Math.floor(column / (s * 0.55)));
    let n = 1; let used = 0;
    for (const word of main.split(/\s+/)) {
      const len = word.length + (used ? 1 : 0);
      if (used + len > perLine && used) { n += 1; used = word.length; } else used += len;
    }
    return n;
  };
  while (size > floor && lines(size) > (sub ? 4 : 5)) size -= 1;
  size = Math.max(floor, size);
  const subSize = width >= 80 && sub ? Math.max(7, Math.round(size * 0.5)) : 0;
  return { main, sub, size, subSize };
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, value || 0));
  return (
    <span data-book-progress className={cn('block h-[3px] w-full overflow-hidden rounded-full', className)} style={{ background: 'var(--kit-hairline)' }}>
      <span className="block h-full rounded-full bg-white" style={{ width: `${pct * 100}%` }} />
    </span>
  );
}

export function PersonDot({ person, size = 18, className }: { person: BookPerson; size?: number; className?: string }) {
  const letter = (person.displayName || person.username || '?').replace(/^@/, '').charAt(0).toUpperCase();
  const hue = parseInt(person.address.slice(2, 8) || '0', 16) % 360;
  // The API answers a stored path ("avatars/0x….jpg"), not a link. A picture
  // that will not load ends on the letter, never on an empty gap.
  const [failed, setFailed] = useState<string[]>([]);
  const src = person.avatar
    ? [buildAvatarUrl(person.address, person.avatar, deviceWidth(size)), buildAvatarCdnFallbackUrl(person.address, person.avatar)]
      .find((url): url is string => !!url && !failed.includes(url))
    : undefined;
  return src ? (
    <img src={src} alt="" onError={() => setFailed((list) => [...list, src])} className={cn('shrink-0 rounded-full object-cover', className)} style={{ width: size, height: size }} />
  ) : (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white', className)}
      style={{ width: size, height: size, background: `hsl(${hue} 62% 48%)`, fontSize: Math.round(size * 0.5) }}
    >
      {letter}
    </span>
  );
}

export function PeopleStack({ people, size = 18 }: { people: BookPerson[]; size?: number }) {
  return (
    <span className="flex shrink-0 items-center">
      {people.slice(0, 4).map((p, i) => (
        <PersonDot key={p.address} person={p} size={size} className={i ? '-ml-1.5 ring-2 ring-black' : 'ring-2 ring-black'} />
      ))}
    </span>
  );
}

/** "5 min ago", "2 h ago", "3 d ago". */
export function useAgo() {
  const tx = useBooksCopy();
  return (iso: string | null | undefined) => {
    if (!iso) return '';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
    if (mins < 1) return tx('justNow');
    if (mins < 60) return tx('minAgo', { n: mins });
    if (mins < 48 * 60) return tx('hoursAgo', { n: Math.round(mins / 60) });
    return tx('daysAgo', { n: Math.round(mins / 1440) });
  };
}

/** "today", "tomorrow", "in 3 days" for a time ahead. */
export function useAhead() {
  const tx = useBooksCopy();
  return (iso: string | null | undefined) => {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const days = Math.round((new Date(d.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 86_400_000);
    if (days <= 0) return tx('today');
    if (days === 1) return tx('tomorrow');
    return tx('inDays', { n: days });
  };
}

export function leftText(tx: BooksTx, minutes: number): string {
  if (minutes < 60) return tx('minLeft', { n: Math.max(1, minutes) });
  return tx('hoursLeft', { h: Math.floor(minutes / 60), m: minutes % 60 });
}

export function genreLabel(tx: BooksTx, g: string): string {
  const key = `genre_${g}` as BooksCopyKey;
  return key in BOOKS_COPY ? tx(key) : g;
}

/** Bottom sheet on phones, dialog on computers. */
export function BooksSheet({ open, onOpenChange, title, subtitle, children, wide }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const phone = useIsTabletOrMobile();
  if (phone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent column glass data-books-sheet>
          <DrawerHeader className="px-4 pb-2 text-left">
            <DrawerTitle className="truncate text-[17px] font-semibold text-white">{title}</DrawerTitle>
            {subtitle ? <p className="mt-1 text-[13px] leading-snug text-zinc-400">{subtitle}</p> : null}
          </DrawerHeader>
          <div className="max-h-[72dvh] overflow-y-auto px-4 pb-6">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-books-sheet className={wide ? 'max-w-[560px]' : 'max-w-[440px]'}>
        <DialogHeader>
          <DialogTitle className="truncate text-[17px] font-semibold text-white">{title}</DialogTitle>
          {subtitle ? <p className="mt-1 text-[13px] leading-snug text-zinc-400">{subtitle}</p> : null}
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

/** A filter chip. Selected = solid key (white on dark, ink on light, accent on canvas themes). */
export function BookChip({ active, children, onClick, className }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-book-chip
      data-active={active ? 'true' : undefined}
      aria-pressed={!!active}
      className={cn(
        'h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-transform active:scale-[0.97]',
        active ? 'bg-white text-black' : 'text-white',
        className,
      )}
      style={active ? undefined : { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}
    >
      {children}
    </button>
  );
}

/** Small row button used on book rows ("Sample", "Unlock"). */
export function RowButton({ children, onClick, solid, className }: { children: ReactNode; onClick?: () => void; solid?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      data-book-rowbutton
      className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-transform active:scale-[0.97]', solid ? 'bg-white text-black' : 'text-white', className)}
      style={solid ? undefined : { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}
    >
      {children}
    </button>
  );
}
