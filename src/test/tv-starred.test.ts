import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TV_STARRED_KEY, toggleChannelStar, useStarredChannelIds } from '../lib/tv-starred';

it('keeps stars added in another tab while the guide was closed', () => {
  localStorage.setItem(TV_STARRED_KEY, '["old"]');
  const first = renderHook(useStarredChannelIds);
  expect(first.result.current).toEqual(['old']);
  first.unmount();
  localStorage.setItem(TV_STARRED_KEY, '["other","old"]');
  const next = renderHook(useStarredChannelIds);
  expect(next.result.current).toEqual(['other', 'old']);
  try {
    act(() => { toggleChannelStar('new'); });
    expect(JSON.parse(localStorage.getItem(TV_STARRED_KEY)!)).toEqual(['new', 'other', 'old']);
  } finally {
    next.unmount();
  }
});

it('honours a storage clear while the guide is open', () => {
  const guide = renderHook(useStarredChannelIds);
  try {
    act(() => { toggleChannelStar('channel'); });
    localStorage.clear();
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null })); });
    expect(guide.result.current).toEqual([]);
  } finally {
    guide.unmount();
  }
});

it('keeps session stars if storage rejects the write', () => {
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('full'); });
  try {
    toggleChannelStar('session');
    const guide = renderHook(useStarredChannelIds);
    expect(guide.result.current).toContain('session');
    guide.unmount();
  } finally {
    write.mockRestore();
  }
});
