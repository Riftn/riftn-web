import React from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useRouteVisible } from '../use-route-visible';

afterEach(cleanup);

it.each(['/leaderboard', '/app/leaderboard/', '/app/leaderboard'])('stops a retained route at %s', path => {
  let active = true;
  const hook = renderHook(() => useRouteVisible('leaderboard'), {
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={[path]}>
        <CachedPageActiveContext.Provider value={active}>{children}</CachedPageActiveContext.Provider>
      </MemoryRouter>
    ),
  });
  expect(hook.result.current).toBe(true);
  active = false;
  hook.rerender();
  expect(hook.result.current).toBe(false);
  active = true;
  hook.rerender();
  expect(hook.result.current).toBe(true);
});
