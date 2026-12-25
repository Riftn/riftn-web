import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const live = { pages: [{ data: [{ id: 7, creator: '0xAB', name: 'kai', on: true }, { id: 8, creator: '0xCD', name: 'off', on: false }] }] };
const answers = { data: live as unknown, stages: [{ id: 's1', host_wallet_address: '0xEF' }] };
const read = vi.fn((stream: { id: number; creator: string; name: string; on: boolean }) =>
  ({ id: stream.id, creatorId: stream.creator, creatorUsername: stream.name, isLive: stream.on }));

vi.mock('@/hooks/use-dehub-feed', () => ({
  DEFAULT_DEHUB_LIVE_QUERY_OPTIONS: {},
  useDeHubLive: () => ({ data: answers.data }),
  mapApiLiveStreamToLocal: (stream: never) => read(stream),
}));
vi.mock('@/contexts/StageContext', () => ({ useLiveSpacesUnordered: () => answers.stages }));

import { useLiveTarget, useLiveTargets } from './use-live-creators';

describe('who is live', () => {
  it('is worked out once for all the avatars on a page', () => {
    const first = renderHook(() => useLiveTargets()).result.current;
    const second = renderHook(() => useLiveTargets()).result.current;
    expect(second).toBe(first);
    expect(read).toHaveBeenCalledTimes(2);
    expect(renderHook(() => useLiveTarget('@Kai')).result.current).toEqual({ kind: 'stream', id: '7' });
    expect(renderHook(() => useLiveTarget('0xef')).result.current).toEqual({ kind: 'stage', id: 's1' });
    expect(renderHook(() => useLiveTarget('0xcd')).result.current).toBeNull();
  });

  it('follows a new answer', () => {
    renderHook(() => useLiveTargets());
    answers.stages = [];
    expect(renderHook(() => useLiveTarget('0xef')).result.current).toBeNull();
  });
});
