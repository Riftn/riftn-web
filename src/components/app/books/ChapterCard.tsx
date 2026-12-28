/**
 * A new chapter as a feed card: who wrote it, the book and chapter, read time
 * and readers, the first lines fading out, and the early-access box when it
 * is locked for this reader.
 */
import { useNavigate } from 'react-router-dom';
import { Clock, Lock, PieChart } from 'lucide-react';
import { formatCount } from '@/lib/format-count';
import type { FeedChapter } from '@/lib/api/dehub/books';
import { BookCover, PersonDot, SERIF, authorName, useAgo, useAhead, useBooksCopy } from './BookParts';

export function ChapterCard({ item, onUnlock }: { item: FeedChapter; onUnlock?: (item: FeedChapter) => void }) {
  const tx = useBooksCopy();
  const ago = useAgo();
  const ahead = useAhead();
  const navigate = useNavigate();
  const { book, chapter } = item;
  const open = () => navigate(`/app/book/${book.slug}/${chapter.no}`);
  const locked = chapter.access === 'early' || chapter.access === 'locked';
  const name = book.byline || authorName(book.author);
  return (
    <article data-book-chapter-card className="border-b py-3" style={{ borderColor: 'var(--kit-hairline)' }}>
      <header className="flex items-center gap-2.5 px-3">
        <PersonDot person={book.author} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-white">{name}</p>
          <p className="truncate text-[12px] text-zinc-400">
            {book.author.username ? `@${book.author.username} · ` : ''}{tx('newChapterAgo', { when: ago(chapter.releasedAt) })}
          </p>
        </div>
      </header>
      <button type="button" data-item-menu={`/app/book/${book.slug}/${chapter.no}`} onClick={open} className="mt-3 flex w-full gap-3 px-3 text-left">
        <BookCover book={book} width={58} rounded={6} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-medium text-zinc-400">{tx('chapterLabel', { book: book.title, n: chapter.no })}</p>
          <p className="mt-0.5 line-clamp-2 text-[16px] font-semibold leading-snug text-white">{chapter.title}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            {chapter.readers > 0 ? tx('minReaders', { min: chapter.readMinutes, count: chapter.readers, readers: formatCount(chapter.readers) }) : tx('readTime', { n: chapter.readMinutes })}
          </p>
        </div>
      </button>
      {chapter.firstLines ? (
        <button type="button" data-item-menu={`/app/book/${book.slug}/${chapter.no}`} onClick={open} className="relative mt-3 block w-full px-3 text-left">
          <p
            className="line-clamp-3 text-[15px] leading-[1.55] text-zinc-200"
            style={{ fontFamily: SERIF, WebkitMaskImage: 'linear-gradient(180deg, #000 45%, transparent)', maskImage: 'linear-gradient(180deg, #000 45%, transparent)' }}
          >
            {chapter.firstLines}
          </p>
        </button>
      ) : null}
      {locked ? (
        <div className="mx-3 mt-3 flex items-center gap-3 rounded-xl p-3" style={{ background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-white">{tx(book.mode === 'book' ? 'chapterForSale' : 'earlyAccess')}</p>
            <p className="mt-0.5 text-[12px] leading-snug text-zinc-400">
              {book.mode === 'book' ? tx('lockedChapterSale') : chapter.freeAt ? tx('earlyBoxLine', { when: ahead(chapter.freeAt) }) : tx('lockedEarlyNoFree')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (onUnlock ? onUnlock(item) : open())}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-black transition-transform active:scale-[0.97]"
          >
            <Lock className="h-3.5 w-3.5" />
            {tx('tokens', { n: formatCount(book.earlyPrice) })}
          </button>
        </div>
      ) : null}
      {item.holders > 0 ? (
        <p className="mt-2.5 flex items-center justify-end gap-1.5 px-3 text-[12px] text-zinc-400">
          <PieChart className="h-3.5 w-3.5" />
          {tx('holdersEarn', { n: formatCount(item.holders) })}
        </p>
      ) : null}
    </article>
  );
}
