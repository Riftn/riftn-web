import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const [save, ask] = vi.hoisted(() => [vi.fn(), vi.fn()]);
const person = (n: number) => ({ address: `0x${n}`, username: `p${n}`, displayName: null, avatarImageUrl: null });
const row = (rank: number, total: number) => ({ rank, total, player: person(rank) });
const board = { unit: 'metres', rows: [1, 2, 3, 4, 5, 6].map(rank => row(rank, 7000 - rank * 1000)) };
vi.mock('react-i18next', () => {
  const t = (key: string, more?: { shown?: string }) => more?.shown ? `${more.shown} m` : key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('@/lib/api/dehub/arcade-boards', async actual => ({
  ...await actual<typeof import('@/lib/api/dehub/arcade-boards')>(), afterRun: save, arcadeBoards: async () => ({ 'home-for-christmas': board }),
}));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummaries: async () => [{ address: '0x1', username: 'p1', badgeBalance: 0 }] }));
vi.mock('@/lib/api/dehub/premium', () => ({ getPremiumAmong: async () => new Map([['0x2', 'tick']]) }));
vi.mock('@/lib/ask-sign-in', () => ({ askSignIn: ask }));
vi.mock('@/lib/api/arcade-leaderboard', () => ({ fetchChessLadder: async () => [1, 2, 3, 4, 5, 6, 7].map(n => ({ wallet: `0x${n}`, value: String(1500 - n), detail: [] })) }));
import { useAfterRun } from '@/lib/after-run';

const post = vi.fn();
const game = { postMessage: post } as unknown as Window;
const frame = { current: { contentWindow: game } as HTMLIFrameElement };
const say = (data: object, source: unknown = game) =>
  window.dispatchEvent(Object.defineProperty(new MessageEvent('message', { data: { source: 'hfc', ...data } }), 'source', { value: source }));
const host = (wallet: string | null) => renderHook(({ wallet }) => useAfterRun('hfc', 'home-for-christmas', frame, wallet), { initialProps: { wallet } });

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({ ...board, you: { ...row(12, 1043), player: { ...person(12), address: '0xME' } } });
});

it('saves the run and shows the top 5 with your own place under them', async () => {
  const { unmount } = host('0xme');
  say({ type: 'over', scores: [812, 1043, 'x'] });
  await waitFor(() => expect(post).toHaveBeenCalled());
  expect(save).toHaveBeenCalledWith('home-for-christmas', [812, 1043]);
  const { source, title, rows, signIn } = post.mock.calls[0][0];
  expect([source, title, signIn]).toEqual(['arcade-board', 'arcade.bestScore', undefined]);
  expect(rows.map((r: { rank: number }) => r.rank)).toEqual([1, 2, 3, 4, 5, 12]);
  expect(rows[1].badge).toMatch(/^data:image/);
  expect(rows[5]).toMatchObject({ you: true, apart: true, value: '1,043 m' });
  unmount();
});

it('keeps an earlier best quietly, and listens only to the game', async () => {
  const { unmount } = host('0xme');
  say({ type: 'best', scores: [1043] });
  say({ type: 'over', scores: [99_999] }, window);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledWith('home-for-christmas', [1043]);
  expect(post).not.toHaveBeenCalled();
  unmount();
});

it('signed out, offers to sign in and then saves the same run', async () => {
  const { rerender, unmount } = host(null);
  say({ type: 'over', scores: [812] });
  await waitFor(() => expect(post).toHaveBeenCalled());
  expect(save).not.toHaveBeenCalled();
  expect(post.mock.calls[0][0]).toMatchObject({ signIn: 'arcade.signInForBoard', rows: { length: 5 } });
  say({ type: 'sign-in' });
  expect(ask).toHaveBeenCalled();
  rerender({ wallet: '0xme' });
  await waitFor(() => expect(save).toHaveBeenCalledWith('home-for-christmas', [812]));
  unmount();
});

it('an online game shows its own ladder, and a game against the computer saves nothing', async () => {
  const { unmount } = renderHook(() => useAfterRun('chess-game', 'kings-gambit', frame, '0x7'));
  say({ source: 'chess-game', type: 'best', scores: [9] });
  say({ source: 'chess-game', type: 'over', scores: [] });
  await waitFor(() => expect(post).toHaveBeenCalled());
  const { title, rows, signIn } = post.mock.calls[0][0];
  expect([title, signIn]).toEqual(['arcade.topOnline', undefined]);
  expect(rows[0]).toMatchObject({ name: 'p1', value: '1,499' });
  expect(rows[5]).toMatchObject({ rank: 7, you: true, apart: true });
  expect(save).not.toHaveBeenCalled();
  unmount();
});
