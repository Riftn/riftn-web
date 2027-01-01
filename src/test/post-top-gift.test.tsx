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
import { addPostTip, biggerGift, topGiftOf, usePostTipCount } from '@/hooks/use-post-tip-count';
import { wearPostGift } from '@/lib/post-gift';

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrap = (children: ReactNode, queryClient = client()) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const worn = (post: Element) => post.querySelector('[data-tip-gift]')?.getAttribute('data-tip-gift') ?? null;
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

describe("a post's biggest gift, in the diamond's place", () => {
  it('rechecks a cached diamond when the feed already shows 100 on post 12593', async () => {
    const cache = client();
    cache.setQueryData(['post-top-gift', '12593'], null);
    cache.setQueryData(['post-tip-count', '12593'], 100);
    rows.list = [{ token_id: '12593', amount: 100 }];
    render(wrap(<Counted id="12593" />, cache));
    await settle();
    await settle();
    expect(worn(document.querySelector('[data-tip-post="12593"]')!)).toBe('rose');
    expect(rows.asked).toBe(1);
  });

  it('uses the post id without a token prop and never turns two 50s into a rose', async () => {
    rows.list = [{token_id:'76',amount:50},{token_id:'76',amount:50},{token_id:'77',amount:100}];
    render(wrap(<><ActionBar postId="76" tipCount={100} onTip={() => {}} />
      <ActionBar postId="77" tipCount={100} onTip={() => {}} /></>));
    await settle();
    await settle();
    expect(worn(document.querySelector('[data-tip-post="76"]')!)).toBeNull();
    expect(worn(document.querySelector('[data-tip-post="77"]')!)).toBe('rose');
  });

  it('upgrades a cached rose when another viewer sends a larger gift', async () => {
    const cache = client();
    cache.setQueryData(['post-top-gift','78'], 'rose');
    cache.setQueryData(['post-tip-count','78'], 100);
    rows.list = [{token_id:'78',amount:100},{token_id:'78',amount:1000}];
    render(wrap(<ActionBar tokenId={78} postId="78" tipCount={1100} onTip={() => {}} />,cache));
    await settle();
    await settle();
    expect(worn(document.querySelector('[data-tip-post="78"]')!)).toBe('heart');
  });

  it('is the one the richest tip bought, and a tip under the smallest gift is none', () => {
    expect(topGiftOf([100, 25_000, 1_000])).toBe('bouquet');
    expect(topGiftOf([99, 5, 0])).toBeNull();
    expect(topGiftOf([])).toBeNull();
    expect(biggerGift('rose', 'bouquet')).toBe('bouquet');
    expect(biggerGift('bouquet', 'rose')).toBe('bouquet');
    expect(biggerGift(null, undefined)).toBeUndefined();
  });

  it('shows to everyone, in one query with the count, and a post without gifts keeps its diamond', async () => {
    rows.list = [{ token_id: '41', amount: 100 }, { token_id: '41', amount: 25_000 }, { token_id: '42', amount: 1_000 }, { token_id: '43', amount: 20 }];
    render(wrap(<><Counted id="41" /><Counted id="42" /><Counted id="43" /></>));
    await settle();
    await settle();
    expect(rows.asked).toBe(1);
    const posts = Array.from(document.querySelectorAll('[data-tip-post]'));
    expect(posts.map(worn)).toEqual(['bouquet', 'heart', null]);
    expect(posts.map((post) => post.querySelectorAll('img').length)).toEqual([1, 1, 0]);
    expect(posts[0].textContent).toContain('25.1K');
  });

  it('wins over a smaller gift this viewer sent', async () => {
    rows.list = [{ token_id: '51', amount: 1_000 }, { token_id: '51', amount: 100 }];
    wearPostGift('51', 'rose');
    render(wrap(<Counted id="51" />));
    await settle();
    await settle();
    expect(worn(document.querySelector('[data-tip-post]')!)).toBe('heart');
  });

  it('changes the moment a bigger gift is sent, and only then', () => {
    const queryClient = client();
    queryClient.setQueryData(['post-top-gift', '61'], 'heart');
    queryClient.setQueryData(['post-tip-count', '61'], 1_000);
    addPostTip(queryClient, '61', 100);
    expect(queryClient.getQueryData(['post-top-gift', '61'])).toBe('heart');
    addPostTip(queryClient, '61', 25_000);
    expect(queryClient.getQueryData(['post-top-gift', '61'])).toBe('bouquet');
    expect(queryClient.getQueryData(['post-tip-count', '61'])).toBe(26_100);
    addPostTip(queryClient, '62', 300);
    expect(queryClient.getQueryData(['post-top-gift', '62'])).toBe('star');
  });
});
