/**
 * Pay for an early chapter or the whole book with tokens. One tap pays: the
 * server keys the payment by reader and chapter, so a double tap never pays
 * twice.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Lock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { booksApi, bookErrorText, type Book } from '@/lib/api/dehub/books';
import { BookCover, BooksSheet, useAhead, useBooksCopy } from './BookParts';

export interface UnlockTarget {
  book: Book;
  /** 0 = whole book. */
  chapterNo: number;
  chapterTitle?: string;
  freeAt?: string | null;
}

export function UnlockSheet({ target, onClose, onDone }: { target: UnlockTarget | null; onClose: () => void; onDone: (t: UnlockTarget) => void }) {
  const tx = useBooksCopy();
  const ahead = useAhead();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [busy, setBusy] = useState(false);
  const [short, setShort] = useState(false);
  const book = target?.book;
  const whole = target?.chapterNo === 0;
  const price = book ? (whole ? book.bookPrice || 0 : book.earlyPrice) : 0;

  const pay = async () => {
    if (!target || !book) return;
    if (!isAuthenticated) {
      openLoginModal({ intent: 'login', path: window.location.pathname });
      return;
    }
    setBusy(true);
    setShort(false);
    try {
      if (whole) await booksApi.buy(book.id);
      else await booksApi.unlock(book.id, target.chapterNo);
      toast.success(tx('unlocked'));
      onDone(target);
    } catch (err) {
      const e = err as { httpStatus?: number; message?: string; name?: string };
      if (e?.httpStatus === 402 || e?.name === 'PaymentRequiredError' || /not enough/i.test(e?.message || '')) setShort(true);
      else toast.error(bookErrorText(err) || tx('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BooksSheet
      open={!!target}
      onOpenChange={(o) => { if (!o) { setShort(false); onClose(); } }}
      title={whole ? tx('buyWhole', { n: formatCount(price) }) : tx(book?.mode === 'book' ? 'chapterForSale' : 'earlyAccess')}
    >
      {book ? (
        <div data-books-unlock>
          <div className="flex items-center gap-3">
            <BookCover book={book} width={48} rounded={6} />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-white">{book.title}</p>
              <p className="truncate text-[13px] text-zinc-400">
                {whole ? tx('chaptersCount', { count: book.chapterCount, n: book.chapterCount }) : `${tx('chapterShort', { n: target?.chapterNo })}${target?.chapterTitle ? ` · ${target.chapterTitle}` : ''}`}
              </p>
            </div>
          </div>
          {!whole ? (
            <p className="mt-3 text-[13px] leading-relaxed text-zinc-400">
              {book?.mode === 'book' ? tx('lockedChapterSale') : target?.freeAt ? tx('lockedEarly', { when: ahead(target.freeAt) }) : tx('lockedEarlyNoFree')}
            </p>
          ) : null}
          {short ? (
            <div className="mt-3 rounded-xl p-3 text-[13px] text-white" style={{ background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>
              {tx('notEnoughTokens')}
              <button type="button" data-kit-button="quiet" onClick={() => navigate('/buy')} className="mt-2 !h-9 w-full !text-[13px]">{tx('getTokens')}</button>
            </div>
          ) : null}
          <button type="button" data-kit-button="primary" disabled={busy} onClick={pay} className="mt-4 !h-auto min-h-[42px] w-full !py-2 leading-tight">
            <Lock className="h-4 w-4 shrink-0" />
            {!isAuthenticated ? tx('signInToUnlock') : whole ? tx('buyWhole', { n: formatCount(price) }) : tx('unlockChapter', { n: formatCount(price) })}
          </button>
        </div>
      ) : null}
    </BooksSheet>
  );
}
