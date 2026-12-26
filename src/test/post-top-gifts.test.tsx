import { cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const rows = vi.hoisted(() => ({ list: [] as Array<{ token_id: string; amount: number }>, asked: 0 }));

vi.mock('@/integrations/supabase/client', () => {
  const query = {
    select: () => query,
    in: () => query,
    is: () => query,
    eq: () => query,
    order: () => query,
    then: (done: (answer: { data: typeof rows.list; error: null }) => void) => { rows.asked += 1; done({ data: rows.list, error: null }); },
  };
  return { supabase: { from: () => query } };
});
vi.mock('@/lib/api/dehub', () => ({ voteOnPost: vi.fn(), reactToPost: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, walletAddress: null, openLoginModal: vi.fn() }),
}));
vi.mock('@/hooks/use-engagement-weight', () => ({ useEngagementWeight: () => 1 }));
vi.mock('@/hooks/use-link-copy-count', () => ({
  usePostLinkCopyCount: () => ({ data: 0 }),
  useLinkCopyFloor: () => 0,
  useTrackPostLinkCopy: () => vi.fn(),
}));
vi.mock('@/components/app/cards/PostUtilityButtons', () => ({ PostUtilityButtons: () => null }));

import { ActionBar } from '@/components/app/cards/ActionBar';
import { addPostTip, topGiftsOf, usePostTipCount } from '@/hooks/use-post-tip-count';
import { wearPostGift } from '@/lib/post-gift';

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrap = (children: ReactNode, queryClient = client()) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const shown = () => Array.from(document.querySelectorAll('[data-tip-top-gifts] img')).map((img) => img.getAttribute('src')!.replace(/^.*\/([\w-]+)\.webp.*$/, '$1'));
const settle = () => new Promise((done) => setTimeout(done, 90));

function Counted({ id }: { id: string }) {
  const { data } = usePostTipCount(id);
  return <ActionBar postId={id} tokenId={Number(id)} tipCount={data} onTip={() => {}} />;
}

afterEach(() => {
  cleanup();
  rows.list = [];
  rows.asked = 0;
  try { localStorage.clear(); } catch { /* storage may be unavailable */ }
});

describe('the gifts a post was given, beside its tip count', () => {
  it('names the biggest three, richest first, each once', () => {
    expect(topGiftsOf([100, 25_000, 1_000, 100, 1_200, 300])).toEqual(['bouquet', 'heart', 'star']);
    expect(topGiftsOf([800, 900])).toEqual(['rocket', 'posy']);
  });

  it('counts a tip under the smallest gift as no gift', () => {
    expect(topGiftsOf([99, 5, 0])).toEqual([]);
    expect(topGiftsOf([])).toEqual([]);
  });

  it('shows them to everyone, in one query with the count', async () => {
    rows.list = [{ token_id: '41', amount: 100 }, { token_id: '41', amount: 25_000 }, { token_id: '42', amount: 1_000 }];
    render(wrap(<><Counted id="41" /><Counted id="42" /><Counted id="43" /></>));
    await settle();
    await settle();
    expect(rows.asked).toBe(1);
    const posts = Array.from(document.querySelectorAll('[data-tip-post]'));
    expect(posts.map((post) => post.querySelectorAll('[data-tip-top-gifts] img').length)).toEqual([2, 1, 0]);
    expect(posts[0].textContent).toContain('25.1K');
    expect(shown()).toEqual(['bouquet', 'rose', 'heart']);
  });

  it('leaves out the one already in the diamond for whoever sent it', async () => {
    rows.list = [{ token_id: '51', amount: 1_000 }, { token_id: '51', amount: 100 }];
    wearPostGift('51', 'heart');
    render(wrap(<Counted id="51" />));
    await settle();
    await settle();
    expect(document.querySelector('[data-tip-gift]')!.getAttribute('data-tip-gift')).toBe('heart');
    expect(shown()).toEqual(['rose']);
  });

  it('adds a gift the moment it is sent, keeps the richest three, and ignores a small tip', () => {
    const queryClient = client();
    queryClient.setQueryData(['post-top-gifts', '61'], ['heart', 'star', 'rose']);
    queryClient.setQueryData(['post-tip-count', '61'], 1_400);
    addPostTip(queryClient, '61', 25_000);
    expect(queryClient.getQueryData(['post-top-gifts', '61'])).toEqual(['bouquet', 'heart', 'star']);
    expect(queryClient.getQueryData(['post-tip-count', '61'])).toBe(26_400);
    addPostTip(queryClient, '61', 50);
    expect(queryClient.getQueryData(['post-top-gifts', '61'])).toEqual(['bouquet', 'heart', 'star']);
    addPostTip(queryClient, '62', 300);
    expect(queryClient.getQueryData(['post-top-gifts', '62'])).toEqual(['star']);
  });
});
