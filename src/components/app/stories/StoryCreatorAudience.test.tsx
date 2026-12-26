import { act, renderHook, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useCloseFriends } from './useCloseFriends';
import { StoryCreator } from './StoryCreator';
import { shareMoment } from './story-upload';

const auth = vi.hoisted(() => ({ signedIn: true }));
vi.mock('@/lib/api/dehub/core', () => ({ getAuthToken: () => auth.signedIn ? 'mock' : null }));
vi.mock('@/contexts/AuthContext', async () => ({
  AuthContext: (await import('react')).createContext({ isAuthenticated: true, walletAddress: 'owner' }),
}));
const address = '0x0000000000000000000000000000000000000001';
vi.mock('@/lib/api/dehub/dm', () => ({ searchUsersForDM: async () => ({ items: [{ username: 'alice', address }] }) }));
const closeFriends = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@/lib/api/dehub/stories', () => ({
  getStoryShelf: async () => ({ supportsCustomAudience: true }),
  STORY_LIFETIMES: [24],
  getCloseFriends: closeFriends.get,
  setCloseFriends: closeFriends.set,
}));
vi.mock('@/hooks/use-story-shelf', () => ({ useRefreshStoryShelf: () => vi.fn() }));
vi.mock('@/features/post/components/SoundPicker', () => ({ SoundPicker: () => null }));
vi.mock('./story-compose', () => ({ composePhoto: async () => new Blob(), mentionBoxes: () => [], TEXT_COLORS: ['#fff'], OUT_H: 1920, OUT_W: 1080, PHOTO_LOOKS: { none: 'none' }, PHOTO_BACKDROPS: { blur: null }, backdropCss: () => null }));
vi.mock('./story-upload', () => ({ shareMoment: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, options: { defaultValue: string }) => options.defaultValue }) }));

beforeEach(() => {
  auth.signedIn = true;
  localStorage.setItem('dehub_wallet', 'owner');
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:photo' });
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  vi.mocked(shareMoment).mockClear();
  closeFriends.get.mockReset().mockResolvedValue({ friends: [] });
  closeFriends.set.mockReset().mockImplementation(async (addresses: string[]) => ({ friends: addresses.map(a => ({ address: a, username: 'alice' })) }));
});
afterEach(() => { localStorage.removeItem('dehub_wallet'); localStorage.removeItem('riftn.stories.closeFriends'); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each([['Only selected people', 'selected'], ['Hide from selected people', 'except']])('posts with %s from the web editor', async (label, mode) => {
  closeFriends.get.mockRejectedValue(new Error('offline'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><StoryCreator onClose={vi.fn()} /></QueryClientProvider>);
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Everyone' }));
  fireEvent.click(await screen.findByRole('button', { name: label }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.getByRole('button', { name: 'Share' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: '@ali' } });
  fireEvent.click(await screen.findByRole('button', { name: '@alice' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() => expect(shareMoment).toHaveBeenCalledWith(expect.objectContaining({
    fields: expect.objectContaining({ audience: mode, audienceAddresses: [address] }),
  }), expect.any(Function)));
  view.unmount();
  client.clear();
});

it('posts to Close friends and keeps the list on the account', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><StoryCreator onClose={vi.fn()} /></QueryClientProvider>);
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Everyone' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Close friends' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: '@ali' } });
  fireEvent.click(await screen.findByRole('button', { name: '@alice' }));
  await waitFor(() => expect(closeFriends.set).toHaveBeenCalledWith([address]), { timeout: 2000 });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() => expect(shareMoment).toHaveBeenCalledWith(expect.objectContaining({
    fields: expect.objectContaining({ audience: 'close_friends', audienceAddresses: undefined }),
  }), expect.any(Function)));
  view.unmount();
  client.clear();
});

it('ignores unowned legacy data and makes no writes on load', async () => {
  localStorage.setItem('riftn.stories.closeFriends', JSON.stringify([{ address }]));
  const { result } = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(result.current.closeFriends).toEqual([]));
  expect(closeFriends.set).not.toHaveBeenCalled();
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
});

it('serializes replacements and checks the latest membership again on upload', async () => {
  const { result } = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(result.current.closeFriends).toEqual([]));
  const alice = { address, username: 'alice' } as NonNullable<typeof result.current.closeFriends>[number];
  const bob = { ...alice, address: 'b' };
  let finish!: () => void;
  closeFriends.set.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ friends: [alice, bob] });
  })).mockResolvedValueOnce({ friends: [bob] });
  act(() => result.current.changeCloseFriends([alice, bob]));
  await waitFor(() => expect(closeFriends.set).toHaveBeenCalledTimes(1), { timeout: 2000 });
  act(() => result.current.changeCloseFriends([bob]));
  const confirmation = result.current.confirmCloseFriends();
  expect(closeFriends.set).toHaveBeenCalledTimes(1);
  finish();
  const verify = await confirmation;
  expect(closeFriends.set).toHaveBeenLastCalledWith(['b']);
  closeFriends.get.mockResolvedValueOnce({ friends: [bob] }).mockResolvedValueOnce({ friends: [alice, bob] });
  await expect(verify()).resolves.toBeUndefined();
  await expect(verify()).rejects.toThrow();
  localStorage.setItem('dehub_wallet', 'different');
  await expect(verify()).rejects.toThrow();
});

it('blocks a replacement after a failed read', async () => {
  closeFriends.get.mockRejectedValueOnce(new Error());
  const error = vi.fn();
  const { result } = renderHook(() => useCloseFriends(true, error));
  await waitFor(() => expect(error).toHaveBeenCalled());
  act(() => result.current.changeCloseFriends([]));
  expect(closeFriends.set).not.toHaveBeenCalled();
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
});

it('keeps the editor open after a failed Close Friends removal', async () => {
  closeFriends.get.mockResolvedValue({ friends: [{ address, username: 'alice' }, { address: 'b', username: 'bob' }] });
  closeFriends.set.mockRejectedValue(new Error());
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const onClose = vi.fn();
  const view = render(<QueryClientProvider client={client}><StoryCreator onClose={onClose} /></QueryClientProvider>);
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Everyone' }));
  fireEvent.click(await screen.findByRole('button', { name: /Close friends/ }));
  fireEvent.click(await screen.findByRole('button', { name: '@alice ×' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Share' })); });
  expect(closeFriends.set).toHaveBeenCalledWith(['b']);
  expect(shareMoment).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  view.unmount();
  client.clear();
});

it('rejects a mismatched save response and skips superseded edits', async () => {
  const error = vi.fn();
  const { result } = renderHook(() => useCloseFriends(true, error));
  await waitFor(() => expect(result.current.closeFriends).toEqual([]));
  const alice = { address, username: 'alice' } as NonNullable<typeof result.current.closeFriends>[number];
  closeFriends.set.mockResolvedValue({ friends: [alice, { address: 'extra' }] });
  act(() => result.current.changeCloseFriends([alice, { ...alice, address: 'extra' }]));
  act(() => result.current.changeCloseFriends([alice]));
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
  expect(closeFriends.set).toHaveBeenCalledTimes(1);
  expect(closeFriends.set).toHaveBeenCalledWith([address]);
  expect(error).toHaveBeenCalled();
});

it('does not send a queued edit under another account', async () => {
  const { result } = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(result.current.closeFriends).toEqual([]));
  const alice = { address, username: 'alice' } as NonNullable<typeof result.current.closeFriends>[number];
  act(() => result.current.changeCloseFriends([alice]));
  localStorage.setItem('dehub_wallet', 'different');
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
  expect(closeFriends.set).not.toHaveBeenCalled();
});

it('discards a membership read that completes after an account switch', async () => {
  const error = vi.fn();
  closeFriends.get.mockImplementationOnce(async () => {
    localStorage.setItem('dehub_wallet', 'different');
    return { friends: [{ address }] };
  });
  const { result } = renderHook(() => useCloseFriends(true, error));
  await waitFor(() => expect(error).toHaveBeenCalled());
  expect(result.current.closeFriends).toBeNull();
  expect(closeFriends.set).not.toHaveBeenCalled();
});

it('waits for an unmounted editor and invalidates its queued share after another edit', async () => {
  const alice = { address, username: 'alice' };
  const bob = { address: 'b', username: 'bob' };
  closeFriends.get.mockResolvedValue({ friends: [alice, bob] });
  const first = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(first.result.current.closeFriends).toHaveLength(2));
  const verify = await first.result.current.confirmCloseFriends();
  first.unmount();

  const second = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(second.result.current.closeFriends).toHaveLength(2));
  let finish!: () => void;
  closeFriends.set.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ friends: [alice] });
  }));
  act(() => second.result.current.changeCloseFriends(second.result.current.closeFriends!.slice(0, 1)));
  second.unmount();
  const reopened = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(closeFriends.set).toHaveBeenCalledTimes(1), { timeout: 2000 });
  expect(closeFriends.get).toHaveBeenCalledTimes(2);
  closeFriends.get.mockResolvedValueOnce({ friends: [alice] });
  finish();
  await waitFor(() => expect(reopened.result.current.closeFriends).toHaveLength(1));
  // Even a stale read that matches the original draft must not revive it.
  await expect(verify()).rejects.toThrow();
});

it('rejects a queued share and a delayed edit after logout with a cached profile', async () => {
  closeFriends.get.mockResolvedValue({ friends: [{ address, username: 'alice' }] });
  const { result } = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(result.current.closeFriends).toHaveLength(1));
  const verify = await result.current.confirmCloseFriends();
  auth.signedIn = false;
  await expect(verify()).rejects.toThrow();
  act(() => result.current.changeCloseFriends(result.current.closeFriends!));
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
  expect(closeFriends.set).not.toHaveBeenCalled();
});

it('allows an explicit clear but never shares an empty or partially saved list', async () => {
  closeFriends.get.mockResolvedValue({ friends: [{ address }, { address: 'b' }] });
  closeFriends.set.mockResolvedValueOnce({ friends: [{ address }] }).mockResolvedValueOnce({ friends: [] });
  const { result } = renderHook(() => useCloseFriends(true, vi.fn()));
  await waitFor(() => expect(result.current.closeFriends).toHaveLength(2));
  act(() => result.current.changeCloseFriends(result.current.closeFriends!));
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
  act(() => result.current.changeCloseFriends([]));
  await expect(result.current.confirmCloseFriends()).rejects.toThrow();
  await waitFor(() => expect(closeFriends.set).toHaveBeenLastCalledWith([]), { timeout: 2000 });
});

it.each(['Everyone', 'Followers'])('keeps %s independent of Close Friends availability', async label => {
  closeFriends.get.mockRejectedValue(new Error('offline'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><StoryCreator onClose={vi.fn()} /></QueryClientProvider>);
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Everyone' }));
  if (label === 'Followers') fireEvent.click(await screen.findByRole('button', { name: label }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() => expect(shareMoment).toHaveBeenCalledOnce());
  const [draft] = vi.mocked(shareMoment).mock.calls[0];
  expect(draft.fields.audience).toBe(label.toLowerCase());
  expect(draft.verifyCloseFriends).toBeUndefined();
  expect(closeFriends.set).not.toHaveBeenCalled();
  view.unmount();
  client.clear();
});
