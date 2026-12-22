/**
 * The gift a sender just paid for, played over the whole window. For a tip sent
 * from somewhere the live's own player is not: a card in the feed, or Stories.
 */
import { createPortal } from 'react-dom';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';
import { GiftShow } from './GiftShow';
import { TipCoinFlight } from './TipCoinFlight';

export default function SentGiftStage({ items }: { items: GiftCelebration[] }) {
  return createPortal(
    <div data-sent-gift className="pointer-events-none fixed inset-0 z-[2147483000]">
      <GiftShow items={items} />
      <TipCoinFlight items={items} lift="calc(5.5rem + env(safe-area-inset-bottom))" />
    </div>,
    document.body,
  );
}
