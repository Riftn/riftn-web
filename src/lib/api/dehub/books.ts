/**
 * Riftn Books REST endpoints (/api/books). Reading works signed out; the
 * session is sent when there is one, so access, progress and highlights
 * come back for the reader.
 */
import { apiCall, authedUpload, DEHUB_API_BASE } from './core';

export type BookMode = 'serial' | 'book' | 'free';
export type ChapterAccess = 'free' | 'open' | 'early' | 'locked' | 'scheduled';
export type HighlightColor = 'yellow' | 'teal' | 'pink';

export interface BookPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatar: string | null;
}

export interface Book {
  id: string;
  slug: string;
  title: string;
  description: string;
  genres: string[];
  language: string;
  mode: BookMode;
  freeChapters: number;
  earlyPrice: number;
  freeAfterDays: number;
  bookPrice: number | null;
  schedule: string;
  aiWritten: boolean;
  ageRating: 'all' | 'teen' | '18';
  status: 'draft' | 'published' | 'hidden';
  coverStyle: number;
  coverUrl: string | null;
  coverPostId: number | null;
  badgeFree: boolean;
  holdersFree: boolean;
  /** One-book mode: chapters are also sold one by one at earlyPrice. */
  chapterSale?: boolean;
  classic: boolean;
  byline: string;
  chapterCount: number;
  words: number;
  readMinutes: number;
  readers: number;
  reads: number;
  lastChapterAt: string | null;
  createdAt: string;
  author: BookPerson;
}

export interface BookProgress {
  chapterNo: number;
  pct: number;
  overall: number;
  furthest: number;
  leftMinutes: number;
  updatedAt: string;
}

export interface ShelfItem { book: Book; progress: BookProgress | null }

export interface FriendsReading { book: Book; readers: BookPerson[]; readerCount: number; chapterNo: number }

export interface BooksHome {
  continue: ShelfItem[];
  library: ShelfItem[];
  top: Book[];
  classics: Book[];
  serials: Book[];
  fresh: Book[];
  friends: FriendsReading[];
  genres: string[];
  genreGroups?: { fiction: string[]; nonfiction: string[] };
}

export interface ChapterRow {
  no: number;
  title: string;
  words: number;
  readMinutes: number;
  releasedAt: string;
  status: 'published' | 'draft';
  access: ChapterAccess;
  freeAt: string | null;
  reads: number;
}

export interface BookDetail {
  book: Book;
  chapters: ChapterRow[];
  nextRelease: string | null;
  progress: BookProgress | null;
  inLibrary: boolean;
  viewer: { isAuthor: boolean; wholeBook: boolean; badge: boolean; holder: boolean; listed?: boolean; signedIn: boolean };
  /** Only for the author: people they let read the whole book free. */
  freeReaders?: BookPerson[];
  fractions: { postId: number; holders: number; supply: number } | null;
  topReaders: BookPerson[];
}

export interface Highlight {
  id: string;
  chapterNo: number;
  para: number;
  start: number;
  end: number;
  text: string;
  color: HighlightColor;
  note: string;
  createdAt: string;
}

export interface ChapterRead {
  book: Book;
  chapter: {
    no: number;
    title: string;
    words: number;
    readMinutes: number;
    releasedAt: string;
    access: ChapterAccess;
    locked: boolean;
    body: string;
    freeAt: string | null;
    price: number | null;
  };
  prev: { no: number; title: string } | null;
  next: { no: number; title: string; access: ChapterAccess | null } | null;
  highlights: Highlight[];
  viewer: { isAuthor: boolean; signedIn: boolean };
}

export interface FeedChapter {
  book: Book;
  chapter: { no: number; title: string; readMinutes: number; releasedAt: string; readers: number; firstLines: string; access: ChapterAccess; freeAt: string | null };
  holders: number;
}

export interface SplitChapter { title: string; body: string; words: number }
export interface ImportResult {
  title: string;
  chapters: SplitChapter[];
  words: number;
  images: number;
  /** Pages of the file that aren't chapters and were left out. */
  skipped?: string[];
}

export interface BookStats {
  month: number;
  total: number;
  chapterUnlocks: { count: number; tokens: number };
  bookSales: { count: number; tokens: number };
  days: number[];
  perChapter: { no: number; title: string; readers: number; finished: number }[];
  dropAt: { no: number; lost: number } | null;
  readers: number;
}

export type BookInput = Partial<Pick<Book,
  'title' | 'description' | 'genres' | 'language' | 'mode' | 'freeChapters' | 'earlyPrice' | 'freeAfterDays' | 'bookPrice' |
  'schedule' | 'aiWritten' | 'ageRating' | 'status' | 'coverStyle' | 'coverUrl' | 'coverPostId' | 'badgeFree' | 'holdersFree' | 'chapterSale'>> & {
  /** Wallets or usernames of people who read free. Replaces the whole list. */
  freeReaders?: string[];
};

const unwrap = <T,>(payload: unknown): T => {
  const env = payload as { result?: T } | null;
  return env && typeof env === 'object' && 'result' in env ? (env.result as T) : (payload as T);
};

const call = async <T,>(endpoint: string, options: Parameters<typeof apiCall>[1] = {}): Promise<T> =>
  unwrap<T>(await apiCall(`/api/books${endpoint}`, options));

const authed = async <T,>(endpoint: string, options: Parameters<typeof apiCall>[1] = {}): Promise<T> =>
  call<T>(endpoint, { requiresAuth: true, ...options });

export const BOOK_COVER_URL = (slug: string, card = false, chapterNo?: number) =>
  `${DEHUB_API_BASE}/api/books/cover/${encodeURIComponent(slug)}.png${card ? `?card=1${chapterNo ? `&ch=${chapterNo}` : ''}` : ''}`;

export const booksApi = {
  home: () => call<BooksHome>('/home'),
  list: (params: { tab?: string; genre?: string; q?: string; author?: string; limit?: number }) =>
    call<{ items: ShelfItem[] }>('/list', { params: { tab: params.tab, genre: params.genre, q: params.q || undefined, author: params.author, limit: params.limit } }),
  feed: () => call<{ items: FeedChapter[] }>('/feed'),
  detail: (slug: string) => call<BookDetail>(`/b/${encodeURIComponent(slug)}`),
  chapter: (slug: string, no: number) => call<ChapterRead>(`/b/${encodeURIComponent(slug)}/c/${no}`),
  mine: () => authed<{ items: Book[] }>('/mine'),
  create: (body: BookInput) => authed<Book>('', { method: 'POST', body: body as Record<string, unknown> }),
  update: (id: string, body: BookInput) => authed<Book>(`/${id}`, { method: 'PATCH', body: body as Record<string, unknown> }),
  remove: (id: string) => authed<{ deleted?: boolean; hidden?: boolean }>(`/${id}`, { method: 'DELETE' }),
  addChapter: (id: string, body: { title: string; body: string; releasedAt?: string; no?: number; status?: 'draft' | 'published' }) =>
    authed<{ no: number; title: string; words: number; releasedAt: string }>(`/${id}/chapters`, { method: 'POST', body, timeoutMs: 45_000 }),
  /** The whole book in one go, in this order. On a published book, purchases, places and highlights follow the text. */
  replaceChapters: (id: string, chapters: { title: string; body: string }[]) =>
    authed<{ chapters: number; before: number; words: number }>(`/${id}/chapters`, { method: 'PUT', body: { chapters: chapters.map(({ title, body }) => ({ title, body })) }, timeoutMs: 120_000 }),
  updateChapter: (id: string, no: number, body: { title?: string; body?: string; releasedAt?: string; status?: string }) =>
    authed<{ ok: boolean }>(`/${id}/chapters/${no}`, { method: 'PATCH', body }),
  deleteChapter: (id: string, no: number) => authed<{ ok: boolean }>(`/${id}/chapters/${no}`, { method: 'DELETE' }),
  reorder: (id: string, order: number[]) => authed<{ ok: boolean }>(`/${id}/chapters/reorder`, { method: 'POST', body: { order } }),
  importFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return authedUpload<ImportResult>('/api/books/import', form, { unwrapResult: true, timeoutMs: 120_000 });
  },
  importText: (text: string) => authed<ImportResult>('/import', { method: 'POST', body: { text }, timeoutMs: 60_000 }),
  unlock: (id: string, chapterNo: number) => authed<{ unlocked: boolean; already?: boolean; balance?: string }>(`/${id}/unlock`, { method: 'POST', body: { chapterNo } }),
  buy: (id: string) => authed<{ unlocked: boolean; already?: boolean; balance?: string }>(`/${id}/buy`, { method: 'POST' }),
  /** `percent` is 0 to 100. The server keeps a 0 to 1 share, so a bare percent
   *  would read as "finished" from the first line on. */
  progress: (id: string, chapterNo: number, percent: number, inLibrary?: boolean) =>
    authed<{ ok: boolean }>(`/${id}/progress`, { method: 'PUT', body: { chapterNo, pct: Math.min(1, Math.max(0, percent / 100)), inLibrary } }),
  leaveLibrary: (id: string) => authed<{ ok: boolean }>(`/${id}/library`, { method: 'DELETE' }),
  highlights: (id: string) => authed<{ items: Highlight[] }>(`/${id}/highlights`),
  addHighlight: (id: string, body: { chapterNo: number; para: number; start: number; end: number; text: string; color: HighlightColor; note?: string }) =>
    authed<Highlight>(`/${id}/highlights`, { method: 'POST', body }),
  updateHighlight: (hid: string, body: { note?: string; color?: HighlightColor }) => authed<Highlight>(`/highlights/${hid}`, { method: 'PATCH', body }),
  deleteHighlight: (hid: string) => authed<{ ok: boolean }>(`/highlights/${hid}`, { method: 'DELETE' }),
  assistantContext: (id: string, upTo: number) => authed<{ title: string; author: string; upTo: number; text: string }>(`/${id}/assistant-context`, { params: { upTo } }),
  stats: (id: string) => authed<BookStats>(`/${id}/stats`),
};

/** Highlights as Markdown, built on the device from the reader's own rows. */
export function highlightsMarkdown(book: Book, items: Highlight[], chapterTitles: Record<number, string>): string {
  const lines = [`# ${book.title}`, '', book.byline || book.author.displayName || '', `https://riftn.com/app/book/${book.slug}`, ''];
  let last = 0;
  for (const h of items) {
    if (h.chapterNo !== last) {
      lines.push('', `## ${chapterTitles[h.chapterNo] || `Chapter ${h.chapterNo}`}`, '');
      last = h.chapterNo;
    }
    lines.push(`> ${h.text.replace(/\n+/g, ' ')}`);
    if (h.note) lines.push('', h.note);
    lines.push('');
  }
  return lines.join('\n');
}

/** The server's sentence for a refused request, or null for a network failure. */
export function bookErrorText(err: unknown): string | null {
  const e = err as { message?: string; httpStatus?: number } | null;
  if (!e?.httpStatus || !e.message || /^[a-z_]+$/.test(e.message)) return null;
  return e.message;
}
