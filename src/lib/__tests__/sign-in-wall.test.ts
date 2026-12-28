import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSignInWall, noteSignInWall, resetSignInWallForTests, SIGN_IN_WALL_EVENT } from '@/lib/sign-in-wall';

describe('sign-in wall', () => {
  afterEach(() => resetSignInWallForTests());

  it('spots the walled page and nothing else', () => {
    expect(isSignInWall({ result: [], signInRequired: true })).toBe(true);
    expect(isSignInWall({ result: [], pagination: { hasMore: false } })).toBe(false);
    expect(isSignInWall(null)).toBe(false);
  });

  it('asks for sign-in once a minute at most', () => {
    const seen = vi.fn();
    window.addEventListener(SIGN_IN_WALL_EVENT, seen);
    noteSignInWall({ result: [] });
    noteSignInWall({ result: [], signInRequired: true });
    noteSignInWall({ result: [], signInRequired: true });
    window.removeEventListener(SIGN_IN_WALL_EVENT, seen);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('waits for the reader to reach the end of the page', () => {
    const seen = vi.fn();
    const height = vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(9000);
    window.addEventListener(SIGN_IN_WALL_EVENT, seen);
    window.scrollY = 2000;
    noteSignInWall({ result: [], signInRequired: true });
    window.dispatchEvent(new Event('scroll'));
    expect(seen).not.toHaveBeenCalled();
    window.scrollY = 9000 - window.innerHeight;
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    window.removeEventListener(SIGN_IN_WALL_EVENT, seen);
    window.scrollY = 0;
    height.mockRestore();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
