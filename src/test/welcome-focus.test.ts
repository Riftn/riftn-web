import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useWelcomeFocus } from '@/hooks/use-welcome-focus';
import { HomeFeed } from '@/lib/home-feed-code';
import { HomePage, preloadHomePage } from '@/lib/home-page-code';

afterEach(() => {
  delete document.documentElement.dataset.feedLoading;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('skips only the feed behind the desktop welcome panel', async () => {
  const page = { default: vi.fn() };
  const shell = vi.spyOn(HomePage, 'preload').mockResolvedValue(page);
  const feed = vi.spyOn(HomeFeed, 'preload').mockResolvedValue({ default: vi.fn() });
  vi.stubGlobal('innerWidth', 1440);
  document.documentElement.dataset.feedLoading = 'on';
  expect(await preloadHomePage()).toBe(page);
  expect(shell).toHaveBeenCalledOnce();
  expect(feed).not.toHaveBeenCalled();

  delete document.documentElement.dataset.feedLoading;
  expect(await preloadHomePage()).toBe(page);
  expect(feed).toHaveBeenCalledOnce();

  document.documentElement.dataset.feedLoading = 'on';
  vi.stubGlobal('innerWidth', 710);
  expect(await preloadHomePage()).toBe(page);
  expect(feed).toHaveBeenCalledTimes(2);
});

it('keeps a covered feed asleep during navigation and resumes on feed intent', () => {
  vi.stubGlobal('innerWidth', 1440);
  document.documentElement.dataset.feedLoading = 'on';
  const rail = document.createElement('aside');
  rail.dataset.desktopLeftRail = '';
  const link = document.createElement('a');
  link.href = '/app/explore';
  rail.append(link);
  document.body.append(rail);
  const hook = renderHook(useWelcomeFocus);
  try {
    expect(hook.result.current).toBe(true);
    fireEvent.pointerDown(link);
    expect(hook.result.current).toBe(true);
    fireEvent.pointerDown(document.body);
    expect(hook.result.current).toBe(false);
  } finally {
    hook.unmount();
    rail.remove();
  }
});
