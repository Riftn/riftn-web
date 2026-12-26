import { useEffect, useRef } from 'react';
import { useGiftAnimations } from '@/hooks/use-gift-animations';
import { useStreamGifts } from '@/hooks/use-stream-gifts';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { warmGiftEngine } from '@/lib/live/gift-engine';
import { GiftShow } from './GiftShow';
import { TipCoinFlight } from './TipCoinFlight';

/** Quieter for the host: their microphone is open, and viewers already hear the gift on their own player. */
const hostVolume = () => 0.5;

/** The host sees the same gift animation without joining as a viewer. */
export function HostGiftEffects({ streamId, lift }: { streamId: string; lift: string }) {
  const { items, enqueue } = useGiftAnimations({ durationMs: amount => coinFlightPlan(amount).totalMs });
  // The gateway can echo a tip after its first broadcast. Keep one animation
  // per transaction, even if its first animation has already finished.
  const recent = useRef(new Set<string>());
  // The streamer's first gift should not wait for its drawings.
  useEffect(warmGiftEngine, []);
  useStreamGifts(streamId, true, gift => {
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
    enqueue(gift);
  });
  return (
    <>
      <GiftShow items={items} sound={hostVolume} />
      <TipCoinFlight items={items} lift={lift} />
    </>
  );
}
