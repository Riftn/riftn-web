/**
 * "Books" row on a writer's profile: their published books as covers, under
 * the toolbar on the Home tab. Renders nothing for people with no books, so
 * most profiles look exactly as before.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLateArrival } from '@/hooks/use-late-arrival';
import { formatCount } from '@/lib/format-count';
import { booksApi, type Book } from '@/lib/api/dehub/books';
import { BookCover, useBooksCopy } from '@/components/app/books/BookParts';

export default function ProfileBooksRow({ address }: { address: string }) {
  const tx = useBooksCopy();
  const navigate = useNavigate();
  const [books, setBooks] = useState<Book[]>([]);

  useEffect(() => {
    let live = true;
    setBooks([]);
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return;
    booksApi.list({ author: address, limit: 24 })
      .then((r) => live && setBooks(r.items.map((i) => i.book).filter((b) => b.author?.address?.toLowerCase() === address.toLowerCase())))
      .catch(() => undefined);
    return () => { live = false; };
  }, [address]);

  const rowRef = useRef<HTMLElement>(null);
  useLateArrival(rowRef, books.length > 0);

  if (!books.length) return null;
  return (
    <section ref={rowRef} data-profile-books className="px-3 pb-2 pt-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-zinc-400">{tx('profileBooks')}</p>
        <button type="button" onClick={() => navigate('/app/books')} className="shrink-0 text-[13px] font-semibold text-white">{tx('title')}</button>
      </div>
      <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 pb-1">
        {books.map((b) => (
          <button key={b.id} type="button" onClick={() => navigate(`/app/book/${b.slug}`)} className="flex w-[clamp(168px,55%,224px)] shrink-0 items-center gap-2 break-words text-start">
            <BookCover book={b} width={44} rounded={5} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-[12px] font-semibold leading-4 text-white">{b.title}</span>
              <span className="block truncate text-[11px] text-zinc-400">{tx('chaptersCount', { n: formatCount(b.chapterCount) })}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
