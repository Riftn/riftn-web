import { useEffect, useState } from 'react';
import { hasStreamEnded } from '@/lib/live-status';

/** How often a paused broadcast is asked whether it is back. */
const PAUSED_RECHECK_MS = 10_000;
/** How often a broadcast that shows no picture is asked whether it still exists. */
const WAITING_RECHECK_MS = 20_000;

/** A stopped broadcast has a state, not an unbounded loading animation. */
export function useLivePlaybackFeedback(streamId: string | undefined, loading: boolean, enabled = true, initialStatus?: string) {
  const [broadcastPaused, setBroadcastPaused] = useState(initialStatus?.toUpperCase() === 'PAUSED');
  const [broadcastEnded, setBroadcastEnded] = useState(false);
  const [refreshingPlayback, setRefreshingPlayback] = useState(false);
  const [waitingTooLong, setWaitingTooLong] = useState(false);
  useEffect(() => setBroadcastPaused(initialStatus?.toUpperCase() === 'PAUSED'), [streamId, initialStatus]);
  useEffect(() => setBroadcastEnded(false), [streamId]);
  useEffect(() => {
    setRefreshingPlayback(false);
    if (!streamId || !enabled) return;
    let cancelled = false;
    let subscription: { leave: () => void } | undefined;
    const ended = () => { setBroadcastPaused(false); setBroadcastEnded(true); };
    void import('@/lib/api/dehub/stream-presence').then(({ watchStreamPlayback }) => {
      if (!cancelled) subscription = watchStreamPlayback(streamId, setBroadcastPaused, ended, setRefreshingPlayback);
    }).catch(() => undefined);
    return () => { cancelled = true; subscription?.leave(); };
  }, [streamId, enabled]);
  // "Back on" is said once. A viewer whose own connection was down at that
  // moment never heard it and stayed on "Live paused" for the rest of the live.
  // "It's over" is said once too: without it the player asked for a finished
  // or deleted live for hours.
  useEffect(() => {
    if (!streamId || !enabled || !(broadcastPaused || waitingTooLong)) return;
    let cancelled = false;
    const timer = setInterval(() => {
      void import('@/lib/api/dehub/livestream').then(async ({ getLiveStream }) => {
        const answer = await getLiveStream(streamId) as { result?: { status?: string }; status?: string };
        const stream = answer?.result ?? answer;
        if (cancelled) return;
        if (hasStreamEnded(stream)) { setBroadcastPaused(false); setBroadcastEnded(true); }
        else if (stream?.status?.toUpperCase() === 'LIVE') setBroadcastPaused(false);
      }).catch((error: { httpStatus?: number }) => {
        if (cancelled || error?.httpStatus !== 404) return;
        setBroadcastPaused(false);
        setBroadcastEnded(true);
      });
    }, broadcastPaused ? PAUSED_RECHECK_MS : WAITING_RECHECK_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [streamId, enabled, broadcastPaused, waitingTooLong]);
  useEffect(() => {
    setWaitingTooLong(false);
    if (!enabled || !loading || broadcastPaused || broadcastEnded) return;
    const timer = setTimeout(() => setWaitingTooLong(true), 12_000);
    return () => clearTimeout(timer);
  }, [enabled, loading, broadcastPaused, broadcastEnded, streamId]);
  return { broadcastPaused, broadcastEnded, waitingTooLong, refreshingPlayback };
}
