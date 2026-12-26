import { useState } from 'react';
import { cn } from '@/lib/utils';
import { buildAvatarUrl } from '@/lib/media-url';
import dehubCoin from '@/assets/dehub-coin.png';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

/**
 * Who sent the tip: their own picture. A sender with no picture gets the
 * letter tile every list of people draws for them, never the coin. The coin
 * is only for a tip with no name on it at all.
 */
export function TipperFace({ item, className }: { item: GiftCelebration; className?: string }) {
  const [broken, setBroken] = useState(false);
  const face = item.avatarUrl && !broken ? buildAvatarUrl(item.address ?? '', item.avatarUrl) : undefined;
  const letter = face ? '' : Array.from((item.faceName || item.username || '').replace(/^@/, '').trim())[0]?.toUpperCase() ?? '';
  if (letter) {
    return (
      <span
        aria-hidden
        data-tipper-face="letter"
        className={cn('flex shrink-0 items-center justify-center rounded-[20%] bg-[#27272a] text-[15px] font-semibold leading-none text-zinc-300', className)}
      >
        {letter}
      </span>
    );
  }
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
