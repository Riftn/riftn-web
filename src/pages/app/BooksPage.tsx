/**
 * /app/books (and /books): the Books shelf.
 *
 * Phones: the page pill (back, search, publish), chips (For you, My library,
 * Serials, Free classics), the book you're reading, Top this week and what
 * friends read. Computers (lg+): search and Publish on top, chips with
 * genres, the same shelf in the middle and the chosen book's details on the
 * right.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Plus, Search, Upload } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { booksApi, BOOK_COVER_URL, type Book, type BooksHome, type FeedChapter, type ShelfItem } from '@/lib/api/dehub/books';
import {
  BOOK_COLUMNS, BookChip, BookCover, PeopleStack, ProgressBar, RowButton, SERIF, bookByline, genreLabel, leftText, useAgo, useBookFonts, useBooksCopy,
} from '@/components/app/books/BookParts';
import { ChapterCard } from '@/components/app/books/ChapterCard';
import { LoadFailed } from '@/components/app/LoadFailed';

const PAGE_URL = 'https://riftn.com/app/books';
type Tab = 'foryou' | 'library' | 'serials' | 'classics';
const TABS: Tab[] = ['foryou', 'library', 'serials', 'classics'];
const HAIRLINE = { borderColor: 'var(--kit-hairline)' } as const;
const BAR = { background: 'var(--kit-chip-bg)' } as const;

function priceText(tx: ReturnType<typeof useBooksCopy>, b: Book): string {
  if (b.classic || b.mode === 'free') return b.classic ? tx('freeClassic') : tx('free');
  if (b.mode === 'book' && b.bookPrice) return tx('tokens', { n: formatCount(b.bookPrice) });
  return b.freeChapters > 0 ? tx('free') + ` · ${tx('chaptersCount', { count: b.freeChapters, n: b.freeChapters })}` : tx('tokens', { n: formatCount(b.earlyPrice) });
}

export default function BooksPage() {
  const tx = useBooksCopy();
  const ago = useAgo();
  useBookFonts();
  const navigate = useNavigate();
  const phone = useIsTabletOrMobile();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get('tab') as Tab) ? params.get('tab') : 'foryou') as Tab;
  const genre = params.get('genre') || '';
  const [home, setHome] = useState<BooksHome | null>(null);
  // Kept per shelf, so going back to one shows its books at once.
  const shelf = `${tab}:${genre}`;
  const [lists, setLists] = useState<Record<string, ShelfItem[]>>({});
  const list = lists[shelf] ?? null;
  const [feed, setFeed] = useState<FeedChapter[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shelfFailed, setShelfFailed] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [found, setFound] = useState<ShelfItem[] | null>(null);
  const [picked, setPicked] = useState<Book | null>(null);

  const setTab = (next: Tab, nextGenre = '') => {
    const p = new URLSearchParams();
    if (next !== 'foryou') p.set('tab', next);
    if (nextGenre) p.set('genre', nextGenre);
    setParams(p, { replace: true });
  };

  useEffect(() => {
    let live = true;
    setFailed(false);
    booksApi.home().then((h) => live && setHome(h)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [isAuthenticated, attempt]);

  // My library belongs to the person signed in.
  useEffect(() => { setLists({}); }, [isAuthenticated]);

  useEffect(() => {
    let live = true;
    if (tab === 'foryou' && !genre) return;
    const apiTab = tab === 'foryou' ? undefined : tab;
    setShelfFailed(false);
    booksApi.list({ tab: apiTab, genre: genre || undefined, limit: 48 }).then((r) => live && setLists((all) => ({ ...all, [shelf]: r.items }))).catch(() => live && setShelfFailed(true));
    if (tab === 'serials') booksApi.feed().then((r) => live && setFeed(r.items)).catch(() => live && setFeed([]));
    return () => { live = false; };
  }, [tab, genre, shelf, isAuthenticated, attempt]);

  useEffect(() => {
    const q = query.trim();
    setSearchFailed(false);
    if (q.length < 2) { setFound(null); return; }
    const t = window.setTimeout(() => {
      booksApi.list({ q, limit: 30 }).then((r) => setFound(r.items)).catch(() => { setFound([]); setSearchFailed(true); });
    }, 250);
    return () => window.clearTimeout(t);
  }, [query, attempt]);

  const openBook = useCallback((b: Book) => navigate(`/app/book/${b.slug}`), [navigate]);
  const sample = useCallback((b: Book) => navigate(`/app/book/${b.slug}/1`), [navigate]);
  const publish = () => (isAuthenticated ? navigate('/app/books/new') : openLoginModal({ intent: 'login', path: '/app/books/new' }));

  const current = home?.continue?.[0];

  const chips = (
    <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
      {TABS.map((id) => (
        <BookChip key={id} active={tab === id && !genre} onClick={() => setTab(id)}>
          {tx(id === 'foryou' ? 'tabForYou' : id === 'library' ? 'tabLibrary' : id === 'serials' ? 'tabSerials' : 'tabClassics')}
        </BookChip>
      ))}
      {!phone && (home?.genres || []).filter((g) => g !== 'classics').map((g) => (
        <BookChip key={g} active={genre === g} onClick={() => setTab('foryou', genre === g ? '' : g)}>{genreLabel(tx, g)}</BookChip>
      ))}
    </div>
  );

  // Signed out, or nothing started yet: the same hero offers the top book
  // ("Start reading"), so the shelf always opens on one big pick as in the
  // concept rather than a bare row of covers.
  const starter = !current ? (home?.top || []).find((b) => !b.classic) || home?.top?.[0] || null : null;
  const heroBook = current?.book || starter;
  const heroChapter = current?.progress?.chapterNo || 1;
  const sidePick = picked || heroBook || null;
  const hero = heroBook ? (
    <section data-books-hero className="mt-4">
      <p className="mb-2 text-[13px] font-semibold text-zinc-400">{current ? tx('continueReading') : tx('startReading')}</p>
      <div className="flex gap-4 lg:gap-5">
        <button type="button" data-item-menu={`/app/book/${heroBook.slug}`} onClick={() => openBook(heroBook)} className="shrink-0">
          <BookCover book={heroBook} width={phone ? 100 : 132} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <p className="line-clamp-2 text-[17px] font-semibold leading-snug text-white lg:text-[22px]">{heroBook.title}</p>
          <p className="mt-0.5 truncate text-[13px] text-zinc-400">
            {bookByline(heroBook)} · {current
              ? tx('chapterOf', { n: heroChapter, total: heroBook.chapterCount })
              : [tx('chaptersCount', { count: heroBook.chapterCount, n: formatCount(heroBook.chapterCount) }), heroBook.readers > 0 ? tx('readersCount', { count: heroBook.readers, n: formatCount(heroBook.readers) }) : ''].filter(Boolean).join(' · ')}
          </p>
          {current ? (
            <>
              <ProgressBar value={current.progress?.overall || 0} className="mt-3 max-w-[220px]" />
              <p className="mt-2 text-[12px] text-zinc-400">
                {tx('progressLine', { pct: Math.round((current.progress?.overall || 0) * 100), left: leftText(tx, current.progress?.leftMinutes || 0) })}
                {current.progress?.updatedAt ? ` · ${tx('syncedWhen', { when: ago(current.progress.updatedAt) })}` : ''}
              </p>
            </>
          ) : heroBook.description ? (
            <p className="mt-2 line-clamp-2 max-w-[440px] text-[12px] leading-relaxed text-zinc-400" style={{ fontFamily: SERIF }}>{heroBook.description}</p>
          ) : null}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              data-kit-button="primary"
              onClick={() => navigate(`/app/book/${heroBook.slug}/${heroChapter}`)}
              className="!h-9 !px-3.5 !text-[13px]"
            >
              <BookOpen className="mr-1.5 h-4 w-4" />{current ? (phone ? tx('read') : tx('keepReading')) : tx('read')}
            </button>
            {!current ? (
              <button type="button" data-kit-button="quiet" onClick={() => openBook(heroBook)} className="!h-9 !px-3.5 !text-[13px]">
                {tx('chapters')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  ) : null;

  const coverRow = (title: string, books: Book[], more?: () => void) => books.length ? (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[13px] font-semibold text-zinc-400">{title}</p>
        {more ? <button type="button" onClick={more} className="shrink-0 text-[13px] font-semibold text-white">{tx('seeAll')}</button> : null}
      </div>
      <FadeRow className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 pb-1">
        {books.map((b) => (
          <button
            key={b.id}
            type="button"
            data-item-menu={`/app/book/${b.slug}`} onClick={() => openBook(b)}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPicked(b); }}
            onFocus={() => setPicked(b)}
            className={cn('w-[84px] shrink-0 text-left lg:w-[92px]', !phone && sidePick?.id === b.id && 'opacity-100')}
          >
            <BookCover book={b} width={phone ? 84 : 92} />
            <p className="mt-2 line-clamp-2 min-h-[32px] text-[12px] font-semibold leading-4 text-white">{b.title}</p>
            <p className="truncate text-[11px] text-zinc-400">{priceText(tx, b)}</p>
          </button>
        ))}
      </FadeRow>
    </section>
  ) : null;

  const bookRow = (b: Book, sub: ReactNode, people?: ReactNode) => (
    <div key={b.id} role="button" tabIndex={0} data-item-menu={`/app/book/${b.slug}`} onClick={() => openBook(b)} onKeyDown={(e) => e.key === 'Enter' && openBook(b)}
      className="flex cursor-pointer items-center gap-3 border-b py-3 last:border-b-0 last:pb-0" style={HAIRLINE}>
      <BookCover book={b} width={44} rounded={6} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-white">{b.title}</p>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-[12px] text-zinc-400">{people}{sub}</p>
      </div>
      <RowButton onClick={() => sample(b)}>{tx('sample')}</RowButton>
    </div>
  );

  const friendsBlock = home ? (
    <section className="mt-5">
      <p className="mb-1 text-[13px] font-semibold text-zinc-400">{home.friends.length ? tx('friendsReading') : tx('tabClassics')}</p>
      {home.friends.length
        ? home.friends.map((f) => bookRow(
            f.book,
            f.readerCount > 1
              ? tx('friendsMore', { name: (f.readers[0]?.displayName || f.readers[0]?.username || '').split(' ')[0], n: f.readerCount - 1 })
              : tx('friendsOne', { name: f.readers[0]?.displayName || f.readers[0]?.username || '', n: f.chapterNo }),
            <PeopleStack people={f.readers} size={16} />,
          ))
        : home.classics.map((b) => bookRow(b, [bookByline(b), tx('chaptersCount', { count: b.chapterCount, n: b.chapterCount })].filter(Boolean).join(' · ')))}
    </section>
  ) : null;

  const listBlock = list === null && shelfFailed ? <LoadFailed icon="books" size="section" onRetry={retry} /> : list === null ? <RowsSkeleton /> : list.length ? (
    <div className="mt-2">
      {list.map(({ book: b, progress }) => bookRow(
        b,
        progress
          ? `${tx('chapterOf', { n: progress.chapterNo, total: b.chapterCount })} · ${Math.round(progress.overall * 100)}%`
          : `${bookByline(b)} · ${priceText(tx, b)}`,
      ))}
    </div>
  ) : tab === 'library' ? (
    <PageEmpty icon="books" title={tx('emptyLibraryTitle')} action={<button type="button" data-kit-button="primary" onClick={() => setTab('foryou')}>{tx('browseBooks')}</button>} />
  ) : (
    <PageEmpty icon="books" title={tx('emptyShelfTitle')} action={<button type="button" data-kit-button="primary" onClick={publish}>{tx('publish')}</button>} />
  );

  const body = failed && !home ? (
    <LoadFailed icon="books" size="section" onRetry={retry} />
  ) : found && searchFailed ? (
    <LoadFailed icon="books" size="section" onRetry={retry} />
  ) : found ? (
    <div className="mt-2">
      {found.length ? found.map(({ book: b }) => bookRow(b, `${bookByline(b)} · ${priceText(tx, b)}`)) : <PageEmpty icon="books" title={tx('nothingFound')} />}
    </div>
  ) : tab === 'foryou' && !genre ? (
    home ? (
      // One wrapper: the page body's theme rules reset the gap between its
      // direct children (System themes set it to 0), which glued every
      // section to the one above. Inside this box the sections keep theirs.
      <div data-books-shelf>
        {hero}
        {coverRow(tx('topThisWeek'), home.top.filter((b) => b.id !== starter?.id || home.top.length < 3), () => setTab('serials'))}
        {friendsBlock}
        {coverRow(tx('freshBooks'), home.fresh.filter((b) => !b.classic))}
      </div>
    ) : <ShelfSkeleton />
  ) : tab === 'serials' && (!feed || !list) ? (
    // New chapters sit above the list, so both land together.
    <ChaptersSkeleton />
  ) : tab === 'serials' ? (
    <div data-books-shelf>
      {feed?.length ? (
        <section className="-mx-3 mt-2">
          {feed.map((item) => <ChapterCard key={`${item.book.id}-${item.chapter.no}`} item={item} />)}
        </section>
      ) : null}
      {listBlock}
    </div>
  ) : listBlock;

  const side = !phone && sidePick ? <BookSidePanel book={sidePick} onOpen={openBook} onSample={sample} /> : null;

  return (
    <>
      <SEOHead
        title={tx('metaTitle')}
        description={tx('metaDescription')}
        url={PAGE_URL}
        image={home?.top?.[0] ? BOOK_COVER_URL(home.top[0].slug, true) : 'https://riftn.com/og/riftn-share.png'}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: tx('title'),
          url: PAGE_URL,
          description: tx('metaDescription'),
          mainEntity: { '@type': 'ItemList', itemListElement: (home?.top || []).slice(0, 10).map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `https://riftn.com/app/book/${b.slug}`, name: b.title })) },
        }}
      />
      <div className={BOOK_COLUMNS}>
        <div className="min-w-0">
          <PageIsland
            className={phone ? 'mx-auto max-w-2xl' : undefined}
            back
            backFallback="/app"
            icon="books"
            title={tx('title')}
            drawerOpen={searchOpen}
            actions={
              <>
                <IslandAction label={tx('search')} onClick={() => setSearchOpen((o) => !o)} active={searchOpen}><Search className="h-4 w-4" /></IslandAction>
                {phone ? <IslandAction label={tx('publish')} onClick={publish}><Plus className="h-4 w-4" /></IslandAction> : (
                  // Computers: the labelled button sits in the top bar beside
                  // search (as in the concept), never in the chip row where it
                  // covered the last chips.
                  <button type="button" data-kit-button="quiet" data-books-publish onClick={publish} className="ml-1 !h-9 shrink-0 !px-3 !text-[13px]">
                    <Upload className="mr-1.5 h-4 w-4" />{tx('publish')}
                  </button>
                )}
              </>
            }
          >
            {searchOpen ? (
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tx('search')}
                className="h-10 w-full rounded-xl bg-transparent px-3 text-[16px] text-white outline-none placeholder:text-zinc-500 lg:text-[14px]"
                style={{ background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}
              />
            ) : null}
          </PageIsland>
          <PageBody className={cn('px-3', phone && 'mx-auto max-w-2xl')}>
            {chips}
            {body}
          </PageBody>
        </div>
        {side ? <aside className="sticky top-4 hidden h-fit min-w-0 px-4 pt-3 lg:block">{side}</aside> : null}
      </div>
    </>
  );
}

function ShelfSkeleton() {
  return (
    <div className="mt-4 animate-pulse" aria-hidden>
      <div className="mb-3 h-3.5 w-24 rounded" style={BAR} />
      <div className="flex gap-4 lg:gap-5">
        <div className="h-[150px] w-[100px] rounded-lg lg:h-[198px] lg:w-[132px]" style={BAR} />
        <div className="flex flex-1 flex-col justify-center gap-2">
          <div className="h-4 w-2/3 rounded" style={BAR} />
          <div className="h-3 w-1/2 rounded" style={BAR} />
          <div className="mt-3 h-9 w-40 rounded-[10px]" style={BAR} />
        </div>
      </div>
      <div className="mb-3 mt-6 h-3.5 w-24 rounded" style={BAR} />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[126px] w-[84px] shrink-0 rounded-lg lg:h-[138px] lg:w-[92px]" style={BAR} />)}
      </div>
    </div>
  );
}

/** My library, Free classics and a genre: one line per book. */
function RowsSkeleton() {
  return (
    <div className="mt-2 animate-pulse" aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3 border-b py-3 last:border-b-0" style={HAIRLINE}>
          <div className="h-[66px] w-11 shrink-0 rounded-md" style={BAR} />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/5 rounded" style={BAR} />
            <div className="h-3 w-2/5 rounded" style={BAR} />
          </div>
          <div className="h-8 w-[68px] shrink-0 rounded-lg" style={BAR} />
        </div>
      ))}
    </div>
  );
}

/** Serials: new chapters, each with its writer, cover and first lines. */
function ChaptersSkeleton() {
  return (
    <div className="mt-2 animate-pulse" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="border-b py-3 last:border-b-0" style={HAIRLINE}>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 shrink-0 rounded-full" style={BAR} />
            <div className="flex-1 space-y-1.5"><div className="h-3 w-1/3 rounded" style={BAR} /><div className="h-2.5 w-1/2 rounded" style={BAR} /></div>
          </div>
          <div className="mt-3 flex gap-3">
            <div className="h-[87px] w-[58px] shrink-0 rounded-md" style={BAR} />
            <div className="flex-1 space-y-2.5 pt-1"><div className="h-2.5 w-3/5 rounded" style={BAR} /><div className="h-4 w-11/12 rounded" style={BAR} /><div className="h-2.5 w-2/5 rounded" style={BAR} /></div>
          </div>
          <div className="mt-4 space-y-2.5"><div className="h-3 w-full rounded" style={BAR} /><div className="h-3 w-11/12 rounded" style={BAR} /><div className="h-3 w-2/3 rounded" style={BAR} /></div>
        </div>
      ))}
    </div>
  );
}

function BookSidePanel({ book, onOpen, onSample }: { book: Book; onOpen: (b: Book) => void; onSample: (b: Book) => void }) {
  const tx = useBooksCopy();
  const rows: [string, string][] = [
    [tx('chapters'), formatCount(book.chapterCount)],
    [tx('freeToStart'), book.mode === 'free' || book.classic ? tx('free') : formatCount(book.freeChapters)],
  ];
  return (
    <div data-books-side data-page-bento className="rounded-2xl p-4" style={{ background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>
      <div className="flex gap-3">
        <BookCover book={book} width={72} />
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">{book.title}</p>
          <p className="mt-1 truncate text-[12px] text-zinc-400">{bookByline(book)} · {tx('chaptersCount', { count: book.chapterCount, n: book.chapterCount })}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {book.readers > 0 ? <span className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-white" style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>{tx('readersCount', { count: book.readers, n: formatCount(book.readers) })}</span> : null}
            {book.genres.slice(0, 2).map((g) => (
              <span key={g} className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-white" style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>{genreLabel(tx, g)}</span>
            ))}
          </div>
        </div>
      </div>
      <button type="button" data-kit-button="primary" onClick={() => onOpen(book)} className="mt-4 !h-10 w-full !text-[13px]">
        {book.mode === 'book' && book.bookPrice ? tx('buyWhole', { n: formatCount(book.bookPrice) }) : tx('startReading')}
      </button>
      <button type="button" data-kit-button="quiet" onClick={() => onSample(book)} className="mt-2 !h-10 w-full !text-[13px]">{tx('sample')}</button>
      <dl className="mt-3">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between border-b py-2.5 text-[12px]" style={HAIRLINE}>
            <dt className="text-zinc-400">{k}</dt>
            <dd className="font-semibold text-white">{v}</dd>
          </div>
        ))}
      </dl>
      {book.description ? <p className="mt-3 line-clamp-4 text-[12px] leading-relaxed text-zinc-400" style={{ fontFamily: SERIF }}>{book.description}</p> : null}
    </div>
  );
}
