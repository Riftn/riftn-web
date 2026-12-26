/**
 * Livestream Hooks
 * ================
 * React hooks wrapping the Riftn livestream API endpoints.
 * Provides data-fetching, mutations, and state management for live streams.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getStreamActivities,
  likeLiveStream,
  sendLiveStreamGift,
  endLiveStream,
  type LiveStream as ApiLiveStream,
  type StreamKeyInfo,
  type StreamActivity,
  type SendGiftData,
} from '@/lib/api/dehub';
import { useAuth } from '@/contexts/AuthContext';
import { translateCopy as _translateCopy } from '@/i18n/copy';

// Re-export API types for consumers
export type { ApiLiveStream, StreamKeyInfo, StreamActivity, SendGiftData };

/**
 * Fetch the activity log (joins, gifts, likes, comments) for a stream.
 * Polls at the specified interval while enabled.
 */
export function useStreamActivities(streamId: string | null, pollInterval = 60000) {
  const [activities, setActivities] = useState<StreamActivity[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetch = useCallback(async (showLoading = false) => {
    if (!streamId) return;
    if (showLoading) setIsLoading(true);
    try {
      const res = await getStreamActivities(streamId, { unit: 50 });
      setActivities(res.result || []);
    } catch (err) {
      console.error('[Livestream] Failed to fetch activities:', err);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [streamId]);

  useEffect(() => {
    if (!streamId) {
      setActivities([]);
      return;
    }
    fetch(true);
    pollRef.current = setInterval(() => fetch(false), pollInterval);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [streamId, fetch, pollInterval]);

  return { activities, isLoading, refetch: () => fetch(false) };
}

/**
 * Mutation hooks for stream interactions: like, gift, end.
 */
export function useStreamActions() {
  const { isAuthenticated } = useAuth();
  const [isLiking, setIsLiking] = useState(false);
  const [isSendingGift, setIsSendingGift] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  const like = useCallback(async (streamId: string) => {
    if (!isAuthenticated) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
    setIsLiking(true);
    try {
      // Returns { likes, isLiked } — the endpoint is a toggle, and callers
      // need isLiked to report un-likes honestly.
      return await likeLiveStream(streamId);
    } finally {
      setIsLiking(false);
    }
  }, [isAuthenticated]);

  const gift = useCallback(async (streamId: string, data: SendGiftData) => {
    if (!isAuthenticated) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
    setIsSendingGift(true);
    try {
      await sendLiveStreamGift(streamId, data);
    } finally {
      setIsSendingGift(false);
    }
  }, [isAuthenticated]);

  const end = useCallback(async (streamId: string) => {
    if (!isAuthenticated) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Not authenticated" }));
    setIsEnding(true);
    try {
      await endLiveStream(streamId);
    } finally {
      setIsEnding(false);
    }
  }, [isAuthenticated]);

  return { like, gift, end, isLiking, isSendingGift, isEnding };
}
