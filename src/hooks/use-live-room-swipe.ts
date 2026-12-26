import { useCallback, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDeHubLive } from '@/hooks/use-dehub-feed';
import { getBlockList } from '@/lib/api/dehub';
import { liveSwipeNeighbour, liveSwipeRoomTokens } from '@/lib/live/room-swipe';
import { warmPostData } from '@/lib/post-warm';

export function useLiveRoomSwipe(enabled: boolean, streamId: string | undefined, signedIn: boolean) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { data } = useDeHubLive({ enabled });
  const { data: blockList } = useQuery({
    queryKey: ['block-list'],
    queryFn: getBlockList,
    enabled: enabled && signedIn,
    staleTime: 5 * 60_000,
  });
  const roomTokens = useMemo(() => {
    if (!enabled || !data || (signedIn && !blockList)) return new Map<string, string | number | undefined>();
    const blocked = new Set(blockList?.map(user => user.address.toLowerCase()));
    // On air first, then the latest replays, so there is always something below.
    return liveSwipeRoomTokens(data.pages.flatMap(page => page.data), blocked, true);
  }, [blockList, data, enabled, signedIn]);
  const rooms = useMemo(() => [...roomTokens.keys()], [roomTokens]);
  const roomIndex = streamId ? rooms.indexOf(streamId) : -1;
  const canSwitchRoom = !!streamId && rooms.some(room => room !== streamId);
  const switching = useRef(false);
  /** 'edge' when there is nothing above or below: the viewer bounces instead of wrapping round. */
  const switchRoom = useCallback((direction: 1 | -1, controlsHidden: boolean): 'moved' | 'edge' | 'none' => {
    if (!canSwitchRoom || switching.current) return 'none';
    const destination = liveSwipeNeighbour(rooms, roomIndex, direction);
    if (!destination) return 'edge';
    switching.current = true;
    // Start the minted post lookup alongside navigation. SinglePostPage joins
    // it only if the fresh stream response confirms the same token.
    warmPostData(roomTokens.get(destination));
    navigate(`/app/post/${destination}`, {
      replace: true,
      state: { fromFeed: state?.fromFeed === true, liveRoom: true, liveScrolled: true, liveControlsHidden: controlsHidden },
    });
    return 'moved';
  }, [canSwitchRoom, navigate, roomIndex, rooms, roomTokens, state]);
  const hasNextRoom = canSwitchRoom && roomIndex < rooms.length - 1;
  return { canSwitchRoom, switchRoom, hasNextRoom };
}
