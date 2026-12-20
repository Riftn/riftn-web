import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { isSubscriberGated } from '@/lib/content-gate';
import { isPaidPost, paidPostFields, paidPostForViewer } from '@/lib/paid-post';
import { markTokenUnlocked } from '@/lib/unlocked-tokens-store';
import { usePostUnlock } from './use-post-unlock';

describe('paid post previews', () => {
  beforeEach(() => sessionStorage.clear());

  it('recognizes either paid flag without gating free posts', () => {
    expect(isPaidPost({ is_ppv: true })).toBe(true);
    expect(isPaidPost({ is_ppv: false, streamInfo: { isPayPerView: true } })).toBe(true);
    expect(isPaidPost({ is_ppv: true, streamInfo: { isPayPerView: false } })).toBe(true);
    expect(isPaidPost({ streamInfo: {} })).toBe(false);
    expect(paidPostFields({ is_ppv: true, ppv_price: 2, ppv_currency: 'USDC' })).toEqual(
      { isPPV: true, ppvPrice: 2, ppvCurrency: 'USDC' },
    );
    expect(paidPostFields({ streamInfo: { isPayPerView: true, payPerViewAmount: 5 } })).toEqual(
      { isPPV: true, ppvPrice: 5, ppvCurrency: 'DHB' },
    );
  });

  it('keeps unverified navigation seeds and other accounts behind the preview', () => {
    const seed = { is_ppv: true, isOwner: true, isUnlocked: true };
    expect(paidPostForViewer(seed, 'reader')).toMatchObject({ isOwner: false, isUnlocked: false });
    const paid = { ...seed, paidViewer: 'buyer' };
    expect(paidPostForViewer(paid, 'buyer').isUnlocked).toBe(true);
    expect(paidPostForViewer(paid, 'other').isUnlocked).toBe(false);
    expect(paidPostForViewer(paid, '').isUnlocked).toBe(false);
    expect(paidPostForViewer({ ...seed, is_ppv: false }, '').isUnlocked).toBe(true);
  });

  it('waits for authentication and keeps server flags on the original viewer', () => {
    const post = { id: '7', isPPV: true, isUnlocked: true, creatorId: 'author' };
    const { result, rerender } = renderHook(
      ({ item, viewer, ready }) => usePostUnlock(item, viewer, ready),
      { initialProps: { item: post, viewer: 'buyer', ready: false } },
    );
    expect(result.current.unlocked).toBe(false);
    rerender({ item: post, viewer: 'buyer', ready: true });
    expect(result.current.unlocked).toBe(true);
    rerender({ item: post, viewer: '', ready: false });
    expect(result.current.unlocked).toBe(false);
    rerender({ item: post, viewer: 'other', ready: true });
    expect(result.current.unlocked).toBe(false);
    rerender({ item: post, viewer: 'AUTHOR', ready: true });
    expect(result.current.own).toBe(true);
    rerender({ item: { ...post }, viewer: 'other', ready: true });
    expect(result.current.unlocked).toBe(true);
  });

  it('keeps text authors and confirmed subscribers eligible without granting a purchase', () => {
    const post = { id: '7', author: { id: 'author' }, isPPV: true };
    const { result, rerender } = renderHook(viewer => usePostUnlock(post, viewer, true), { initialProps: 'author' });
    expect(result.current.own).toBe(true);
    rerender('subscriber');
    expect(result.current.own).toBe(false);
    expect(result.current.unlocked).toBe(false);
    expect(isSubscriberGated([{ isPublished: true, alreadySubscribed: true }], false)).toBe(false);
  });

  it('ignores unscoped unlocks and keeps confirmations on the original account and post', () => {
    markTokenUnlocked('7');
    const { result, rerender } = renderHook(
      ({ id, viewer }) => usePostUnlock({ id, isPPV: true }, viewer, true),
      { initialProps: { id: '7', viewer: 'buyer' } },
    );
    expect(result.current.unlocked).toBe(false);
    act(() => result.current.confirmHoldings());
    act(() => result.current.confirmSubscription());
    expect(result.current.subscribed).toBe(true);
    expect(result.current.unlocked).toBe(false);
    const complete = result.current.confirmUnlock;
    rerender({ id: '8', viewer: 'buyer' });
    act(() => complete());
    expect(result.current.unlocked).toBe(false);
    expect(result.current.subscribed).toBe(false);
    rerender({ id: '7', viewer: 'other' });
    expect(result.current.unlocked).toBe(false);
    rerender({ id: '7', viewer: 'buyer' });
    expect(result.current.unlocked).toBe(true);
  });
});
