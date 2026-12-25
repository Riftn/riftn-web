/**
 * The gift a sender just paid for, played over the whole window. For a tip sent
 * from somewhere the live's own player is not: a card in the feed, a menu, or
 * Stories. One stage for the whole app (SentGiftGate), fed by playSentGift.
 */
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useGiftAnimations } from '@/hooks/use-gift-animations';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { warmGiftEngine } from '@/lib/live/gift-engine';
import { openSentGiftStage } from '@/lib/live/sent-gifts';
import { GiftShow } from './GiftShow';
import { TipCoinFlight } from './TipCoinFlight';

/** Your own gift, sent with a tap a moment ago. */
const fullVolume = () => 1;

export default function SentGiftStage() {
  const { items, enqueue } = useGiftAnimations({ durationMs: (sent) => coinFlightPlan(sent).totalMs });
  useEffect(() => {
    warmGiftEngine();
    return openSentGiftStage(enqueue);
  }, [enqueue]);
  return createPortal(
    <div data-sent-gift className="pointer-events-none fixed inset-0 z-[2147483000]">
      <GiftShow items={items} sound={fullVolume} />
      <TipCoinFlight items={items} lift="calc(5.5rem + env(safe-area-inset-bottom))" />
    </div>,
    document.body,
  );
}
