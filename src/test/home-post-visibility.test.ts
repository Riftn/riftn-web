import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { homePostVisible } from '@/lib/home-post-visibility';

const state = vi.hoisted(() => ({
  auth: { isAuthenticated: true, isLoading: true, walletAddress: 'viewer' },
  kids: false,
  profile: { isSuccess: true, dataUpdatedAt: 0, isPlaceholderData: false, isRefetching: false,
    data: { showMatureContent: true as unknown } },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => state.auth }));
vi.mock('@/hooks/use-dehub-profile', () => ({ useDeHubProfile: () => state.profile }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => state.kids }));

const mature = { contentRating: 'mature' };

it('rechecks cached rows and previews without changing the source page', () => {
  const ordinary = [{}, { contentRating: 'safe' }, { contentRating: 'general' }];
  const page = [...ordinary, mature, { stream: mature }, { quotedPost: mature }];
  expect(page.filter(row => homePostVisible(row, false))).toEqual(ordinary);
  expect(page.filter(row => homePostVisible(row, true))).toEqual(page);
  expect(page.filter(row => homePostVisible(row, false))).toEqual(ordinary);
  expect(homePostVisible({ quotedPost: mature, quoteRevoked: true }, false)).toBe(true);
});

it.each(['blocked', 'pending', 'unknown'])('never admits %s through mature opt-in', contentRating => {
  expect(homePostVisible({ contentRating }, true)).toBe(false);
  expect(homePostVisible({ quotedPost: { contentRating } }, true)).toBe(false);
});

it('waits for the signed-in profile and drops mature previews on opt-out or sign-out', () => {
  const { result, rerender } = renderHook(useHomePostFilter);
  const check = (expected: boolean) => {
    rerender();
    expect(result.current(mature)).toBe(expected);
  };
  check(false);
  state.auth.isLoading = false;
  check(false);
  state.profile.dataUpdatedAt = 123;
  state.profile.isPlaceholderData = true;
  check(false);
  state.profile.isPlaceholderData = false;
  check(true);
  state.kids = true;
  check(false);
  state.kids = false;
  for (const value of [false, undefined, 'true', 1]) {
    state.profile.data.showMatureContent = value;
    check(false);
  }
  state.profile.data.showMatureContent = true;
  state.auth.isAuthenticated = false;
  check(false);
});

it('keeps the last answer while the profile is read again, but waits for the first one', () => {
  state.auth = { isAuthenticated: true, isLoading: false, walletAddress: 'another' };
  state.profile = { isSuccess: true, dataUpdatedAt: 123, isPlaceholderData: false, isRefetching: true, data: { showMatureContent: true } };
  const { result, rerender } = renderHook(useHomePostFilter);
  const check = (expected: boolean) => {
    rerender();
    expect(result.current(mature)).toBe(expected);
  };
  // What this device had saved, still being checked.
  check(false);
  state.profile.isRefetching = false;
  check(true);
  state.profile.isRefetching = true;
  check(true);
  expect(renderHook(useHomePostFilter).result.current(mature)).toBe(true);
  // Switched off meanwhile.
  state.profile.data.showMatureContent = false;
  check(false);
  state.profile.data.showMatureContent = true;
  // Another account waits for its own answer, and so does this one after signing out.
  state.auth.walletAddress = 'third';
  check(false);
  state.auth.walletAddress = 'another';
  state.auth.isAuthenticated = false;
  check(false);
  state.auth.isAuthenticated = true;
  check(false);
});
