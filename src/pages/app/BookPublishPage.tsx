/**
 * /app/books/new (and ?edit=<slug>): publish a book in three steps.
 * 1. Drop a manuscript (EPUB, DOCX, Markdown, text) or paste it. Keep it
 *    whole or find chapters you can rename, reorder or drop. Title, cover,
 *    genres, AI tick and age rating. When editing, a new file replaces the
 *    book's text and readers keep purchases, places and highlights.
 * 2. How readers get it: one book, serial or free; release, free chapters,
 *    early access price and days, whole-book price, who reads free.
 * 3. Fractions: link a post with fractions so holders read free and share
 *    every sale.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { uploadArticleImage } from '@/features/post/lib/articleImages';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Check, FileUp, X } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { booksApi, bookErrorText, type Book, type BookInput, type BookMode, type BookPerson, type ImportResult, type SplitChapter } from '@/lib/api/dehub/books';
import { getAccountByUsername } from '@/lib/api/dehub/users';
import { FICTION_GENRES, MAX_BOOK_GENRES, NONFICTION_GENRES } from '@/lib/book-genres';
import { personName } from '@/lib/person-name';
import { BookChip, BookCover, COVER_PALETTES, genreLabel, useBookFonts, useBooksCopy } from '@/components/app/books/BookParts';
import { manuscriptFromBytes, manuscriptFromMarkdown, manuscriptKind, type Manuscript } from '@/lib/manuscript-text';
import { singleChapterManuscript, splitManuscriptText } from '@/lib/manuscript-split';

const MAX_FREE_READERS = 200;
const HAIRLINE = { borderColor: 'var(--kit-hairline)' } as const;
const CHIP = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;
const MAX_BYTES = 15 * 1024 * 1024;

type Step = 1 | 2 | 3;

interface Draft {
  title: string;
  description: string;
  genres: string[];
  coverStyle: number;
  coverUrl: string | null;
  aiWritten: boolean;
  ageRating: 'all' | 'teen' | '18';
  mode: BookMode;
  schedule: string;
  freeChapters: number;
  earlyPrice: number;
  freeAfterDays: number;
  bookPrice: number | null;
  badgeFree: boolean;
  holdersFree: boolean;
  /** One-book mode: sell chapters one by one at earlyPrice too. */
  chapterSale: boolean;
  /** People the author lets read free. */
  freeReaders: BookPerson[];
  coverPostId: string;
}

const EMPTY: Draft = {
  title: '', description: '', genres: [], coverStyle: 0, coverUrl: null, aiWritten: false, ageRating: 'all',
  mode: 'serial', schedule: '', freeChapters: 5, earlyPrice: 20, freeAfterDays: 3, bookPrice: 600,
  badgeFree: true, holdersFree: true, chapterSale: false, freeReaders: [], coverPostId: '',
};

/**
 * EPUB, DOCX and Markdown are read into chapters right here, from the file's
 * own contents list and headings. Null for plain text and for a file that
 * can't be read on the device; those go to the importer.
 */
async function readManuscript(file: File): Promise<Manuscript | null> {
  const kind = manuscriptKind(file.name);
  if (!kind || kind === 'txt') return null;
  try {
    return kind === 'md'
      ? manuscriptFromMarkdown(await file.text())
      : manuscriptFromBytes(kind, new Uint8Array(await file.arrayBuffer()));
  } catch {
    return null;
  }
}

function postIdOf(v: string): number | null {
  const m = v.trim().match(/(\d+)\s*$/) || v.match(/post\/(\d+)/);
  return m ? Number(m[1]) : null;
}

export default function BookPublishPage() {
  const tx = useBooksCopy();
  useBookFonts();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editSlug = params.get('edit');
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [readerName, setReaderName] = useState('');
  const [addingReader, setAddingReader] = useState(false);
  const [chapters, setChapters] = useState<SplitChapter[]>([]);
  const [fileName, setFileName] = useState('');
  const [found, setFound] = useState<{ words: number; skipped: string[] } | null>(null);
  const [paste, setPaste] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [singleChapter, setSingleChapter] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Draft made by an earlier try that didn't finish. */
  const made = useRef<string | null>(null);
  const [editing, setEditing] = useState<Book | null>(null);
  /** Chapters the book being edited has now. */
  const [chaptersNow, setChaptersNow] = useState(0);
  const [renaming, setRenaming] = useState<number | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    if (!editSlug) return;
    booksApi.detail(editSlug).then((d) => {
      if (!d.viewer.isAuthor) { navigate(`/app/book/${editSlug}`, { replace: true }); return; }
      const b = d.book;
      setEditing(b);
      setChaptersNow(d.chapters.length);
      setDraft({
        title: b.title, description: b.description, genres: b.genres, coverStyle: b.coverStyle, coverUrl: b.coverUrl, aiWritten: b.aiWritten, ageRating: b.ageRating,
        mode: b.mode, schedule: b.schedule, freeChapters: b.freeChapters, earlyPrice: b.earlyPrice, freeAfterDays: b.freeAfterDays,
        bookPrice: b.bookPrice, badgeFree: b.badgeFree, holdersFree: b.holdersFree, coverPostId: b.coverPostId ? String(b.coverPostId) : '',
        chapterSale: !!b.chapterSale, freeReaders: d.freeReaders ?? [],
      });
    }).catch(() => toast.error(tx('errGeneric')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editSlug]);

  const takeResult = (r: ImportResult) => {
    setChapters(r.chapters);
    setFound({ words: r.words, skipped: r.skipped ?? [] });
    setRenaming(null);
    setDraft((d) => ({ ...d, title: d.title || (r.title === 'pasted' ? '' : r.title) || '' }));
  };

  const pickFile = async (file: File | undefined) => {
    if (!file || reading) return;
    if (!manuscriptKind(file.name)) { toast.error(tx('unreadable')); return; }
    if (file.size > MAX_BYTES) { toast.error(tx('fileTooBig')); return; }
    setFileName(file.name);
    setReading(true);
    try {
      const m = await readManuscript(file);
      const name = file.name.replace(/\.[^.]+$/, '');
      if (singleChapter) {
        const isText = manuscriptKind(file.name) === 'txt';
        if (!m && !isText) throw new Error('unreadable');
        const result = singleChapterManuscript(m ? m.text : await file.text(), m?.title || name);
        if (!result.chapters.length) throw new Error('empty');
        takeResult(result);
        return;
      }
      if (m) {
        takeResult({ title: m.title, chapters: m.chapters, words: m.chapters.reduce((n, c) => n + c.words, 0), images: 0, skipped: m.skipped });
        return;
      }
      const isPlain = /\.(txt|md|markdown)$/i.test(file.name);
      let r: ImportResult | null = await booksApi.importFile(file).catch((err: unknown) => {
        if (!isPlain) throw err;
        return null;
      });
      if (!r?.chapters?.length && isPlain) r = localResult(await file.text()) ?? r;
      if (!r?.chapters?.length) throw new Error('empty');
      takeResult(r);
    } catch (err) {
      setFileName('');
      toast.error(bookErrorText(err) || tx('unreadable'));
    } finally { setReading(false); }
  };

  /** Text split in the browser, used whenever the import service fails or finds nothing. */
  const localResult = (text: string, title = '') => {
    const r = splitManuscriptText(text, title);
    return r.chapters.length ? r : null;
  };

  const splitPaste = async (): Promise<boolean> => {
    if (!paste.trim()) return false;
    if (singleChapter) {
      setFileName('');
      takeResult(singleChapterManuscript(paste));
      return true;
    }
    setReading(true);
    setFileName('');
    try {
      const r = await booksApi.importFile(new File([paste], 'pasted.txt', { type: 'text/plain' }));
      if (r?.chapters?.length) { takeResult(r); return true; }
    } catch { /* fall back to the local split below */ }
    finally { setReading(false); }
    const local = localResult(paste);
    if (local) { takeResult(local); return true; }
    toast.error(tx('unreadable'));
    return false;
  };

  const uploadCover = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error(tx('coverFailed'));
      return;
    }
    setUploadingCover(true);
    try {
      const url = await uploadArticleImage(file);
      // Article layout dimensions are not part of the cover URL.
      set('coverUrl', url.replace(/#w=\d+&h=\d+$/, ''));
    } catch {
      toast.error(tx('coverFailed'));
    } finally {
      setUploadingCover(false);
    }
  };

  const keepCurrent = () => { setChapters([]); setFound(null); setFileName(''); setPaste(''); setRenaming(null); };

  const goNext = async () => {
    if (uploadingCover) return;
    if (step === 1 && !editing && !chapters.length) {
      if (!paste.trim()) { toast.error(tx('needChapters')); return; }
      if (!(await splitPaste())) return;
    }
    if (step === 1 && !draft.title.trim()) { toast.error(tx('needTitle')); return; }
    setStep((s) => (Math.min(3, s + 1)) as Step);
    window.scrollTo({ top: 0 });
  };

  const move = (i: number, by: -1 | 1) => setChapters((list) => {
    const j = i + by;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const input = (): BookInput => ({
    title: draft.title.trim(),
    description: draft.description.trim(),
    genres: draft.genres,
    coverStyle: draft.coverStyle,
    coverUrl: draft.coverUrl,
    aiWritten: draft.aiWritten,
    ageRating: draft.ageRating,
    mode: draft.mode,
    schedule: draft.mode === 'serial' ? draft.schedule.trim() : '',
    freeChapters: draft.freeChapters,
    earlyPrice: draft.earlyPrice,
    freeAfterDays: draft.freeAfterDays,
    bookPrice: draft.mode === 'free' ? null : draft.bookPrice,
    badgeFree: draft.badgeFree,
    holdersFree: draft.holdersFree,
    chapterSale: draft.mode === 'book' && draft.chapterSale,
    freeReaders: draft.freeReaders.map((p) => p.address),
    coverPostId: postIdOf(draft.coverPostId),
  });

  const save = async (publish: boolean) => {
    if (!draft.title.trim()) { toast.error(tx('needTitle')); setStep(1); return; }
    if (!editing && !chapters.length) { toast.error(tx('needChapters')); setStep(1); return; }
    setSaving(true);
    try {
      if (editing) {
        if (chapters.length) await booksApi.replaceChapters(editing.id, chapters);
        const b = await booksApi.update(editing.id, { ...input(), ...(publish ? { status: 'published' as const } : {}) });
        toast.success(chapters.length ? tx('replacedToast') : publish && editing.status !== 'published' ? tx('publishedToast') : tx('changesSaved'));
        navigate(`/app/book/${b.slug || editing.slug}`, { replace: true });
        return;
      }
      // A retry after a dropped connection carries on with the same book.
      const book = made.current
        ? await booksApi.update(made.current, { ...input(), status: 'draft' })
        : await booksApi.create({ ...input(), status: 'draft' });
      made.current = book.id;
      await booksApi.replaceChapters(book.id, chapters);
      if (publish) await booksApi.update(book.id, { status: 'published' });
      toast.success(publish ? tx('publishedToast') : tx('draftToast'));
      navigate(`/app/book/${book.slug}`, { replace: true });
    } catch (err) {
      toast.error(bookErrorText(err) || tx('errGeneric'));
    } finally { setSaving(false); }
  };

  const seo = <SEOHead title={`${tx('publish')} | Riftn Books`} description={tx('signInBody')} url="https://riftn.com/app/books/new" image="https://riftn.com/og/riftn-share.png" />;

  if (!isAuthenticated) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        {seo}
        <PageIsland back backFallback="/app/books" icon="books" title={tx('newBook')} />
        <PageBody><PageEmpty icon="books" title={tx('signInTitle')} body={tx('signInBody')} action={<button type="button" data-kit-button="primary" onClick={() => openLoginModal({ intent: 'login', path: '/app/books/new' })}>{tx('signIn')}</button>} /></PageBody>
      </div>
    );
  }

  const title = step === 1 ? (editing ? tx('editTitle') : tx('newBook')) : step === 2 ? tx('howReadersGet') : tx('fractions');
  const nextOk = step !== 1 || (!!draft.title.trim() && (!!editing || chapters.length > 0));
  const coverPreview = { title: draft.title || tx('bookTitlePlaceholder'), coverStyle: draft.coverStyle, coverUrl: draft.coverUrl, byline: '' };

  const row = (label: string, control: ReactElement, hint?: string) => (
    <div className="flex min-h-[48px] items-center justify-between gap-3 border-b py-2" style={HAIRLINE}>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] text-zinc-300">{label}</span>
        {hint ? <span className="mt-0.5 block text-[12px] leading-snug text-zinc-500">{hint}</span> : null}
      </span>
      <div className="flex max-w-[70%] shrink-0 flex-wrap items-center justify-end gap-1.5">{control}</div>
    </div>
  );
  const num = (v: number, onChange: (n: number) => void, min = 0, max = 100000, width = 'w-20') => (
    <input type="number" inputMode="numeric" min={min} max={max} value={v} onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || 0)))}
      className={cn('h-9 rounded-lg bg-transparent px-2 text-right text-[16px] font-semibold text-white outline-none', width)} style={CHIP} />
  );
  const toggle = (on: boolean, onChange: (v: boolean) => void, label: string) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-white' : 'bg-white/15')}>
      <span className={cn('absolute top-1 h-5 w-5 rounded-full transition-all', on ? 'left-6 bg-black' : 'left-1 bg-white')} />
    </button>
  );

  const addReader = async () => {
    const name = readerName.trim().replace(/^@/, '');
    if (!name || addingReader) return;
    if (draft.freeReaders.some((p) => p.username?.toLowerCase() === name.toLowerCase())) { setReaderName(''); return; }
    if (draft.freeReaders.length >= MAX_FREE_READERS) { toast.error(tx('readersFull', { n: MAX_FREE_READERS })); return; }
    setAddingReader(true);
    try {
      const u = await getAccountByUsername(name).catch(() => null);
      const address = (u?.address || u?.wallet_address || '').toLowerCase();
      if (!address) { toast.error(tx('readerNotFound', { name })); return; }
      if (address === walletAddress?.toLowerCase() || draft.freeReaders.some((p) => p.address === address)) { setReaderName(''); return; }
      set('freeReaders', [...draft.freeReaders, { address, username: u?.username ?? name, displayName: u?.displayName ?? null, avatar: u?.avatarImageUrl ?? null }]);
      setReaderName('');
    } finally {
      setAddingReader(false);
    }
  };

  const genreChips = (list: readonly string[]) => (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {list.map((g) => (
        <BookChip key={g} active={draft.genres.includes(g)} onClick={() => set('genres', draft.genres.includes(g) ? draft.genres.filter((x) => x !== g) : [...draft.genres, g].slice(-MAX_BOOK_GENRES))}>{genreLabel(tx, g)}</BookChip>
      ))}
    </div>
  );

  const step1 = (
    <>
      {!editSlug || editing ? (
        <>
          {editing ? <h2 className="text-[13px] font-semibold text-zinc-400">{tx('bookText')}</h2> : null}
          {row(tx('singleChapter'), toggle(singleChapter, setSingleChapter, tx('singleChapter')))}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}
            className="flex w-full flex-col items-center rounded-2xl border border-dashed px-4 py-8 text-center"
            style={HAIRLINE}
            data-book-drop
          >
            <FileUp className="h-8 w-8 text-white" />
            <span className="mt-3 text-[15px] font-semibold text-white">{reading ? tx('readingFile') : tx(editing ? 'replaceFile' : 'dropManuscript')}</span>
            <span className="mt-1 max-w-[420px] text-[13px] leading-snug text-zinc-400">{tx(editing ? 'replaceHint' : 'dropHint')}</span>
          </button>
          <input ref={fileRef} type="file" hidden accept=".epub,.docx,.md,.markdown,.txt,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/x-markdown,application/octet-stream" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          {found ? (
            <div className="mt-3 flex items-center gap-3 border-b pb-3" style={HAIRLINE}>
              <BookCover book={coverPreview} width={44} rounded={6} />
              <div className="min-w-0 flex-1">
                {fileName ? <p className="truncate text-[15px] font-semibold text-white">{fileName}</p> : null}
                <p className="flex items-center gap-1 text-[13px] text-zinc-400"><Check className="h-3.5 w-3.5" />{tx(chapters.length === 1 ? 'oneChapterLine' : 'foundLine', { n: chapters.length, words: found.words.toLocaleString() })}</p>
                {editing ? <p className="mt-0.5 text-[13px] leading-snug text-zinc-400">{tx('replaceLine', { old: chaptersNow })}</p> : null}
                {found.skipped.length ? <p className="mt-0.5 text-[12px] leading-snug text-zinc-500 [overflow-wrap:anywhere]">{tx('leftOut', { names: found.skipped.join(', ') })}</p> : null}
                {editing ? <button type="button" data-kit-button="quiet" className="mt-2 !h-9" onClick={keepCurrent}>{tx('keepCurrent')}</button> : null}
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <button type="button" aria-expanded={pasteOpen} onClick={() => setPasteOpen((o) => !o)} className="flex min-h-[40px] w-full items-center text-left text-[14px] font-semibold text-zinc-300">{tx('orPaste')}</button>
              {pasteOpen ? (
                <>
                  <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={8} placeholder={tx(singleChapter ? 'pasteWhole' : 'pastePlaceholder')} className="mt-2 w-full rounded-[10px] bg-transparent p-3 text-[16px] text-white outline-none" style={CHIP} />
                  <button type="button" data-kit-button="quiet" disabled={reading || !paste.trim()} onClick={() => { void splitPaste(); }} className="mt-2 !h-10 w-full">{reading ? tx('readingFile') : tx(singleChapter ? 'importText' : 'findChapters')}</button>
                </>
              ) : null}
            </div>
          )}
          {chapters.length ? (
            <section className="mt-4">
              <h2 className="text-[13px] font-semibold text-zinc-400">{tx('chaptersFound')}</h2>
              <ul className="mt-1 max-h-[420px] overflow-y-auto">
                {chapters.map((c, i) => (
                  <li key={i} className="flex items-center gap-2 border-b py-2" style={HAIRLINE}>
                    <span className="w-7 shrink-0 text-[13px] tabular-nums text-zinc-500">{i + 1}</span>
                    {renaming === i ? (
                      <input autoFocus defaultValue={c.title} onBlur={(e) => { const v = e.target.value.trim(); setChapters((l) => l.map((x, k) => (k === i ? { ...x, title: v || x.title } : x))); setRenaming(null); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                        className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-[16px] text-white outline-none" style={CHIP} />
                    ) : (
                      <button type="button" onClick={() => setRenaming(i)} className="min-w-0 flex-1 text-left" aria-label={tx('rename')}>
                        <span className="block truncate text-[14px] text-white">{c.title}</span>
                        <span className="block text-[12px] text-zinc-500">{c.words.toLocaleString()}</span>
                      </button>
                    )}
                    <button type="button" aria-label={tx('moveUp')} onClick={() => move(i, -1)} disabled={i === 0} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label={tx('moveDown')} onClick={() => move(i, 1)} disabled={i === chapters.length - 1} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label={tx('remove')} onClick={() => setChapters((l) => l.filter((_, k) => k !== i))} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      <section className="mt-5">
        <label className="block text-[13px] text-zinc-400">{tx('bookTitle')}
          <input value={draft.title} onChange={(e) => set('title', e.target.value.slice(0, 140))} placeholder={tx('bookTitlePlaceholder')} className="mt-1 h-11 w-full rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
        </label>
        <label className="mt-3 block text-[13px] text-zinc-400">{tx('description')}
          <textarea value={draft.description} onChange={(e) => set('description', e.target.value.slice(0, 2000))} rows={3} placeholder={tx('descriptionPlaceholder')} className="mt-1 w-full rounded-[10px] bg-transparent p-3 text-[16px] text-white outline-none" style={CHIP} />
        </label>
        <p className="mt-3 text-[13px] text-zinc-400">{tx('genres')} <span className="text-zinc-500">· {tx('genresPick', { n: MAX_BOOK_GENRES })}</span></p>
        <p className="mt-2 text-[12px] font-semibold text-zinc-500">{tx('genresFiction')}</p>
        {genreChips(FICTION_GENRES)}
        <p className="mt-2 text-[12px] font-semibold text-zinc-500">{tx('genresNonfiction')}</p>
        {genreChips(NONFICTION_GENRES)}
        <p className="mt-4 text-[13px] text-zinc-400">{tx('cover')}</p>
        <div className="my-2 flex flex-wrap items-center gap-2">
          {draft.coverUrl && <BookCover book={coverPreview} width={72} rounded={6} />}
          <input ref={coverRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void uploadCover(file);
          }} />
          <button type="button" data-kit-button="quiet" disabled={uploadingCover || (!!editSlug && !editing)} onClick={() => coverRef.current?.click()}>
            {uploadingCover ? tx('uploadingCover') : draft.coverUrl ? tx('replaceCover') : tx('uploadCover')}
          </button>
          {draft.coverUrl && (
            <button type="button" data-kit-button="quiet" disabled={uploadingCover} onClick={() => set('coverUrl', null)}>
              {tx('removeCover')}
            </button>
          )}
        </div>
        {!draft.coverUrl && <FadeRow className="mt-1 flex gap-2 overflow-x-auto pb-1">
          {COVER_PALETTES.map((_, i) => (
            <button key={i} type="button" onClick={() => set('coverStyle', i)} aria-label={tx('coverStyle', { n: i + 1 })} className="shrink-0 rounded-lg p-0.5" style={{ boxShadow: draft.coverStyle === i ? '0 0 0 2px #fff' : undefined }}>
              <BookCover book={{ ...coverPreview, coverStyle: i }} width={54} rounded={6} />
            </button>
          ))}
        </FadeRow>}
        <p className="mt-4 text-[13px] font-semibold text-zinc-400">{tx('checks')}</p>
        {row(tx('aiTick'), toggle(draft.aiWritten, (v) => set('aiWritten', v), tx('aiTick')))}
        {row(tx('ageRating'), (
          <div className="flex gap-1">
            {(['all', 'teen', '18'] as const).map((a) => <BookChip key={a} active={draft.ageRating === a} onClick={() => set('ageRating', a)}>{tx(`age_${a}` as 'age_all')}</BookChip>)}
          </div>
        ))}
      </section>
    </>
  );

  const step2 = (
    <>
      <div className="grid grid-cols-3 gap-1 rounded-xl p-1" style={CHIP} role="tablist">
        {(['book', 'serial', 'free'] as BookMode[]).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={draft.mode === m} onClick={() => set('mode', m)}
            className={cn('min-h-9 min-w-0 rounded-lg px-1 py-1 text-[14px] font-semibold leading-tight transition-colors [overflow-wrap:anywhere]', draft.mode === m ? 'bg-white text-black' : 'text-zinc-300')}>
            {tx(m === 'book' ? 'modeBook' : m === 'serial' ? 'modeSerial' : 'modeFree')}
          </button>
        ))}
      </div>
      <div className="px-1 pb-2 pt-2 text-[13px] leading-snug text-zinc-400">{tx(draft.mode === 'book' ? 'modeBookHint' : draft.mode === 'serial' ? 'modeSerialHint' : 'modeFreeHint')}</div>
      {draft.mode !== 'free' ? (
        <>
          <p className="mt-4 text-[13px] font-semibold text-zinc-400">{tx('release')}</p>
          {draft.mode === 'serial' ? row(tx('newChapterWhen'), (
            <input value={draft.schedule} onChange={(e) => set('schedule', e.target.value.slice(0, 60))} placeholder={tx('schedulePlaceholder')} className="h-9 w-44 rounded-lg bg-transparent px-2 text-right text-[16px] text-white outline-none" style={CHIP} />
          )) : null}
          {row(tx('freeToStart'), num(draft.freeChapters, (n) => set('freeChapters', n), 0, 100, 'w-16'), tx('freeToStartHint'))}
          {draft.mode === 'serial' ? row(tx('chapterPrice'), <>{num(draft.earlyPrice, (n) => set('earlyPrice', n), 1, 10000)}<span className="text-[13px] text-zinc-400">{tx('tokens', { n: '' }).trim()}</span></>, tx('chapterPriceHint')) : null}
          {draft.mode === 'book' ? row(tx('chapterSale'), toggle(draft.chapterSale, (v) => set('chapterSale', v), tx('chapterSale')), tx('chapterSaleHint')) : null}
          {draft.mode === 'book' && draft.chapterSale ? row(tx('oneChapterPrice'), <>{num(draft.earlyPrice, (n) => set('earlyPrice', n), 1, 10000)}<span className="text-[13px] text-zinc-400">{tx('tokens', { n: '' }).trim()}</span></>) : null}
          {draft.mode === 'serial' ? row(tx('freeAfter'), (
            <select value={draft.freeAfterDays} onChange={(e) => set('freeAfterDays', Number(e.target.value))} className="h-9 rounded-lg bg-transparent px-2 text-[16px] font-semibold text-white outline-none" style={CHIP}>
              {[0, 1, 2, 3, 5, 7, 14, 30].map((d) => <option key={d} value={d} className="bg-zinc-900">{d === 0 ? tx('never') : tx('daysN', { n: d })}</option>)}
            </select>
          ), tx('freeAfterHint')) : null}
          {row(tx('wholeBookPriceLabel'), (
            <>
              {draft.bookPrice !== null ? num(draft.bookPrice, (n) => set('bookPrice', n), 1, 100000) : null}
              <BookChip active={draft.bookPrice === null} onClick={() => set('bookPrice', draft.bookPrice === null ? 600 : null)}>{tx('notForSale')}</BookChip>
            </>
          ), tx(draft.bookPrice !== null ? 'wholeBookPriceHint' : draft.mode === 'book' ? 'notForSaleBookHint' : 'notForSaleSerialHint'))}
          <p className="mt-4 text-[13px] font-semibold text-zinc-400">{tx('whoReadsFree')}</p>
          <p className="mt-0.5 text-[12px] leading-snug text-zinc-500">{tx('whoReadsFreeHint')}</p>
          {row(tx('badgeHolders'), toggle(draft.badgeFree, (v) => set('badgeFree', v), tx('badgeHolders')))}
          {row(tx('fractionHolders'), toggle(draft.holdersFree, (v) => set('holdersFree', v), tx('fractionHolders')))}
          <div className="border-b py-2" style={HAIRLINE}>
            <span className="block text-[14px] text-zinc-300">{tx('readersByName')}</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-zinc-500">{tx('readersByNameHint')}</span>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void addReader(); }}>
              <input value={readerName} onChange={(e) => setReaderName(e.target.value.slice(0, 40))} placeholder={tx('readersAddPlaceholder')} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                className="h-10 min-w-0 flex-1 rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
              <button type="submit" data-kit-button="secondary" disabled={!readerName.trim() || addingReader} className="h-10 shrink-0 px-4 disabled:opacity-40">{tx('readersAdd')}</button>
            </form>
            {draft.freeReaders.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {draft.freeReaders.map((p) => {
                  const name = personName(p, p.username ? `@${p.username}` : '');
                  return (
                    <span key={p.address} className="flex h-8 max-w-full items-center gap-1.5 rounded-full pl-1 pr-1 text-[13px] text-white" style={CHIP}>
                      {p.avatar ? <img src={p.avatar} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" /> : <span className="h-6 w-6 shrink-0 rounded-full bg-white/15" aria-hidden="true" />}
                      <span className="min-w-0 truncate">{name}</span>
                      <button type="button" aria-label={tx('readersRemove', { name })} onClick={() => set('freeReaders', draft.freeReaders.filter((x) => x.address !== p.address))} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300">
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );

  const step3 = (
    <>
      <h2 className="text-[20px] font-bold text-white">{tx('fractionsTitle')}</h2>
      <p className="mt-1 text-[14px] leading-snug text-zinc-400">{tx('fractionsBody')}</p>
      <label className="mt-4 block text-[13px] text-zinc-400">{tx('fractionsPost')}
        <input value={draft.coverPostId} onChange={(e) => set('coverPostId', e.target.value)} placeholder={tx('fractionsPostPlaceholder')} className="mt-1 h-11 w-full rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none" style={CHIP} />
      </label>
      <p className="mt-1 text-[12px] text-zinc-500">{tx('fractionsLater')}</p>
      <p className="mt-5 text-[13px] font-semibold text-zinc-300">{tx('everyHundred')}</p>
      <div className="mt-2 flex h-9 overflow-hidden rounded-lg text-[12px] font-semibold" data-book-split>
        <span className="flex min-w-0 items-center justify-center overflow-hidden bg-white px-1 text-black" style={{ width: '72%' }}><span className="truncate">{tx('you')} 72</span></span>
        <span className="flex min-w-0 items-center justify-center overflow-hidden bg-zinc-500 px-1 text-white" style={{ width: '18%' }}><span className="truncate">{tx('holdersShare')} 18</span></span>
        <span className="flex min-w-0 items-center justify-center overflow-hidden px-1 text-zinc-300" style={{ width: '10%', ...CHIP }}><span className="truncate">10</span></span>
      </div>
      <p className="mt-1 text-[12px] text-zinc-500">{tx('feeLine')}</p>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-2xl">
      {seo}
      <PageIsland
        back
        backFallback="/app/books"
        onBack={step > 1 ? () => setStep((s) => (s - 1) as Step) : undefined}
        icon="books"
        title={title}
        actions={step < 3 ? <IslandAction label={tx('next')} onClick={() => { void goNext(); }} disabled={reading || uploadingCover}><span className="px-1 text-[13px] font-semibold">{tx('next')}</span></IslandAction> : undefined}
      />
      <PageBody className="px-3 pb-28">
        <div data-books-body>
        <div className="mb-3 flex gap-1" aria-hidden>{[1, 2, 3].map((s) => <span key={s} className={cn('h-1 flex-1 rounded-full', s <= step ? 'bg-white' : 'bg-white/15')} />)}</div>
        {step === 1 ? step1 : step === 2 ? step2 : step3}
        <div className="mt-6 flex flex-col gap-2">
          {step < 3 ? (
            <>
              <button type="button" data-kit-button="primary" className="!h-[42px] w-full" disabled={reading || uploadingCover || saving} aria-disabled={!nextOk} onClick={() => { void goNext(); }}>{tx('next')}</button>
              {editing ? <button type="button" data-kit-button="quiet" className="!h-[42px] w-full" disabled={reading || uploadingCover || saving} onClick={() => save(false)}>{saving ? tx('savingBook') : tx('save')}</button> : null}
            </>
          ) : (
            <>
              <button type="button" data-kit-button="primary" className="!h-auto min-h-[42px] w-full !py-2 leading-tight" disabled={saving} onClick={() => save(true)}>
                {saving ? tx('savingBook') : editing && editing.status === 'published' ? tx('save') : tx('publishBook')}
              </button>
              {!editing || editing.status !== 'published' ? <button type="button" data-kit-button="quiet" className="!h-[42px] w-full" disabled={saving} onClick={() => save(false)}>{tx('saveDraft')}</button> : null}
            </>
          )}
        </div>
        </div>
      </PageBody>
    </div>
  );
}
