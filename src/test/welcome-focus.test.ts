import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { isPhoneWelcome, supportsPhoneWelcome, isWelcomeFocused, useWelcomeFocus, watchPhoneWelcome } from '@/hooks/use-welcome-focus';
import { defaultTheme, DEFAULT_THEME_KEY } from '@/lib/default-theme';
import { HomeFeed } from '@/lib/home-feed-code';
import { PhoneWelcomeShelf } from '@/lib/phone-welcome-code';
import { VideosFeed, firstFeedTab } from '@/lib/feed-tabs-code';
import { HomePage, preloadHomePage } from '@/lib/home-page-code';

afterEach(() => {
  delete document.documentElement.dataset.feedLoading;
  delete document.documentElement.dataset.phoneWelcome;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['/?hl=es', true], ['/?hl=tr', true], ['/?hl=pt-BR', true],
  ['/?hl=es&post=42', false], ['/?hl=es#post', false], ['/explore?hl=es', false],
  ['/?ref=share', false], ['/?hl=es&hl=tr', false],
] as const)('matches welcome coverage on %s', (url, covered) => {
  const previous = location.href;
  try {
    history.replaceState(null, '', url);
    vi.stubGlobal('IntersectionObserver', class {});
    vi.stubGlobal('innerWidth', 1440);
    document.documentElement.dataset.phoneWelcome = 'on';
    document.documentElement.dataset.feedLoading = 'on';
    expect(isPhoneWelcome()).toBe(covered);
    expect(isWelcomeFocused()).toBe(covered);
  } finally {
    history.replaceState(null, '', previous);
  }
});

it('waits through unrelated taps and handles a phone dismissal before or after mount', async () => {
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('IntersectionObserver', class {});
  document.documentElement.dataset.phoneWelcome = 'on';
  const resume = vi.fn();
  const stop = watchPhoneWelcome(resume);
  try {
    fireEvent.pointerDown(document.body);
    fireEvent.touchStart(document.body);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(resume).not.toHaveBeenCalled();
    delete document.documentElement.dataset.phoneWelcome;
    await Promise.resolve();
    expect(resume).toHaveBeenCalledOnce();
  } finally {
    stop();
  }
  watchPhoneWelcome(resume)();
  expect(resume).toHaveBeenCalledTimes(2);
});

it('uses the deferred phone feed for both defaults and leaves other layouts alone', () => {
  const saved = localStorage.getItem(DEFAULT_THEME_KEY);
  try {
    localStorage.removeItem(DEFAULT_THEME_KEY);
    expect(supportsPhoneWelcome(defaultTheme())).toBe(true);
    localStorage.setItem(DEFAULT_THEME_KEY, 'system');
    expect(supportsPhoneWelcome(defaultTheme())).toBe(true);
  } finally {
    if (saved === null) localStorage.removeItem(DEFAULT_THEME_KEY);
    else localStorage.setItem(DEFAULT_THEME_KEY, saved);
  }
  for (const theme of ['immersive', 'scroller', 'war', 'glass']) {
    expect(supportsPhoneWelcome(theme)).toBe(false);
  }
});

it('loads the phone shell first only when the welcome card is present', async () => {
  const shell = { default: vi.fn() };
  vi.spyOn(HomePage, 'preload').mockResolvedValue(shell);
  const moments = vi.spyOn(PhoneWelcomeShelf, 'preload').mockResolvedValue({ default: vi.fn() });
  const feed = vi.spyOn(HomeFeed, 'preload').mockResolvedValue({ default: vi.fn() });
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('IntersectionObserver', class {});
  document.documentElement.dataset.phoneWelcome = 'on';
  expect(await preloadHomePage()).toBe(shell);
  expect(moments).toHaveBeenCalledOnce();
  expect(feed).not.toHaveBeenCalled();
  vi.stubGlobal('IntersectionObserver', undefined);
  await preloadHomePage();
  expect(feed).toHaveBeenCalledOnce();
  delete document.documentElement.dataset.phoneWelcome;
  vi.stubGlobal('IntersectionObserver', class {});
  await preloadHomePage();
  expect(feed).toHaveBeenCalledTimes(2);
  expect(moments).toHaveBeenCalledOnce();
});

it('waits for the tab it opens on instead of Home\'s cards', async () => {
  vi.useFakeTimers();
  try {
    const page = { default: vi.fn() };
    vi.spyOn(HomePage, 'preload').mockResolvedValue(page);
    const cards = vi.spyOn(HomeFeed, 'preload').mockResolvedValue({ default: vi.fn() });
    const videos = vi.spyOn(VideosFeed, 'preload').mockRejectedValue(new Error('offline'));
    history.replaceState(null, '', '/videos');
    expect(await preloadHomePage()).toBe(page);
    expect(videos).toHaveBeenCalledOnce();
    expect(cards).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(cards).toHaveBeenCalledOnce();
    document.documentElement.dataset.theme = 'immersive';
    expect(firstFeedTab('/shorts')).toBeUndefined();
  } finally {
    delete document.documentElement.dataset.theme;
    history.replaceState(null, '', '/');
    vi.useRealTimers();
  }
});

it('keeps phone navigation available if Moments has not finished downloading', async () => {
  vi.useFakeTimers();
  try {
    const shell = { default: vi.fn() };
    document.documentElement.dataset.phoneWelcome = 'on';
    vi.stubGlobal('IntersectionObserver', class {});
    vi.spyOn(HomePage, 'preload').mockResolvedValue(shell);
    vi.spyOn(PhoneWelcomeShelf, 'preload').mockReturnValue(new Promise(() => {}));
    const ready = preloadHomePage();
    await vi.advanceTimersByTimeAsync(120);
    expect(await ready).toBe(shell);
  } finally {
    vi.useRealTimers();
  }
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
