/** Everything the create post page can make, in the order of its type row. */
export const CREATE_TYPES = [
  'post', 'photos', 'video', 'short', 'song', 'poll', 'quiz', 'comic', 'article', 'live', 'stage', 'story', 'status', 'nft',
] as const;
export type CreateType = (typeof CREATE_TYPES)[number];

/** What a quote can be: the original goes out with words, a live or an article. */
export const QUOTE_TYPES: readonly CreateType[] = ['post', 'live', 'article'];

/** Made by their own maker, not by the post form. */
export const OWN_MAKER: ReadonlySet<CreateType> = new Set(['story', 'status', 'nft']);

/** Longest video that still goes out as a Short, in seconds. */
export const SHORT_MAX_SECONDS = 90;

export const isCreateType = (value: unknown): value is CreateType =>
  typeof value === 'string' && (CREATE_TYPES as readonly string[]).includes(value);

/** The page's own address: /app/upload, and /upload in the Immersive shell. */
export const isUploadPath = (path: string) => /^(\/app)?\/upload\/?$/.test(path);

/** Types whose words sit in the side column, and what the empty box says there. */
export const WORDS_LABEL: Partial<Record<CreateType, [string, string]>> = {
  video: ['createPage.words.video', 'Add a description'],
  short: ['createPage.words.short', 'Add a caption'],
  poll: ['createPage.words.poll', 'Say more (optional)'],
  quiz: ['createPage.words.with', 'Say something with it (optional)'],
  comic: ['createPage.words.with', 'Say something with it (optional)'],
  live: ['createPage.words.live', 'What is it about?'],
  stage: ['createPage.words.live', 'What is it about?'],
};
