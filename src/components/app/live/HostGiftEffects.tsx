import { useEffect, useRef } from 'react';
import { MAX_CONCURRENT, useGiftAnimations, type IncomingGift } from '@/hooks/use-gift-animations';
import { useStreamGifts } from '@/hooks/use-stream-gifts';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { warmGiftEngine } from '@/lib/live/gift-engine';
import { GiftShow } from './GiftShow';
import { TipCoinFlight } from './TipCoinFlight';

/** Quieter for the host: their microphone is open, and viewers already hear the gift on their own player. */
const hostVolume = () => 0.5;

/** The host sees the same gift animation without joining as a viewer. */
export function HostGiftEffects({ streamId, lift, paidTo }: {
  streamId: string;
  lift: string;
  /** Only gifts paid to this account play. A stage's tipper names the stage, so its room checks who was paid. */
  paidTo?: string;
}) {
  const { items, enqueue } = useGiftAnimations({ durationMs: amount => coinFlightPlan(amount).totalMs });
  // The gateway can echo a tip after its first broadcast. Keep one animation
  // per transaction, even if its first animation has already finished.
  const recent = useRef(new Set<string>());
  // The streamer's first gift should not wait for its drawings.
  useEffect(warmGiftEngine, []);
  // A streamer sharing another window has this page put away: a gift waits for
  // them to come back, or its card would be gone before they do.
  const waiting = useRef<IncomingGift[]>([]);
  useEffect(() => {
    const back = () => {
      if (!document.hidden) waiting.current.splice(0).forEach(enqueue);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [enqueue]);
  useStreamGifts(streamId, true, gift => {
    if (paidTo && gift.recipient !== paidTo.toLowerCase()) return;
    const hash = gift.transactionHash;
    if (hash) {
      const seen = recent.current;
      if (seen.has(hash)) return;
      seen.add(hash);
      if (seen.size > 128) {
        const oldest = seen.values().next();
        if (!oldest.done) seen.delete(oldest.value);
      }
    }
    if (document.hidden) waiting.current = [...waiting.current, gift].slice(-MAX_CONCURRENT);
    else enqueue(gift);
  });
  return (
    <>
      <GiftShow items={items} sound={hostVolume} />
      <TipCoinFlight items={items} lift={lift} />
    </>
  );
}
