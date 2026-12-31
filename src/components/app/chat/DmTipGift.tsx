import { useEffect, useRef, useState } from 'react';
import { TipGemIcon } from '@/components/app/cards/TipGemIcon';
import { tierFromAmount } from '@/lib/live/gift-tiers';
import { dmTipGem, dmTipSize, flyGiftToPost, takeDmTipFlight } from '@/lib/post-gift';

interface DmTipGiftProps {
  messageId: string;
  conversationId: string;
  amount: number;
  symbol?: string | null;
  createdAt: string;
  mine: boolean;
  pending?: boolean;
  className?: string;
}

/**
 * The gift a private tip bought, beside its amount. The sender's own flies in
 * the way it does in Public Chat, the other person's takes the landing bounce,
 * and older tips simply show it.
 */
export function DmTipGift({ messageId, conversationId, amount, symbol, createdAt, mine, pending = false, className }: DmTipGiftProps) {
  const gift = tierFromAmount(dmTipSize(amount, symbol)).key;
  const gemId = dmTipGem(messageId);
  const [flying, setFlying] = useState(false);
  const [burst, setBurst] = useState(() => (!mine && Date.now() - new Date(createdAt).getTime() < 15_000 ? 1 : 0));
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  useEffect(() => {
    if (!mine || pending || !takeDmTipFlight(conversationId, amount, createdAt)) return;
    setFlying(true);
    flyGiftToPost(gemId, gift, () => {
      if (!here.current) return;
      setFlying(false);
      setBurst(1);
    });
  }, [mine, pending, conversationId, amount, createdAt, gemId, gift]);

  return (
    <span data-tip-post={gemId} className="inline-flex shrink-0">
      <TipGemIcon tipped burstKey={burst} gift={flying || pending ? undefined : gift} className={className} />
    </span>
  );
}
