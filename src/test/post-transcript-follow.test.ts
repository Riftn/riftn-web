// @vitest-environment node
/** The words of a post are as reachable as the post, also after it changed. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { visibilityForPost as visibility } from '../../supabase/functions/_shared/transcript-visibility';
import { nextBatch, visibilityChanges } from '../../supabase/functions/auto-transcribe/follow-posts';

vi.mock('npm:@supabase/supabase-js@2', () => ({ createClient: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); });

/** Posts arrive with many more fields than the rule reads. */
const visibilityForPost = (post: object) => visibility(post as Parameters<typeof visibility>[0]);

describe('a post\'s own settings', () => {
  it('opens the words of an open post', () => {
    expect(visibilityForPost({ tokenId: 1 })).toBe('public');
    expect(visibilityForPost({ visibility: 'public', streamInfo: { isPayPerView: false, isLockContent: false, isAddBounty: true }, plansDetails: [] })).toBe('public');
    // A hold gate without an amount locks nothing (src/lib/content-gate.ts).
    expect(visibilityForPost({ streamInfo: { isLockContent: true } })).toBe('public');
  });
  it.each([
    ['pay per view', { streamInfo: { isPayPerView: true, payPerViewAmount: 1000 } }],
    ['hold to view', { streamInfo: { isLockContent: true, lockContentAmount: 500 } }],
    ['subscribers', { plansDetails: [{ id: '1' }] }],
    ['a private live', { streamInfo: { isPrivateLive: true } }],
    ['followers only', { visibility: 'followers' }],
    ['hidden', { isHidden: true }],
    ['blocked', { contentRating: 'blocked' }],
    ['paid and mature', { contentRating: 'mature', streamInfo: { isPayPerView: true } }],
  ])('keeps the words of a post private when it is for %s', (_name, post) => {
    expect(visibilityForPost(post)).toBe('private');
  });
  it('keeps mature words to signed-in people', () => {
    expect(visibilityForPost({ contentRating: 'mature' })).toBe('members');
  });
});

describe('what a visitor can still open', () => {
  const answer = async (response: () => Response | Promise<never>) => {
    vi.resetModules();
    vi.stubGlobal('Deno', { env: { get: () => undefined } });
    vi.stubGlobal('fetch', vi.fn(async () => response()));
    const path = '../../supabase/functions/_shared/transcripts';
    return (await import(/* @vite-ignore */ path)).currentVisibility('7');
  };
  it('follows the post, and closes with it', async () => {
    expect(await answer(() => Response.json({ result: { tokenId: 7 } }))).toBe('public');
    expect(await answer(() => new Response('{}', { status: 404 }))).toBe('private');
    expect(await answer(() => Response.json({ error: 'This content is from a private account.' }, { status: 403 }))).toBe('private');
  });
  it('changes nothing while the API is not answering', async () => {
    expect(await answer(() => new Response('busy', { status: 503 }))).toBeNull();
    expect(await answer(() => new Response('<html>blocked</html>', { status: 403 }))).toBeNull();
    expect(await answer(() => Promise.reject(new Error('offline')))).toBeNull();
  });
});

describe('the pass over finished transcripts', () => {
  const QUARTER = 15 * 60 * 1000;
  it('reaches every row, one stretch per run', () => {
    const starts = Array.from({ length: 4 }, (_, run) => nextBatch(230, 60, run * QUARTER)[0]);
    expect([...starts].sort((a, b) => a - b)).toEqual([0, 60, 120, 180]);
    expect(nextBatch(0, 60)).toEqual([0, 59]);
  });
  it('writes only what moved, in both directions', () => {
    expect(visibilityChanges([
      { id: 'same', held: 'public', now: 'public' },
      { id: 'gone', held: 'public', now: 'private' },
      { id: 'back', held: 'private', now: 'public' },
      { id: 'unknown', held: 'public', now: null },
    ])).toEqual([{ id: 'gone', now: 'private' }, { id: 'back', now: 'public' }]);
  });
  it('does not believe that every post is gone at once', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: String(i), held: 'public', now: 'private' }));
    expect(visibilityChanges(rows)).toEqual([]);
    expect(visibilityChanges(rows.slice(0, 3))).toHaveLength(3);
  });
});
