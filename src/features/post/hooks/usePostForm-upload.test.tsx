import type { ChangeEvent } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import * as savedDrafts from '../lib/saved-drafts';
import { usePostForm } from './usePostForm';

const { account, getPostQuota, error } = vi.hoisted(() => ({
  account: { address: 'first', badgeBalance: 0 },
  getPostQuota: vi.fn(),
  error: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', async importOriginal => ({
  ...await importOriginal<typeof import('@/contexts/AuthContext')>(), useAuth: () => ({ user: account }),
}));
vi.mock('react-router-dom', async importOriginal => ({
  ...await importOriginal<typeof import('react-router-dom')>(), useNavigate: () => vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error, success: vi.fn() } }));
vi.mock('@/lib/api/dehub', () => ({ getPostQuota }));
vi.mock('@/hooks/use-creator-plans', () => ({ useCreatorPlansLite: () => ({ planIds: [] }) }));
vi.mock('@/hooks/use-app-tokens', () => ({ APP_TOKENS_QUERY_KEY: 'app-tokens-me', useAppTokensConfig: () => ({ data: { enabled: false } }) }));
vi.mock('@/hooks/use-mint-storage', () => ({ useMintStorage: () => ({ quote: null, loading: false }) }));
vi.mock('@/hooks/use-posting-chain', () => ({ usePostingChain: () => ({ chainId: 1 }) }));
vi.mock('@/hooks/use-optimistic-posts', () => ({ useOptimisticPosts: () => ({}) }));
vi.mock('../lib/draft-video', () => ({
  startDraftVideo: () => ({ getSnapshot: () => null, subscribe: () => () => {}, abort: () => {} }),
}));
vi.mock('@/lib/post-quota-settle', () => ({ flushPendingSettlements: async () => {} }));

it('uses the current account allowance when a video is picked after the composer opens', async () => {
  const gb = 1024 ** 3;
  const cobra = { tier: 'King Cobra', mediaBytesPerDay: 1.5 * gb };
  let resolveQuota!: (quota: typeof cobra) => void;
  getPostQuota.mockImplementationOnce(() => new Promise(resolve => { resolveQuota = resolve; }));
  const { result, rerender } = renderHook(() => usePostForm(() => {}));
  await waitFor(() => expect(getPostQuota).toHaveBeenCalledOnce());

  function select(size: number) {
    const video = Object.defineProperty(new File([], 'video.mp4', { type: 'video/mp4' }), 'size', { value: size });
    const target = { files: [video], value: 'video.mp4' };
    return act(() => result.current.actions.handleVideoSelect({ target } as unknown as ChangeEvent<HTMLInputElement>));
  }
  // A metadata error ends the decoder's work after the picker has accepted the file.
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event('error'));
  });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:test'; }
    static revokeObjectURL() {}
  });
  try {
    await select(gb + 1);
    expect(result.current.state.media).toHaveLength(0);
    await act(async () => resolveQuota(cobra));
    await select(1.5 * gb + 1);
    expect(result.current.state.media).toHaveLength(0);
    await select(1.5 * gb);
    expect(result.current.state.media[0]?.file.size).toBe(1.5 * gb);
    act(() => result.current.actions.removeMedia(0));
    account.address = 'second';
    getPostQuota.mockImplementation(() => new Promise(() => {}));
    rerender();
    await select(gb + 1);
    expect(result.current.state.media).toHaveLength(0);
    account.badgeBalance = 250_000;
    rerender();
    await select(1.5 * gb);
    expect(result.current.state.media[0]?.file.size).toBe(1.5 * gb);
    act(() => result.current.actions.removeMedia(0));
    const files = ['a', 'b', 'c', 'd'].map(name => new File([], name + '.mp4', { type: 'video/mp4' }));
    const target = { files, value: 'a.mp4' };
    await act(() => result.current.actions.handleVideoSelect({ target } as unknown as ChangeEvent<HTMLInputElement>));
    expect(target.value).toBe('');
    expect(result.current.state.media[0]?.file).toBe(files[0]);
    expect(result.current.state.extraVideos.map(clip => clip.file.name)).toEqual(['b.mp4', 'c.mp4', 'd.mp4']);
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

it('keeps one copy of a synced draft after reopening and clears it when deleted', async () => {
  const saved = {
    id: '32667e3c-f892-4c33-b8b5-a5e25d17a7e8',
    text: 'A private draft for later',
    created_at: new Date().toISOString(),
  };
  let exists = false;
  const from = vi.spyOn(supabase, 'from').mockImplementation(() => ({
    select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: exists ? [saved] : [] }) }) }) }),
    insert: () => ({ select: () => ({ single: async () => {
      exists = true;
      return { data: { id: saved.id } };
    } }) }),
    delete: () => ({ eq: async (_column: string, id: string) => {
      if (id === saved.id) exists = false;
      return {};
    } }),
  }) as never);
  const draftsKey = 'guest|post_drafts';
  const originalDrafts = localStorage.getItem(draftsKey);
  localStorage.removeItem(draftsKey);
  try {
    const composer = renderHook(() => usePostForm(() => {}));
    act(() => composer.result.current.actions.setText(saved.text));
    await act(async () => { await composer.result.current.actions.saveDraft(); });
    await waitFor(() => expect(composer.result.current.state.drafts.map(draft => draft.id)).toEqual([saved.id]));
    composer.unmount();

    from.mockClear();
    const reopened = renderHook(() => usePostForm(() => {}));
    await waitFor(() => {
      expect(from).toHaveBeenCalledWith('post_drafts');
      expect(reopened.result.current.state.drafts.map(draft => draft.id)).toEqual([saved.id]);
    });
    act(() => reopened.result.current.actions.deleteDraft(saved.id));
    expect(reopened.result.current.state.drafts).toEqual([]);
    expect(exists).toBe(false);
  } finally {
    if (originalDrafts === null) localStorage.removeItem(draftsKey);
    else localStorage.setItem(draftsKey, originalDrafts);
    from.mockRestore();
  }
});

it('previews embedded MP3 art and lets a custom cover replace both preview and upload bytes', async () => {
  const jpeg = [255, 216, 255, 224, 1, 255, 217];
  const pic = [0, 105, 109, 97, 103, 101, 47, 106, 112, 101, 103, 0, 3, 0, ...jpeg];
  const frame = [65, 80, 73, 67, 0, 0, 0, pic.length, 0, 0, ...pic];
  const bytes = Uint8Array.of(73, 68, 51, 3, 0, 0, 0, 0, 0, frame.length, ...frame);
  const file = new File([bytes], 'song.mp3', { type: 'audio/mpeg' });
  file.slice = (start, end) => ({ arrayBuffer: async () => bytes.slice(start, end).buffer }) as Blob;
  const custom = new Blob(['custom'], { type: 'image/png' });
  const audio = { duration: 30, onloadedmetadata: async () => {} };
  vi.stubGlobal('Audio', class { constructor() { return audio; } });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL(blob: Blob) { return blob === file ? 'blob:song' : 'blob:art'; }
    static revokeObjectURL() {}
  });
  vi.stubGlobal('fetch', async () => ({ blob: async () => custom }));
  try {
    const { result } = renderHook(() => usePostForm(() => {}));
    const target = { files: [file], value: file.name };
    act(() => result.current.actions.handleAudioSelect({ target } as unknown as ChangeEvent<HTMLInputElement>));
    await act(async () => { await audio.onloadedmetadata(); });
    expect(result.current.state.media[0]).toMatchObject({
      thumbnail: 'blob:art', thumbnailBlob: { type: 'image/jpeg', size: jpeg.length }, isAutoThumbnail: true,
    });
    await act(async () => { await result.current.actions.addThumbnailToMedia(0, 'blob:custom'); });
    expect(result.current.state.media[0]).toMatchObject({ thumbnail: 'blob:custom', isAutoThumbnail: false });
    expect(result.current.state.media[0].thumbnailBlob).toBe(custom);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([null, 'new', 'old'])('waits for a replacement draft before deleting the original (%s)', async id => {
  getPostQuota.mockImplementationOnce(() => new Promise(() => {}));
  let finish!: (value: string | null) => void;
  const pending = new Promise<string | null>(resolve => { finish = resolve; });
  const insert = vi.spyOn(savedDrafts, 'saveDraftToDb').mockReturnValue(pending);
  const remove = vi.spyOn(savedDrafts, 'deleteDraftFromDb').mockResolvedValue(undefined);
  const load = vi.spyOn(savedDrafts, 'loadDraftsFromDb').mockResolvedValue([]);
  const backup = vi.spyOn(savedDrafts, 'saveDraftsLocal').mockReturnValue(true);
  try {
    const { result } = renderHook(() => usePostForm(() => {}));
    await act(async () => { expect(await result.current.actions.saveDraft(undefined, 'old')).toBe(true); });
    expect(insert).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    await act(async () => { finish(id); await pending; });
    if (id === 'new') expect(remove).toHaveBeenCalledWith('old', account.address);
    else expect(remove).not.toHaveBeenCalled();
  } finally {
    for (const mock of [insert, remove, load, backup]) mock.mockRestore();
  }
});

it('does not send a reopened draft to the previous lists or subscriber groups', async () => {
  const load = vi.spyOn(savedDrafts, 'loadDraftsFromDb').mockResolvedValue([]);
  try {
    const { result } = renderHook(() => usePostForm(() => {}));
    const draft = { id: 'old', text: 'one', createdAt: new Date(), hasImage: false, hasVideo: false, hasAudio: false };
    const listAudience = { lists: ['friends'], except: [{ address: '0x1', name: 'Ann' }] };
    await act(async () => result.current.actions.loadDraft({
      ...draft, payload: { visibility: 'lists', listAudience, isSubscribersOnly: true, shareGroups: ['group'] },
    }));
    expect(result.current.state.listAudience).toEqual(listAudience);
    expect(result.current.state.shareGroups).toEqual(['group']);
    await act(async () => result.current.actions.loadDraft({ ...draft, id: 'next', text: 'two' }));
    expect(result.current.state.visibility).toBe('lists');
    expect(result.current.state.listAudience).toEqual({ lists: [], except: [] });
    expect(result.current.state.shareGroups).toEqual([]);
    for (const payload of [
      { isSubscribersOnly: 'false', shareGroups: ['group'] },
      { isSubscribersOnly: true, shareGroups: ['group', null] },
    ]) {
      await act(async () => result.current.actions.loadDraft({ ...draft, payload: JSON.parse(JSON.stringify(payload)) }));
      expect(result.current.state.shareGroups).toEqual([]);
    }
    const incomplete = JSON.parse('{"visibility":"lists","listAudience":{"lists":["friends"]}}');
    await act(async () => result.current.actions.loadDraft({ ...draft, payload: incomplete }));
    expect(result.current.state.listAudience).toEqual({ lists: [], except: [] });
  } finally {
    load.mockRestore();
  }
});

it('keeps both offline drafts when two saves finish in the same tick', async () => {
  const key = 'guest|post_drafts';
  const original = localStorage.getItem(key);
  localStorage.removeItem(key);
  vi.spyOn(savedDrafts, 'loadDraftsFromDb').mockResolvedValue([]);
  vi.spyOn(savedDrafts, 'saveDraftToDb').mockResolvedValue(null);
  vi.spyOn(Date, 'now').mockReturnValue(1730000000000);
  try {
    const { result } = renderHook(() => usePostForm(() => {}));
    await act(async () => {
      result.current.actions.saveDraft({ body: 'first', title: 'A' });
      result.current.actions.saveDraft({ body: 'second', title: 'B' });
    });
    const drafts = result.current.state.drafts;
    expect(drafts.map(draft => draft.articleBody)).toEqual(['second', 'first']);
    expect(new Set(drafts.map(draft => draft.id)).size).toBe(2);
    expect(savedDrafts.loadDraftsLocal(key).map(draft => draft.id)).toEqual(drafts.map(draft => draft.id));
  } finally {
    vi.restoreAllMocks();
    if (original === null) localStorage.removeItem(key);
    else localStorage.setItem(key, original);
  }
});

it.each([null, 'replacement'])('waits for a durable copy when storage refuses the article (%s)', async id => {
  const key = 'guest|post_drafts';
  const original = localStorage.getItem(key);
  localStorage.setItem(key, JSON.stringify([{ id: 'old', text: 'original', createdAt: new Date() }]));
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (k === key) throw new DOMException('full', 'QuotaExceededError');
    write.call(this, k, v);
  });
  vi.spyOn(savedDrafts, 'loadDraftsFromDb').mockResolvedValue([]);
  const remove = vi.spyOn(savedDrafts, 'deleteDraftFromDb').mockResolvedValue(undefined);
  let finish!: (value: string | null) => void;
  const insert = vi.spyOn(savedDrafts, 'saveDraftToDb').mockReturnValue(new Promise(resolve => { finish = resolve; }));
  try {
    const { result } = renderHook(() => usePostForm(() => {}));
    const article = { body: 'unsent', title: 'edited', imageData: 'data:image/jpeg;base64,AQ==' };
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.actions.saveDraft(article, 'old'); });
    expect(result.current.state.drafts.map(d => d.id)).toEqual(['old']);
    expect(insert.mock.calls[0][1].articleImageData).toBe(article.imageData);
    expect(remove).not.toHaveBeenCalled();
    await act(async () => { finish(id); expect(await pending).toBe(Boolean(id)); });
    expect(result.current.state.drafts.map(d => d.id)).toEqual([id ?? 'old']);
    expect(remove).toHaveBeenCalledTimes(id ? 1 : 0);
    if (!id) {
      vi.mocked(Storage.prototype.setItem).mockRestore();
      await act(async () => { expect(await result.current.actions.saveDraft(article, 'old')).toBe(true); });
      expect(savedDrafts.loadDraftsLocal(key)[0].articleImageData).toBe(article.imageData);
    }
  } finally {
    vi.restoreAllMocks();
    if (original === null) localStorage.removeItem(key);
    else localStorage.setItem(key, original);
  }
});
