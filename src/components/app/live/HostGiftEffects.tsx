import { useGiftAnimations } from '@/hooks/use-gift-animations';
import { useStreamGifts } from '@/hooks/use-stream-gifts';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { GiftShow } from './GiftShow';
import { TipCoinFlight } from './TipCoinFlight';

/** The host sees the same gift animation without joining as a viewer. */
export function HostGiftEffects({ streamId, lift }: { streamId: string; lift: string }) {
  const { items, enqueue } = useGiftAnimations({ durationMs: amount => coinFlightPlan(amount).totalMs });
  useStreamGifts(streamId, true, enqueue);
  return (
    <>
      <GiftShow items={items} />
      <TipCoinFlight items={items} lift={lift} />
    </>
  );
}
