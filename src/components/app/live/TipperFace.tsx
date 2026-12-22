import { useState } from 'react';
import { cn } from '@/lib/utils';
import { buildAvatarUrl } from '@/lib/media-url';
import dehubCoin from '@/assets/dehub-coin.png';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

/** Who sent the tip: their own picture, or the coin for a sender with none. */
export function TipperFace({ item, className }: { item: GiftCelebration; className?: string }) {
  const [broken, setBroken] = useState(false);
  const face = item.avatarUrl && !broken ? buildAvatarUrl(item.address ?? '', item.avatarUrl) : undefined;
  return (
    <img
      src={face || dehubCoin}
      alt=""
      data-tipper-face={face ? 'picture' : 'coin'}
      onError={() => setBroken(true)}
      className={cn('shrink-0', face && 'rounded-[20%] object-cover', className)}
    />
  );
}
