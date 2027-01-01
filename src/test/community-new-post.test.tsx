import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { GlobalDropZoneProvider, useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { postingCommunity, setPostingCommunity } from '@/lib/posting-community';

const wrapper = ({ children }: { children: ReactNode }) => <GlobalDropZoneProvider>{children}</GlobalDropZoneProvider>;
let leave = () => {};
afterEach(() => leave());

it('files a post started on a community page under that community', () => {
  leave = setPostingCommunity('deso');
  const { result } = renderHook(() => useGlobalDropZone(), { wrapper });
  act(() => result.current.openPostModal());
  expect(result.current.initialCategory).toBe('deso');
});

it('leaves a post started anywhere else alone', () => {
  setPostingCommunity('deso')();
  const { result } = renderHook(() => useGlobalDropZone(), { wrapper });
  act(() => result.current.openPostModal());
  expect(result.current.initialCategory).toBe('');
});

it('keeps the community opened last when the one before it closes late', () => {
  const closeFirst = setPostingCommunity('deso');
  leave = setPostingCommunity('town-hall');
  closeFirst();
  expect(postingCommunity()).toBe('town-hall');
});
