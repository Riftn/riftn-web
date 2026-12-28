/**
 * /app/book/<slug>: one book. Cover, how to read it (free start, early
 * access, whole book), the chapter list, fractions and badge perks, and for
 * the writer: add a chapter, edit, publish and earnings.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Bell, BellRing, Check, Download, Lock, Pencil, Plus, Share2, Trash2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { booksApi, bookErrorText, BOOK_COVER_URL, type BookDetail, type BookStats, type ChapterRow } from '@/lib/api/dehub/books';
import {
  BOOK_COLUMNS, BookCover, BooksSheet, FIT_BUTTON, PeopleStack, PersonDot, ProgressBar, RowButton, SERIF, authorName, bookByline, genreLabel, useAhead, useBookFonts, useBooksCopy,
} from '@/components/app/books/BookParts';
import { UnlockSheet, type UnlockTarget } from '@/components/app/books/UnlockSheet';

const HAIRLINE = { borderColor: 'var(--kit-hairline)' } as const;
const BAR = { background: 'var(--kit-chip-bg)' } as const;
const CHIP = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;

function daysUntil(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

export default function BookPage() {
  const { slug = '' } = useParams();
  const tx = useBooksCopy();
  const ahead = useAhead();
  useBookFonts();
  const navigate = useNavigate();
  const phone = useIsTabletOrMobile();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [data, setData] = useState<BookDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [unlock, setUnlock] = useState<UnlockTarget | null>(null);
  const [adding, setAdding] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stats, setStats] = useState<BookStats | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await booksApi.detail(slug);
      setData(d);
      setMissing(false);
      if (d.viewer.isAuthor) booksApi.stats(d.book.id).then(setStats).catch(() => undefined);
    } catch (err) {
      if ((err as { httpStatus?: number })?.httpStatus === 404) setMissing(true);
      else toast.error(tx('errGeneric'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => { setData(null); load(); }, [load]);

  const book = data?.book;
  const url = `https://riftn.com/app/book/${slug}`;
  const readChapter = (no: number) => navigate(`/app/book/${slug}/${no}`, { state: { fromBook: true } });

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: book?.title, url });
      else { await navigator.clipboard.writeText(url); toast.success(tx('linkCopied')); }
    } catch { /* closed */ }
  };

  const follow = async () => {
    if (!book) return;
    if (!isAuthenticated) { openLoginModal({ intent: 'login', path: `/app/book/${slug}` }); return; }
    const next = !data?.inLibrary;
    setData((d) => (d ? { ...d, inLibrary: next } : d));
    try {
      if (next) await booksApi.progress(book.id, data?.progress?.chapterNo || 0, (data?.progress?.pct || 0) * 100, true);
      else await booksApi.leaveLibrary(book.id);
    } catch (err) {
      setData((d) => (d ? { ...d, inLibrary: !next } : d));
      toast.error(bookErrorText(err) || tx('errGeneric'));
    }
  };

  const publishNow = async () => {
    if (!book) return;
    try {
      await booksApi.update(book.id, { status: 'published' });
      toast.success(tx('publishedToast'));
      load();
    } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); }
  };

  const removeBook = async () => {
    if (!book) return;
    try {
      await booksApi.remove(book.id);
      toast.success(tx('deleted'));
      navigate('/app/books', { replace: true });
    } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); }
  };

  const nextUp = useMemo(() => {
    if (!data) return 1;
    if (data.progress?.chapterNo) return data.progress.chapterNo;
    return data.chapters[0]?.no || 1;
  }, [data]);

  if (missing) {
    return (
      <div className={BOOK_COLUMNS}>
        <div className="min-w-0">
          <PageIsland back backFallback="/app/books" icon="books" title={tx('title')} />
          <PageBody><PageEmpty icon="books" title={tx('notFoundTitle')} body={tx('notFoundBody')} action={<button type="button" data-kit-button="primary" onClick={() => navigate('/app/books')}>{tx('browseBooks')}</button>} /></PageBody>
        </div>
      </div>
    );
  }

  const v = data?.viewer;
  const owned = !!(v?.wholeBook || v?.isAuthor);
  const scheduled = data?.chapters.filter((c) => c.access === 'scheduled') || [];
  const nextRelease = data?.nextRelease;
  const nextNo = scheduled[0]?.no || (data ? (data.chapters[data.chapters.length - 1]?.no || 0) + 1 : 0);

  const chapterRight = (c: ChapterRow) => {
    const p = data?.progress;
    if (c.access === 'early' && book) {
      return (
        <RowButton onClick={() => setUnlock({ book, chapterNo: c.no, chapterTitle: c.title, freeAt: c.freeAt })}>
          <Lock className="h-3.5 w-3.5" />{formatCount(book.earlyPrice)}
        </RowButton>
      );
    }
    if (c.access === 'locked') return <Lock className="h-4 w-4 text-zinc-500" aria-label={tx('locked')} />;
    if (c.access === 'scheduled') return <span className="line-clamp-2 break-words text-[12px] text-zinc-500">{ahead(c.releasedAt)}</span>;
    if (p && c.no < (p.furthest || 0)) return <Check className="h-4 w-4 text-zinc-400" aria-label={tx('finished')} />;
    if (p && c.no === p.chapterNo && p.pct > 0) return <ProgressBar value={p.pct} className="w-14" />;
    return <span className="text-[12px] text-zinc-500">{tx('minLeft', { n: c.readMinutes })}</span>;
  };

  const chapterSub = (c: ChapterRow) => {
    if (c.access === 'early') {
      if (book?.mode === 'book') return tx('chapterForSale');
      const d = daysUntil(c.freeAt);
      return `${tx('earlyAccess')}${c.freeAt ? ` · ${d <= 0 ? tx('freeSoon') : d === 1 ? tx('freeTomorrow') : tx('freeInDays', { n: d })}` : ''}`;
    }
    if (c.access === 'locked') return tx('locked');
    if (c.access === 'scheduled') return tx('comingWhen', { when: ahead(c.releasedAt) });
    if (c.status === 'draft') return tx('draft');
    if (c.access === 'free') return tx('free');
    return tx('readTime', { n: c.readMinutes });
  };

  const header = book ? (
    <div className={cn('flex gap-4', phone ? 'flex-col items-center text-center' : 'items-start')}>
      <BookCover book={book} width={phone ? 132 : 150} rounded={8} className="shadow-[0_12px_32px_rgba(0,0,0,.35)]" />
      <div className="min-w-0 flex-1">
        <h1 className="text-[24px] font-bold leading-tight text-white" style={{ fontFamily: SERIF }}>{book.title}</h1>
        <button type="button" onClick={() => book.author.username && navigate(`/${book.author.username}`)} className="mt-1 inline-flex max-w-full items-center gap-1.5 text-start text-[14px] text-zinc-300">
          {!book.classic ? <PersonDot person={book.author} size={18} /> : null}
          {tx('by', { name: bookByline(book) })}
        </button>
        <p className="mt-1 text-[13px] text-zinc-400">
          {[
            book.genres[0] ? genreLabel(tx, book.genres[0]) : null,
            book.mode === 'serial' ? tx('serialTag') : null,
            tx('chaptersCount', { count: book.chapterCount, n: book.chapterCount }),
            book.readers ? tx('readersCount', { count: book.readers, n: formatCount(book.readers) }) : null,
            book.mode === 'serial' && book.schedule ? tx('newEvery', { schedule: book.schedule }) : null,
          ].filter(Boolean).join(' · ')}
        </p>
        <div className={cn('mt-2 flex flex-wrap gap-1.5', phone && 'justify-center')}>
          {book.classic ? <span className="rounded-md px-2 py-0.5 text-[12px] font-semibold text-white" style={CHIP}>{tx('freeClassic')}</span> : null}
          {book.genres.slice(1, 4).map((g) => <span key={g} className="rounded-md px-2 py-0.5 text-[12px] text-zinc-300" style={CHIP}>{genreLabel(tx, g)}</span>)}
          {book.aiWritten ? <span className="rounded-md px-2 py-0.5 text-[12px] text-zinc-300" style={CHIP}>{tx('aiWritten')}</span> : null}
          {book.ageRating !== 'all' ? <span className="rounded-md px-2 py-0.5 text-[12px] text-zinc-300" style={CHIP}>{tx(`age_${book.ageRating}` as 'age_teen')}</span> : null}
          {book.status === 'draft' ? <span className="rounded-md px-2 py-0.5 text-[12px] font-semibold text-white" style={CHIP}>{tx('draft')}</span> : null}
        </div>
        <div className={cn('mt-4 flex flex-col gap-2', !phone && 'max-w-[360px]')}>
          <button type="button" data-kit-button="primary" className="!h-[42px] w-full" onClick={() => readChapter(nextUp)} disabled={!data?.chapters.length}>
            {data?.progress?.chapterNo ? tx('continueChapter', { n: data.progress.chapterNo }) : book.freeChapters > 0 || book.mode === 'free' ? tx('startFree') : tx('startReading')}
          </button>
          {!v?.isAuthor ? (
            <button type="button" data-kit-button="quiet" className="!h-auto min-h-[42px] w-full !py-2 leading-tight" onClick={follow}>
              {data?.inLibrary ? <BellRing className="h-4 w-4 shrink-0" /> : <Bell className="h-4 w-4 shrink-0" />}
              {data?.inLibrary ? (book.mode === 'serial' ? tx('gettingChapters') : tx('inLibrary')) : book.mode === 'serial' ? tx('getNewChapters') : tx('addToLibrary')}
            </button>
          ) : null}
          {book.bookPrice && book.mode !== 'free' && !owned ? (
            <button type="button" data-kit-button="quiet" className="!h-[42px] w-full" onClick={() => setUnlock({ book, chapterNo: 0 })}>
              {tx('buyWhole', { n: formatCount(book.bookPrice) })}
            </button>
          ) : v?.wholeBook && !v.isAuthor ? <p className="text-[13px] text-zinc-400">{tx('ownBook')}</p> : null}
        </div>
      </div>
    </div>
  ) : (
    <div className={cn('flex animate-pulse gap-4', phone && 'flex-col items-center')} aria-hidden>
      <div className={cn('shrink-0 rounded-lg', phone ? 'h-[198px] w-[132px]' : 'h-[225px] w-[150px]')} style={BAR} />
      <div className={cn('flex flex-col', phone ? 'w-full items-center' : 'flex-1')}>
        <div className="h-6 w-3/5 rounded" style={BAR} />
        <div className="mt-3 h-3.5 w-1/3 rounded" style={BAR} />
        <div className="mt-2.5 h-3 w-1/2 rounded" style={BAR} />
        <div className={cn('mt-5 flex w-full flex-col gap-2', !phone && 'max-w-[360px]')}>
          <div className="h-[42px] rounded-[10px]" style={BAR} />
          <div className="h-[42px] rounded-[10px]" style={BAR} />
        </div>
        {phone ? (
          <div className="mt-6 w-full space-y-2.5">
            <div className="h-3 w-full rounded" style={BAR} /><div className="h-3 w-11/12 rounded" style={BAR} /><div className="h-3 w-2/3 rounded" style={BAR} />
          </div>
        ) : null}
      </div>
    </div>
  );

  const download = async () => {
    if (!book || downloading) return;
    setDownloading(true);
    try {
      const file = await booksApi.epub(book.id);
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))], { type: 'application/epub+zip' }));
      const a = document.createElement('a');
      a.href = url; a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); } finally { setDownloading(false); }
  };

  const authorTools = v?.isAuthor && book ? (
    <section className="mt-5 rounded-xl p-3" style={CHIP} data-book-author-tools>
      <p className="text-[12px] font-semibold text-zinc-400">{tx('yourBook')}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button type="button" data-kit-button="primary" className={FIT_BUTTON} onClick={() => setAdding(true)}><Plus className="h-4 w-4 shrink-0" />{tx('addChapter')}</button>
        <button type="button" data-kit-button="quiet" className={FIT_BUTTON} onClick={() => navigate(`/app/books/new?edit=${book.slug}`)}><Pencil className="h-4 w-4 shrink-0" />{tx('editBook')}</button>
        {book.status !== 'published' ? <button type="button" data-kit-button="quiet" className={FIT_BUTTON} onClick={publishNow}>{tx('publishNow')}</button> : null}
        <button type="button" data-kit-button="quiet" className={FIT_BUTTON} disabled={downloading || !book.chapterCount} onClick={download}><Download className="h-4 w-4 shrink-0" />{tx('downloadFile')}</button>
        <button type="button" data-kit-button="quiet" className={FIT_BUTTON} onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4 shrink-0" />{tx('delete')}</button>
      </div>
    </section>
  ) : null;

  const chapters = data ? (
    <section className="mt-6">
      <div className="flex items-baseline justify-between gap-3 border-b pb-2" style={HAIRLINE}>
        <h2 className="text-[17px] font-semibold text-white">{tx('chapters')}</h2>
        {book?.mode === 'serial' && nextRelease ? <span className="truncate text-[13px] text-zinc-400">{tx('nextRelease', { n: nextNo, when: ahead(nextRelease) })}</span> : null}
      </div>
      <ul>
        {data.chapters.map((c) => {
          const current = data.progress?.chapterNo === c.no;
          const canOpen = c.access === 'free' || c.access === 'open' || v?.isAuthor;
          return (
            <li key={c.no}>
              <button
                type="button"
                onClick={() => (canOpen || c.access === 'early' || c.access === 'locked' ? readChapter(c.no) : undefined)}
                className="flex w-full items-center gap-3 border-b py-3 text-start [@media(hover:hover)]:hover:bg-white/[0.03]"
                style={HAIRLINE}
                data-book-chapter-row
              >
                <span className={cn('w-6 shrink-0 text-start text-[13px] font-semibold tabular-nums', current ? 'text-white' : 'text-zinc-500')}>{c.no}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[15px]', c.access === 'scheduled' ? 'text-zinc-500' : 'text-white')}>{c.title}</span>
                  <span className="block truncate text-[12px] text-zinc-400">{chapterSub(c)}</span>
                </span>
                <span className={cn('flex shrink-0 items-center', c.access === 'scheduled' && 'max-w-[33%]')}>{chapterRight(c)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;

  const side = data && book ? (
    <div className="flex flex-col gap-3">
      {data.fractions ? (
        <section className="rounded-2xl p-3" style={CHIP} data-book-fractions>
          <h3 className="text-[15px] font-semibold text-white">{tx('ownPiece')}</h3>
          <p className="mt-1 text-[13px] leading-snug text-zinc-400">{tx('ownPieceBody', { supply: formatCount(data.fractions.supply) })}</p>
          <p className="mt-2 text-[13px] text-zinc-300">{formatCount(data.fractions.holders)} {tx('holders')}{book.holdersFree ? ` · ${tx('holdersRead')}` : ''}</p>
          <button type="button" data-kit-button="primary" className="mt-3 !h-9 w-full !text-[13px]" onClick={() => navigate(`/app/post/${data.fractions?.postId}`)}>{tx('buyFraction')}</button>
        </section>
      ) : null}
      {!book.classic && book.mode !== 'free' ? (
        <section className="rounded-2xl p-3" style={CHIP} data-book-perks>
          <h3 className="text-[15px] font-semibold text-white">{tx('badgePerks')}</h3>
          <div className="mt-2 space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-2"><span className="text-zinc-400">{tx('anyBadge')}</span><span className="text-white">{book.badgeFree ? tx('earlyFree') : '-'}</span></div>
            <div className="flex justify-between gap-2"><span className="text-zinc-400">{tx('holdersPerk')}</span><span className="text-white">{book.holdersFree ? tx('wholeBookFree') : '-'}</span></div>
          </div>
        </section>
      ) : null}
      {data.topReaders.length ? (
        <section className="rounded-2xl p-3" style={CHIP}>
          <h3 className="text-[15px] font-semibold text-white">{tx('topReaders')}</h3>
          <div className="mt-2 flex items-center gap-2"><PeopleStack people={data.topReaders.slice(0, 6)} size={24} /><span className="truncate text-[13px] text-zinc-400">{authorName(data.topReaders[0])}</span></div>
        </section>
      ) : null}
    </div>
  ) : null;

  return (
    <>
      <SEOHead
        title={book ? `${book.title} · ${bookByline(book)} | Riftn Books` : tx('metaTitle')}
        description={book ? (book.description || tx('metaDescription')).slice(0, 160) : tx('metaDescription')}
        url={url}
        image={BOOK_COVER_URL(slug, true)}
        jsonLd={book ? {
          '@context': 'https://schema.org',
          '@type': 'Book',
          name: book.title,
          url,
          author: { '@type': 'Person', name: bookByline(book) },
          inLanguage: book.language || 'en',
          genre: book.genres,
          numberOfPages: undefined,
          description: book.description,
          image: BOOK_COVER_URL(slug),
          isAccessibleForFree: book.mode === 'free' || book.classic,
        } : undefined}
      />
      <div className={BOOK_COLUMNS}>
        <div className="min-w-0">
          <PageIsland
            back
            backFallback="/app/books"
            icon="books"
            title={book?.title || tx('title')}
            actions={<IslandAction label={tx('share')} onClick={share}><Share2 className="h-4 w-4" /></IslandAction>}
          />
          <PageBody className="px-3 pb-16">
            {/* One wrapper so System themes' reset of the body's child gaps
                doesn't glue the description, perks and chapters together. */}
            <div data-books-body className="[overflow-wrap:anywhere]">
            <div className="pt-2">{header}</div>
            {book?.description ? <p className="mt-5 whitespace-pre-line text-[15px] leading-relaxed text-zinc-300">{book.description}</p> : null}
            {authorTools}
            {v?.isAuthor && stats ? <BookEarnings stats={stats} /> : null}
            {phone ? <div className="mt-5">{side}</div> : null}
            {chapters}
            </div>
          </PageBody>
        </div>
        {!phone && side ? <aside className="sticky top-4 hidden h-fit min-w-0 px-4 pt-3 lg:block">{side}</aside> : null}
      </div>
      <UnlockSheet target={unlock} onClose={() => setUnlock(null)} onDone={(t) => { setUnlock(null); load(); if (t.chapterNo) readChapter(t.chapterNo); }} />
      {book ? <AddChapterSheet open={adding} bookId={book.id} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); load(); }} /> : null}
      <BooksSheet open={confirmDelete} onOpenChange={setConfirmDelete} title={tx('deleteBook')} subtitle={tx('deleteBookBody')}>
        <div className="mt-2 flex gap-2">
          <button type="button" data-kit-button="quiet" className="!h-[42px] min-w-0 flex-1" onClick={() => setConfirmDelete(false)}>{tx('cancel')}</button>
          <button type="button" className="h-[42px] min-w-0 flex-1 rounded-[10px] bg-red-500/15 text-[14px] font-semibold text-red-400" onClick={removeBook}>{tx('delete')}</button>
        </div>
      </BooksSheet>
    </>
  );
}

function AddChapterSheet({ open, bookId, onClose, onAdded }: { open: boolean; bookId: string; onClose: () => void; onAdded: () => void }) {
  const tx = useBooksCopy();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await booksApi.addChapter(bookId, { title: title.trim(), body, releasedAt: when ? new Date(when).toISOString() : undefined });
      toast.success(tx('chapterAdded'));
      setTitle(''); setBody(''); setWhen('');
      onAdded();
    } catch (err) { toast.error(bookErrorText(err) || tx('errGeneric')); } finally { setBusy(false); }
  };
  return (
    <BooksSheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={tx('addChapter')} subtitle={tx('addChapterBody')} wide>
      <label className="block text-[13px] text-zinc-400">{tx('chapterTitle')}
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 h-11 w-full rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
      </label>
      <label className="mt-3 block text-[13px] text-zinc-400">{tx('chapterText')}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="mt-1 w-full rounded-[10px] bg-transparent p-3 text-[16px] leading-relaxed text-white outline-none" style={{ ...CHIP, fontFamily: SERIF }} />
      </label>
      <label className="mt-3 block text-[13px] text-zinc-400">{tx('releaseAt')}
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="mt-1 h-11 w-full rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
      </label>
      <button type="button" data-kit-button="primary" disabled={busy || !body.trim()} onClick={save} className="mt-4 !h-[42px] w-full">{when ? tx('save') : tx('publishNow')}</button>
    </BooksSheet>
  );
}

export function BookEarnings({ stats }: { stats: BookStats }) {
  const tx = useBooksCopy();
  const max = Math.max(1, ...stats.days);
  const first = stats.perChapter[0]?.readers || 0;
  const dropPct = stats.dropAt && first ? Math.round((stats.dropAt.lost / first) * 100) : 0;
  return (
    <section className="mt-5 rounded-xl p-3" style={CHIP} data-book-earnings>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="min-w-0 text-[15px] font-semibold text-white">{tx('earningsTitle')}</h2>
        <span className="min-w-0 truncate text-[12px] text-zinc-400">{tx('last30')}</span>
      </div>
      <p className="mt-1 text-[26px] font-bold tabular-nums text-white">{tx('tokens', { n: stats.month.toLocaleString() })}</p>
      <p className="text-[12px] text-zinc-400">{tx('earnedLine')}</p>
      <div className="mt-3 flex h-14 items-end gap-1" aria-hidden>
        {stats.days.map((d, i) => <span key={i} className="flex-1 rounded-sm bg-white/70" style={{ height: `${Math.max(4, (d / max) * 100)}%`, opacity: d ? 1 : 0.25 }} />)}
      </div>
      <div className="mt-3 space-y-1.5 text-[13px]">
        <div className="flex justify-between gap-2"><span className="text-zinc-400">{tx('chapterUnlocks')} · {formatCount(stats.chapterUnlocks.count)}</span><span className="tabular-nums text-white">{stats.chapterUnlocks.tokens.toLocaleString()}</span></div>
        <div className="flex justify-between gap-2"><span className="text-zinc-400">{tx('bookSales')} · {formatCount(stats.bookSales.count)}</span><span className="tabular-nums text-white">{stats.bookSales.tokens.toLocaleString()}</span></div>
      </div>
      <h3 className="mt-4 text-[13px] font-semibold text-white">{tx('whereStop')}</h3>
      {stats.dropAt && dropPct > 0 ? <p className="text-[13px] text-zinc-400">{tx('dropLine', { n: stats.dropAt.no, pct: dropPct })}</p> : <p className="text-[13px] text-zinc-400">{tx('noDropYet')}</p>}
      {first ? (
        <div className="mt-2 space-y-1">
          {stats.perChapter.slice(0, 12).map((c) => (
            <div key={c.no} className="flex items-center gap-2 text-[12px]">
              <span className="w-6 shrink-0 tabular-nums text-zinc-500">{c.no}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><span className={cn('block h-full rounded-full', stats.dropAt?.no === c.no ? 'bg-amber-400' : 'bg-white/70')} style={{ width: `${(c.readers / first) * 100}%` }} /></span>
              <span className="w-10 shrink-0 text-right tabular-nums text-zinc-400">{formatCount(c.readers)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
