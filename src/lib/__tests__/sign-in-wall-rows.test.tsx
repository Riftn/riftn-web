import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSignInWallForTests, SIGN_IN_WALL_EVENT } from '@/lib/sign-in-wall';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, walletAddress: null }) }));

const { useUnifiedFeed } = await import('@/hooks/use-unified-feed');

/** Loads one page the API answers with its signed-out limit. */
async function readIntoTheWall(sideRow?: boolean) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    status: true, result: [], signInRequired: true, pagination: { page: 1, limit: 50, hasMore: false },
  }))));
  const asked = vi.fn();
  window.addEventListener(SIGN_IN_WALL_EVENT, asked);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const feed = renderHook(() => useUnifiedFeed({ postType: 'video', limit: 50, sideRow }), { wrapper });
  await waitFor(() => expect(feed.result.current.isSuccess).toBe(true));
  expect(feed.result.current.hasNextPage).toBe(false);
  feed.unmount();
  window.removeEventListener(SIGN_IN_WALL_EVENT, asked);
  return asked.mock.calls.length;
}

describe('the signed-out limit', () => {
  afterEach(() => { resetSignInWallForTests(); vi.unstubAllGlobals(); });

  it('asks the reader of a feed to sign in', async () => {
    expect(await readIntoTheWall()).toBe(1);
  });

  it('just ends a row that reads on by itself', async () => {
    expect(await readIntoTheWall(true)).toBe(0);
  });
});
