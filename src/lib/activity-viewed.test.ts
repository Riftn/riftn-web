import { expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { activityItem, viewedKey, type ActivityPlay } from '@/components/app/stories/activity-play';
import type { StoryAuthor, StoryItem } from '@/lib/api/dehub/stories';
import { markActivityViewed, useViewedActivity } from './activity-viewed';

const author: StoryAuthor = { address: '0xa', username: null, displayName: 'Otto', avatarImageUrl: null };
const mint = activityItem(author, 'mint:7', null, null, { kind: 'mint', hideIds: ['mint:7'], main: { label: 'Collect', icon: 'go', run() {} } } satisfies ActivityPlay);

it('remembers every kind by the key its tile uses, and keeps it on the device', () => {
  const { result } = renderHook(() => useViewedActivity());
  expect(result.current.has('mint:7')).toBe(false);
  act(() => markActivityViewed([viewedKey(mint), viewedKey({ ...mint, id: 's1', activity: undefined } as StoryItem)]));
  expect([...result.current]).toEqual(['mint:7', 'story:s1']);
  expect(JSON.parse(localStorage.getItem('riftn.activityViewed')!)).toEqual(['mint:7', 'story:s1']);
  // A new mint is a new key, so it has its ring.
  expect(result.current.has('mint:8')).toBe(false);
});
