import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, enc, inArea, limit, media, query, requestId, stop, success, text, tool, unwrap, when } from './account-mcp-kit.js';
import { only, person } from './account-mcp-shape.js';

/** Books and series: find, read, write and publish them chapter by chapter. Buying is a payment. */

const bookId = z.string().regex(/^[a-f0-9]{24}$/i), slug = z.string().trim().max(300).describe('The slug or link of a book.');
const slugOf = value => { const found = value.replace(/^https:\/\/[^/]+\/(app\/)?book\//, '').split(/[/?#]/)[0]; if (!/^[\p{L}\p{N}-]{1,200}$/u.test(found)) throw stop('Give the slug or link of the book.'); return found; };
const writer = a => a && person({ username: a.username, displayName: a.displayName, address: a.address });
const book = b => only({ book_id: b.id, slug: b.slug, title: b.title, about: b.description?.slice(0, 600), by: b.byline || writer(b.author), genres: b.genres, chapters: b.chapterCount, minutes: b.readMinutes, status: b.status === 'published' ? undefined : b.status, age: b.ageRating === 'all' ? undefined : b.ageRating,
  price_tokens: b.mode === 'free' ? 'free' : only({ whole_book: b.bookPrice, one_chapter: b.chapterSale || b.mode === 'serial' ? b.earlyPrice : undefined, free_chapters: b.freeChapters }), readers: b.readers, last_chapter_at: b.lastChapterAt, url: `${ORIGIN}/book/${b.slug}` });

inArea('books');
tool('riftn_books', 'Find books', 'Browse and search books and series, list the ones the person wrote with `mine`, or read one book\'s page with its chapter list by slug.', {
  search: text(100).optional(), genre: text(40).optional(), mine: z.boolean().default(false), book: slug.optional(), limit,
}, SCOPE.read, async (a, ctx) => {
  if (a.book) {
    const found = unwrap(await api(ctx, `/books/b/${enc(slugOf(a.book))}`));
    return success(only({ ...book(found.book), about: found.book.description, chapter_list: found.chapters.map(c => only({ no: c.no, title: c.title, minutes: c.readMinutes, open: c.access === 'free' || c.access === 'owned' ? undefined : c.access, free_at: c.freeAt, status: c.status === 'published' ? undefined : c.status, out_at: c.releasedAt })), next_chapter_at: found.nextRelease, my_place: found.progress, in_library: found.inLibrary || undefined, owned: found.viewer?.wholeBook || undefined, mine: found.viewer?.isAuthor || undefined }));
  }
  if (a.mine) return success({ books: (unwrap(await api(ctx, '/books/mine')).items || []).map(row => book(row.book ?? row)) });
  if (a.search || a.genre) return success({ books: (unwrap(await api(ctx, `/books/list?${query({ q: a.search, genre: a.genre, limit: a.limit })}`)).items || []).map(row => book(row.book ?? row)) });
  const home = unwrap(await api(ctx, '/books/home')), list = rows => (rows || []).slice(0, a.limit).map(row => book(row.book ?? row));
  return success(only({ continue_reading: list(home.continue), popular: list(home.top), new: list(home.fresh), series: list(home.serials), classics: list(home.classics), genres: home.genres }));
}, { read: true, others: true });
tool('riftn_read_book', 'Read a book chapter', 'Read one chapter. A locked chapter gives a preview and its price; unlock it with riftn_prepare_payment.', {
  book: slug, chapter: z.number().int().min(1).max(100000).default(1),
}, SCOPE.read, async (a, ctx) => {
  const found = unwrap(await api(ctx, `/books/b/${enc(slugOf(a.book))}/c/${a.chapter}`)), c = found.chapter;
  return success(only({ title: found.book.title, by: found.book.byline || writer(found.book.author), chapter: c.no, chapter_title: c.title, locked: c.locked || undefined, price_tokens: c.locked ? c.price : undefined, free_at: c.freeAt, text: c.body ?? c.preview, next: found.next && only({ chapter: found.next.no, title: found.next.title }), url: `${ORIGIN}/book/${found.book.slug}/${c.no}` }));
}, { read: true, others: true });
tool('riftn_write_book', 'Create or change my book', 'Start a book or series as a private draft, change it, or publish it. Leave book_id out to start a new one. Prices are in Tokens. Reuse request_id on retries.', {
  request_id: requestId, book_id: bookId.optional(), title: text(140).optional(), about: text(2000).optional(), genres: z.array(text(40)).max(5).optional(), language: z.string().regex(/^[a-z]{2,3}$/).optional(), kind: z.enum(['serial', 'book', 'free']).optional().describe('serial: chapters over time. book: sold as a whole. free: free for everyone.'),
  free_chapters: z.number().int().min(0).max(1000).optional(), chapter_tokens: z.number().int().min(0).max(100000).optional(), book_tokens: z.number().int().min(1).max(1_000_000).optional(), free_after_days: z.number().int().min(-1).max(365).optional().describe('When a paid chapter becomes free. -1: never.'), schedule: text(80).optional(), age: z.enum(['all', 'teen', '18']).optional(), written_with_ai: z.boolean().optional(), cover_url: media.optional(), status: z.enum(['draft', 'published', 'hidden']).optional(),
}, SCOPE.social, async (a, ctx) => ctx.once('book', a.request_id, a, async () => {
  const fields = only({ title: a.title, description: a.about, genres: a.genres, language: a.language, mode: a.kind ?? (ctx.chatgpt && !a.book_id ? 'free' : undefined), freeChapters: a.free_chapters, earlyPrice: a.chapter_tokens, bookPrice: a.book_tokens, freeAfterDays: a.free_after_days, schedule: a.schedule, ageRating: a.age, aiWritten: a.written_with_ai, coverUrl: a.cover_url, status: a.status });
  if (!Object.keys(fields).length) throw stop('Say what to change.');
  if (!a.book_id && !a.title) throw stop('A new book needs a title.');
  const saved = unwrap(await (a.book_id ? api(ctx, `/books/${a.book_id}`, 'PATCH', fields) : api(ctx, '/books', 'POST', fields)));
  return success({ saved: true, ...(saved?.id ? book(saved) : { book_id: a.book_id }) });
}), { destructive: true, open: true, chatgpt: { age: ['all', 'teen'], kind: null } });
tool('riftn_write_chapter', 'Write a chapter', 'Add a chapter to a book you own, change one by its number, or delete one. New chapters are drafts unless you set status to published. Readers are told when a published chapter comes out. Reuse request_id on retries.', {
  request_id: requestId, book_id: bookId, chapter: z.number().int().min(1).max(100000).optional().describe('Leave out to add the next one.'), title: text(160).optional(), text: z.string().trim().min(1).max(50_000).optional(), status: z.enum(['draft', 'published']).optional(), release_at: when.optional(), delete: z.boolean().default(false),
}, SCOPE.social, async (a, ctx) => ctx.once('chapter', a.request_id, a, async () => {
  const path = `/books/${a.book_id}/chapters`;
  if (a.delete) {
    if (!a.chapter) throw stop('Say which chapter to delete.');
    await api(ctx, `${path}/${a.chapter}`, 'DELETE');
    return success({ deleted: true, chapter: a.chapter });
  }
  if (!a.chapter && !a.text) throw stop('A new chapter needs text.');
  const fields = only({ title: a.title, body: a.text, status: a.status ?? (a.chapter ? undefined : 'draft'), releasedAt: a.release_at });
  if (!Object.keys(fields).length) throw stop('Say what to change.');
  const saved = unwrap(await (a.chapter ? api(ctx, `${path}/${a.chapter}`, 'PATCH', fields) : api(ctx, path, 'POST', fields)));
  return success(only({ saved: true, chapter: saved?.no ?? a.chapter, title: saved?.title, words: saved?.words, status: fields.status, release_at: saved?.releasedAt }));
}), { destructive: true, open: true });
