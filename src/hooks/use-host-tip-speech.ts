import { useEffect, useRef } from 'react';
import { useStreamOverlay } from '@/hooks/use-stream-overlay';
import { watchLiveRoomEvents } from '@/lib/api/dehub/stream-presence';
import { createHostTipReader, warmTipTts } from '@/lib/live/tip-tts';

/** Listen independently of chat visibility and the choice of visual tip widget. */
export function useHostTipSpeech(streamId: string | undefined, active: boolean, muted = false) {
  const { data, refetch } = useStreamOverlay(streamId, active);
  const reader = useRef<ReturnType<typeof createHostTipReader> | null>(null);
  const allowed = useRef(false);
  useEffect(() => {
    allowed.current = active && !!data && !data.controls?.readAloudMuted && !muted;
    if (!allowed.current) reader.current?.stop();
  }, [active, data, muted]);

  useEffect(() => {
    if (!streamId || !active) return;
    warmTipTts();
    const voice = createHostTipReader();
    reader.current = voice;
    const subscription = watchLiveRoomEvents(streamId, event => {
      if (event.type === 'overlayUpdated') void refetch();
      if (event.type === 'tipConfirmed' && allowed.current) voice.confirmed(event);
    });
    return () => {
      subscription.leave();
      reader.current = null;
      voice.stop();
    };
  }, [active, streamId, refetch]);
  return data;
}
