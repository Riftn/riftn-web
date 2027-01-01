import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useRequestTips } from '@/hooks/use-request-tips';

const mocks = vi.hoisted(() => ({ read: vi.fn(), on: true }));
vi.mock('@/lib/api/dehub/app-tokens', () => ({ getRequestTips: mocks.read }));
vi.mock('@/hooks/use-app-tokens', () => ({ useAppTokensEnabled: () => mocks.on }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xABC' }) }));

const show = () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, ...renderHook(() => ({ a: useRequestTips('a'), b: useRequestTips('b'), c: useRequestTips('c') }), { wrapper }) };
};

beforeEach(() => {
  mocks.on = true;
  mocks.read.mockReset().mockResolvedValue({
    needed: 50,
    requests: { a: { open: true, total: 100, mine: false }, b: { open: false, total: 0, mine: false, shipped: 41 } },
  });
});

it('reads a page of requests in one go and moves the figure on a tip', async () => {
  const { result } = show();
  await waitFor(() => expect(result.current.a.tips).toMatchObject({ open: true, total: 100 }));
  expect(mocks.read).toHaveBeenCalledTimes(1);
  expect(mocks.read).toHaveBeenCalledWith(['a', 'b', 'c']);
  expect(result.current.b.tips).toMatchObject({ open: false, shipped: 41, needed: 50 });
  expect(result.current.c.tips).toBeNull();
  act(() => result.current.a.addTip(25));
  await waitFor(() => expect(result.current.a.tips).toMatchObject({ total: 125, mine: true }));
});

it('shows no tips while Tokens are off', async () => {
  mocks.on = false;
  const { result } = show();
  await new Promise(resolve => setTimeout(resolve, 80));
  expect(mocks.read).not.toHaveBeenCalled();
  expect(result.current.a.tips).toBeNull();
});

it('ignores a stale total delivered after a successful tip', async () => {
  const { client, result } = show();
  await waitFor(() => expect(result.current.a.tips?.total).toBe(100));
  let finish!: (value: unknown) => void;
  mocks.read.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const pending = client.refetchQueries({ queryKey: ['request-tips', 'a'] });
  await waitFor(() => expect(mocks.read).toHaveBeenCalledTimes(2));
  act(() => result.current.a.addTip(25));
  finish({ needed: 50, requests: { a: { open: true, total: 100, mine: false } } });
  await pending;
  await waitFor(() => expect(result.current.a.tips?.total).toBe(125));
});
