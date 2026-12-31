import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useOptimisticPosts } from '@/hooks/use-optimistic-posts';
import { deletePost } from '@/lib/api/dehub/content';
import { endLiveStream } from '@/lib/api/dehub/livestream';
import { createLogger } from '@/lib/logger';
import { SCREEN_CONSTRAINTS, noSoundMessage, requestDisplayCapture } from '@/lib/livepeer/display-capture';
import type { LiveDevices, LiveStreamHandoff } from '../types';

const logger = createLogger('LiveHandoff');

/**
 * The stream a live post hands to the broadcaster once it is published.
 *
 * Publishing takes a while and the composer can be closed meanwhile. Nobody is
 * there to go on air then, so the post is taken down again: kept, it would sit
 * in the feed as a live that never starts, and the camera would come on by
 * itself the next time the composer opened.
 */
export function useLiveHandoff(isOpen: boolean, devices: LiveDevices) {
  const { t } = useTranslation();
  const { removeOptimisticPost } = useOptimisticPosts();
  const [liveStream, setLiveStream] = useState<LiveStreamHandoff | null>(null);
  const openRef = useRef(isOpen);
  useEffect(() => {
    openRef.current = isOpen;
    return () => { openRef.current = false; };
  }, [isOpen]);

  const screenRef = useRef<MediaStream | null>(null);
  const dropScreen = useCallback(() => {
    screenRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current = null;
  }, []);
  useEffect(() => { if (!isOpen) dropScreen(); }, [isOpen, dropScreen]);
  useEffect(() => dropScreen, [dropScreen]);
  /** Asks what to share. False when it was dismissed. */
  const pickScreen = useCallback(async () => {
    try {
      dropScreen();
      const screen = await requestDisplayCapture(SCREEN_CONSTRAINTS);
      if (!openRef.current) { screen.getTracks().forEach((track) => track.stop()); return false; }
      screenRef.current = screen;
      // The browser leaves sound off until it is ticked, and says nothing.
      if (!screen.getAudioTracks().length) toast.info(noSoundMessage(t), { duration: 10_000 });
      return true;
    } catch (e) {
      logger.info('Screen picker dismissed', e);
      toast.error(t('goLive.screenShareCancelled'));
      return false;
    }
  }, [dropScreen, t]);

  const goOnAir = useCallback((stream: LiveStreamHandoff) => {
    if (openRef.current) {
      // From here the broadcast owns the screen and stops it.
      setLiveStream({ ...stream, devices, ...(screenRef.current ? { screen: screenRef.current } : null) });
      screenRef.current = null;
      return;
    }
    dropScreen();
    removeOptimisticPost(stream.tokenId);
    deletePost(stream.tokenId).catch((e) => logger.warn('Could not remove a cancelled live post', e));
    if (stream.streamId) endLiveStream(stream.streamId).catch(() => undefined);
    toast.info(t('goLive.cancelled', { defaultValue: 'Live cancelled' }));
  }, [devices, dropScreen, removeOptimisticPost, t]);

  const clearLiveStream = useCallback(() => setLiveStream(null), []);
  // openLiveStream: a scheduled live picked from the list. It has no devices
  // yet, so the sheet asks for them.
  return { liveStream, goOnAir, openLiveStream: setLiveStream, clearLiveStream, pickScreen, dropScreen };
}
