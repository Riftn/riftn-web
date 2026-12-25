/**
 * Card Actions Drawer
 * ===================
 * Tapping one of your own cards (a post you hold fractions of) on your
 * profile: one sheet with the two things you can do with it, List it for
 * sale or Transfer it to someone, plus a way through to the post.
 *
 * Big thumb-sized rows, the same glass drawer as the sell and send sheets,
 * so it reads the same in dark and light.
 */

import { FractionPostNumber } from './FractionPostNumber';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Eye, EyeOff, ExternalLink, Tag } from 'lucide-react';
import Send from '@/components/ui/cut-icons/send';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { formatCount } from '@/lib/format-count';
import type { TradingCardData } from '@/lib/cards/cards';
import { TOTAL_FRACTIONS } from '@/hooks/use-fraction-marketplace';
import { FractionThumb } from './FractionThumb';

interface CardActionsDrawerProps {
  card: TradingCardData | null;
  onClose: () => void;
  onList: (card: TradingCardData) => void;
  onTransfer: (card: TradingCardData) => void;
  onOpenPost: (card: TradingCardData) => void;
  /** This card is off the profile list right now. */
  hidden?: boolean;
  /** Take the card off the profile list (you keep it), or put it back. */
  onToggleHidden?: (card: TradingCardData, hide: boolean) => void;
}

function ActionRow({
  icon,
  title,
  hint,
  onClick,
  primary,
  ...rest
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
  primary?: boolean;
} & Record<`data-${string}`, string | boolean>) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...rest}
      className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 text-left transition-[background-color,transform] active:scale-[0.98] [@media(hover:hover)]:hover:bg-white/10"
    >
      <span
        className={
          primary
            ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white'
            : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white'
        }
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">{title}</span>
        <span className="block truncate text-xs text-zinc-400">{hint}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
    </button>
  );
}

export function CardActionsDrawer({ card, onClose, onList, onTransfer, onOpenPost, hidden = false, onToggleHidden }: CardActionsDrawerProps) {
  const { t } = useTranslation();
  const title = card?.title?.trim() || (card ? t('fractions.postNumber', { id: card.tokenId }) : '');

  return (
    <Drawer open={!!card} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DrawerContent column glass className="px-4 pb-6" data-card-actions>
        {card && (
          <>
            <DrawerHeader className="px-0 pb-3 text-left">
              <DrawerTitle className="sr-only">{title}</DrawerTitle>
              <DrawerDescription className="sr-only">
                {`${t('nftMarket.list', { defaultValue: 'List' })} · ${t('copy.dde8bef78cbb', { defaultValue: 'Transfer' })}`}
              </DrawerDescription>
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/5">
                  <FractionThumb tokenId={card.tokenId} imageUrl={card.imageUrl} title={card.title} postType={card.postType} width={112} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-white">{title}</p>
                  <FractionPostNumber title={card.title} tokenId={card.tokenId} />
                  <p className="text-xs text-zinc-400">
                    {t('fractions.giftYouOwn', { count: card.balance, total: formatCount(TOTAL_FRACTIONS), defaultValue: 'You own {{count}} of {{total}}' })}
                  </p>
                </div>
              </div>
            </DrawerHeader>

            <div className="flex flex-col gap-2">
              <ActionRow
                primary
                data-card-action="list"
                icon={<Tag className="h-5 w-5" />}
                title={t('nftMarket.list', { defaultValue: 'List' })}
                hint={t('fractions.modeSell', { defaultValue: 'Sell for tokens' })}
                onClick={() => onList(card)}
              />
              <ActionRow
                data-card-action="transfer"
                icon={<Send className="h-5 w-5" />}
                title={t('copy.dde8bef78cbb', { defaultValue: 'Transfer' })}
                hint={t('fractions.giftHint', { defaultValue: 'They go straight from your wallet to theirs.' })}
                onClick={() => onTransfer(card)}
              />
              {onToggleHidden && (
                <ActionRow
                  data-card-action={hidden ? 'show' : 'remove'}
                  icon={hidden ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                  title={hidden
                    ? t('cards.showOnList', { defaultValue: 'Show on my list' })
                    : t('cards.removeFromList', { defaultValue: 'Remove from list' })}
                  hint={hidden
                    ? t('cards.showOnListHint', { defaultValue: 'Visitors see this card on your profile again.' })
                    : t('cards.removeFromListHint', { defaultValue: 'Hides it from your profile. You still own it.' })}
                  onClick={() => onToggleHidden(card, !hidden)}
                />
              )}
              <button
                type="button"
                onClick={() => onOpenPost(card)}
                data-card-action="post"
                className="mt-1 flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                <ExternalLink className="h-4 w-4" />
                {t('copy.fe9715bcd31d', { defaultValue: 'View post' })}
              </button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
