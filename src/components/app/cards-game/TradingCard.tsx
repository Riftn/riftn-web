/**
 * Trading Card
 * ============
 * One fraction holding drawn as a collectible card: the post's picture full
 * bleed, its rarity and how many you hold on top, the title and creator at the
 * bottom. Rarity comes from how many of the post's fractions are out in the
 * world; the rarer the card, the stronger its edge in the theme's accent.
 */
import { memo } from 'react';
import '@/styles/trading-cards.css';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { fractionImageFor } from '@/lib/fraction-thumb';
import { CoAuthorFace } from '@/components/app/cards/CoAuthorByline';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import type { CardPerson, CardRarity } from '@/lib/cards/card-data';
import { personName as nameOf, personHandle } from '@/lib/person-name';

const PIPS: Record<CardRarity, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };
/** Chips sit on the picture: fixed dark glass with white words in every theme. */
const CHIP = { background: 'rgba(0,0,0,0.6)', color: '#fff' } as const;

export function rarityLabel(t: (k: string, o?: Record<string, unknown>) => string, rarity: CardRarity | null): string {
  if (!rarity) return t('cards.rarityNew', { defaultValue: 'Not out yet' });
  return t(`cards.rarity.${rarity}`, {
    defaultValue: { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' }[rarity],
  });
}

export function personName(p: CardPerson | null | undefined): string {
  if (!p) return '';
  return personHandle(p, nameOf(p));
}

interface TradingCardProps {
  tokenId: string;
  title: string | null;
  imageUrl: string | null;
  imageUrls?: string[];
  postType: string | null;
  creator: CardPerson | null;
  rarity: CardRarity | null;
  out?: number;
  /** How many you hold; hidden when undefined. */
  count?: number;
  /** A card you are missing from a set: drawn faded. */
  missing?: boolean;
  selected?: boolean;
  className?: string;
}

export const TradingCard = memo(function TradingCard({
  tokenId,
  title,
  imageUrl,
  imageUrls,
  postType,
  creator,
  rarity,
  out,
  count,
  missing,
  selected,
  className,
}: TradingCardProps) {
  const { t } = useTranslation();
  const cover = fractionImageFor({ tokenId, imageUrl, imageUrls }, 400) || imageUrl;
  return (
    <div
      data-trading-card
      data-rarity={rarity ?? 'new'}
      data-selected={selected ? 'true' : undefined}
      className={cn('relative aspect-[5/7] w-full overflow-hidden rounded-xl bg-white/5', missing && 'opacity-45 grayscale', className)}
    >
      <div className="absolute inset-0">
        <FractionThumb tokenId={tokenId} imageUrl={cover} title={title} postType={postType} width={400} />
      </div>
      <div data-on-media data-keep-dark className="absolute inset-x-0 top-0 flex items-start justify-between gap-1 p-1.5" style={{ color: '#fff' }}>
        {missing ? <span /> : (
        <span className="inline-flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] font-semibold leading-none backdrop-blur-sm" style={CHIP}>
          {rarity && (
            <span className="flex shrink-0 gap-[2px]" aria-hidden>
              {Array.from({ length: 4 }, (_, i) => (
                <span key={i} className="h-1 w-1 rounded-full" style={{ background: i < PIPS[rarity] ? '#fff' : 'rgba(255,255,255,0.3)' }} />
              ))}
            </span>
          )}
          <span data-trading-card-rarity>{rarityLabel(t, rarity)}</span>
        </span>
        )}
        {count !== undefined && (
          <span className="shrink-0 rounded-md px-1.5 py-1 text-[10px] font-semibold leading-none tabular-nums backdrop-blur-sm" style={CHIP}>
            ×{formatCount(count)}
          </span>
        )}
      </div>
      <div data-on-media data-keep-dark className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5 pt-8" style={{ color: '#fff', background: 'linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0.55) 55%, transparent)' }}>
        <p className="line-clamp-2 text-[13px] font-semibold leading-tight">
          {title?.trim() || t('fractions.postNumber', { id: tokenId })}
        </p>
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          {creator && (
            <CoAuthorFace
              user={{
                address: creator.address,
                username: creator.username ?? undefined,
                displayName: creator.displayName ?? undefined,
                avatarImageUrl: creator.avatarImageUrl ?? undefined,
              }}
              className="h-4 w-4 shrink-0"
            />
          )}
          <span className="min-w-0 flex-1 truncate text-[11px]" style={{ color: 'rgba(255,255,255,0.85)' }}>{personName(creator)}</span>
          {out !== undefined && out > 0 && (
            <span className="shrink-0 text-[11px] tabular-nums" style={{ color: 'rgba(255,255,255,0.78)' }}>
              {t('cards.outCount', { count: out, value: formatCount(out), defaultValue: '{{value}} out' })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
