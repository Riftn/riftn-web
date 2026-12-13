import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useWelcomeFocus } from '@/hooks/use-welcome-focus';

afterEach(() => {
  delete document.documentElement.dataset.feedLoading;
  vi.unstubAllGlobals();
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
