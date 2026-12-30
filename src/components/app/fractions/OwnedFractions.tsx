/**
 * The fractions you own, as cards, with chips on top to narrow them down
 * (photos, videos, music, posts that earn, hidden).
 *
 * Hide from list keeps the post yours and only takes it out of sight: it waits
 * under Hidden, and leaves your profile's Cards tab too (one shared list).
 * Hold a card (or pick Select from its menu) to hide or sell several at once.
 *
 * Posts you deleted while holding all their fractions get a chip of their own,
 * where the fractions can be deleted too.
 */
import { toast } from 'sonner';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, ListChecks, Tag, X } from 'lucide-react';
import Trash2 from '@/components/ui/cut-icons/delete';
import Check from '@/components/ui/cut-icons/check';
import MoreVertical from '@/components/ui/cut-icons/morevertical';
import { PageTabs, PageEmpty } from '@/components/app/page-kit/PageKit';
import { AskTag } from '@/components/app/market/AskTag';
import { formatPrice } from '@/components/app/nft-market/NftCard';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { TOTAL_FRACTIONS, type FractionListing } from '@/hooks/use-fraction-marketplace';
import type { PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import { useHiddenCards } from '@/hooks/use-hidden-cards';
import { useRowLongPress } from '@/hooks/use-row-long-press';
import { getEarningPosts } from '@/lib/api/dehub/earnings';
import { formatCount } from '@/lib/format-count';
import { cardKey } from '@/lib/hidden-cards';
import { fractionAsks, fractionsListed, type NftAsk } from '@/lib/market/my-asks';
import { filterOwned, type OwnedFilter } from '@/lib/owned-fractions';
import { cn } from '@/lib/utils';
import { BulkDeleteDrawer } from './BulkDeleteDrawer';
import { BulkSellDrawer } from './BulkSellDrawer';
import { DeleteFractionsDrawer } from './DeleteFractionsDrawer';
import { FractionPostNumber } from './FractionPostNumber';
import { FractionThumb } from './FractionThumb';

const positionActionClass =
  "min-h-11 min-w-0 rounded-xl border border-foreground/20 px-1 py-1 text-center text-xs font-medium leading-tight text-foreground [overflow-wrap:anywhere] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:transition-transform motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]";

function PositionCard({
  position,
  ask,
  onSell,
  onSend,
  onOpen,
  selecting,
  selected,
  onToggle,
  onSelect,
  hidden,
  onHide,
  listed,
}: {
  position: PortfolioPosition;
  /** Asking price when it is for sale: of one fraction, or of the post on the NFT market. */
  ask?: number | NftAsk;
  onSell: () => void;
  onSend: () => void;
  onOpen: () => void;
  selecting: boolean;
  selected: boolean;
  onToggle: () => void;
  /** Starts selecting with this post. */
  onSelect: () => void;
  hidden: boolean;
  onHide: (hide: boolean) => void;
  /** How many of them are for sale. */
  listed: number;
}) {
  const { t } = useTranslation();
  const hold = useRowLongPress(selecting ? undefined : onSelect);
  const stuck = listed >= position.balance ? t('fractions.giftListedNote', { count: listed }) : undefined;
  const name = position.title?.trim() || t('fractions.postNumber', { id: position.tokenId });
  return (
    <div
      data-owned-fraction={position.tokenId}
      data-selected={selected || undefined}
      className={cn('relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-white/5 transition-colors', selected ? 'border-foreground' : 'border-white/10')}
    >
      <button
        type="button"
        {...hold.handlers}
        onClick={() => { if (hold.consumeClick()) return; if (selecting) onToggle(); else onOpen(); }}
        aria-pressed={selecting ? selected : undefined}
        className="block w-full select-none text-left [-webkit-touch-callout:none]"
      >
        <div className="aspect-square bg-white/5 relative overflow-hidden">
          <FractionThumb
            tokenId={String(position.tokenId)}
            imageUrl={position.imageUrl}
            title={position.title}
            postType={position.postType}
            width={300}
          />
          {ask !== undefined && (
            <span className={cn('absolute left-2 top-2 flex', position.isCreator ? 'max-w-[62%]' : 'right-2')}>
              {typeof ask === 'number'
                ? <AskTag amount={ask.toLocaleString()} currency="DHB" />
                : <AskTag amount={formatPrice(ask.amount, ask.decimals)} currency={ask.symbol} />}
            </span>
          )}
          {position.isCreator && (
            <span data-keep-white className="absolute top-2 right-2 text-[10px] font-semibold bg-white text-black px-1.5 py-0.5 rounded">
              {t('fractions.yours')}
            </span>
          )}
          {selecting && (
            <span
              {...(selected ? { 'data-keep-white': true } : { 'data-on-media': true })}
              className={cn(
                'absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white transition-colors',
                selected ? 'bg-white text-black' : 'bg-black/40',
              )}
            >
              {selected && <Check className="h-3.5 w-3.5" />}
            </span>
          )}
        </div>
        <div className={cn('p-3 pb-1.5', !selecting && 'pr-10')}>
          <h3 className="text-sm font-medium text-white truncate">{name}</h3>
          <FractionPostNumber title={position.title} tokenId={position.tokenId} />
          <p className="text-xs tabular-nums text-zinc-400">{position.balance.toLocaleString()} / {TOTAL_FRACTIONS.toLocaleString()}</p>
        </div>
      </button>
      <div className="relative mt-auto grid grid-cols-2 gap-1.5 px-2 pb-2">
        <button type="button" disabled={selecting} onClick={onSell} className={positionActionClass}>
          {t('fractions.sell')}
        </button>
        <button type="button" disabled={selecting} onClick={() => (stuck ? toast.message(stuck) : onSend())} aria-disabled={!!stuck || undefined} title={stuck} data-send-fraction className={cn(positionActionClass, stuck && 'opacity-40')}>
          {t('fractions.giftSend', 'Send')}
        </button>
        {!selecting && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-owned-fraction-menu
                aria-label={t('fractions.ownMore', { name, defaultValue: 'More options for {{name}}' })}
                className="absolute bottom-full right-0 flex h-11 w-10 items-center justify-center text-zinc-300 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onHide(!hidden)}>
                {hidden ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}
                {hidden ? t('fractions.ownShow', { defaultValue: 'Show in list' }) : t('fractions.ownHide', { defaultValue: 'Hide from list' })}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onSelect}>
                <ListChecks className="mr-2 h-4 w-4" />
                {t('fractions.ownSelect', { defaultValue: 'Select' })}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}

function DeletedCard({ position, onDelete }: { position: PortfolioPosition; onDelete: () => void }) {
  const { t } = useTranslation();
  return (
    <div data-deleted-post={position.tokenId} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5">
      <div className="relative aspect-square overflow-hidden bg-white/5">
        <div className="h-full w-full opacity-50 grayscale">
          <FractionThumb tokenId={position.tokenId} imageUrl={position.imageUrl} title={position.title} postType={position.postType} width={300} />
        </div>
        <span data-on-media className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white/90">
          {position.balance} / {TOTAL_FRACTIONS}
        </span>
      </div>
      <div className="p-3 pb-2">
        <h3 className="truncate text-sm font-medium text-white">{position.title?.trim() || t('fractions.postNumber', { id: position.tokenId })}</h3>
        <p className="text-xs text-zinc-400">{t('fractions.delPostGone', { defaultValue: 'Post deleted' })}</p>
      </div>
      <div className="mt-auto px-2 pb-2">
        <button
          type="button"
          onClick={onDelete}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-2 py-1 text-xs font-semibold leading-tight text-red-400 transition-transform active:scale-[0.98]"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          {t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
        </button>
      </div>
    </div>
  );
}

const BAR_BUTTON = 'flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold text-white transition-colors disabled:pointer-events-none disabled:opacity-40 [@media(hover:hover)]:hover:bg-white/10 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0';

export function OwnedFractions({ wallet, positions, deletedPosts = [], listings, nftPrices, onSell, onSend, onOpen }: {
  wallet: string | null | undefined;
  positions: PortfolioPosition[];
  /** Deleted posts you hold every fraction of. */
  deletedPosts?: PortfolioPosition[];
  listings: FractionListing[];
  /** Prices of these posts on the NFT market, by card key. */
  nftPrices?: Map<string, NftAsk>;
  onSell: (position: PortfolioPosition) => void;
  onSend: (position: PortfolioPosition) => void;
  onOpen: (position: PortfolioPosition) => void;
}) {
  const { t } = useTranslation();
  const [chip, setFilter] = useState<OwnedFilter>('all');
  const [deleting, setDeleting] = useState<PortfolioPosition | null>(null);
  const { hidden, setHidden, saving } = useHiddenCards(wallet);
  const asks = useMemo(() => new Map<string, number | NftAsk>([...(nftPrices ?? []), ...fractionAsks(listings)]), [nftPrices, listings]);
  const listed = useMemo(() => fractionsListed(listings), [listings]);
  const visible = positions.filter((p) => !hidden.has(cardKey(p)));
  const onSale = visible.filter((p) => asks.has(cardKey(p))).length;
  // A chip goes away with the last deleted post, or the last one for sale.
  const filter = (chip === 'deleted' && !deletedPosts.length) || ((chip === 'sale' || chip === 'unsold') && !onSale) ? 'all' : chip;
  /** Null = not selecting. */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [selling, setSelling] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { data: earners } = useQuery({
    queryKey: ['earning-posts', wallet?.toLowerCase()],
    queryFn: getEarningPosts,
    enabled: !!wallet,
    staleTime: 5 * 60_000,
  });
  const earning = useMemo(() => (earners ? new Set(earners.map((e) => String(e.tokenId))) : null), [earners]);
  const shown = useMemo(() => filterOwned(positions, filter, hidden, earning, asks), [positions, filter, hidden, earning, asks]);
  const hiddenCount = useMemo(() => positions.filter((p) => hidden.has(cardKey(p))).length, [positions, hidden]);
  const chosen = picked ? shown.filter((p) => picked.has(cardKey(p))) : [];
  const inHidden = filter === 'hidden';

  const toggle = (key: string) => setPicked((prev) => {
    const next = new Set(prev ?? []);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  const hideChosen = async () => {
    if (await setHidden(chosen, !inHidden)) setPicked(null);
  };

  return (
    <div className="space-y-3">
      <PageTabs<OwnedFilter>
        size="sm"
        value={filter}
        onChange={(id) => { setFilter(id); setPicked(null); }}
        className="flex-wrap overflow-visible"
        tabs={[
          { id: 'all', label: t('fractions.all') },
          ...(onSale ? [
            { id: 'sale' as const, label: t('fractions.forSaleTab', { defaultValue: 'For sale' }), count: onSale },
            { id: 'unsold' as const, label: t('fractions.notForSale', { defaultValue: 'Not for sale' }), count: visible.length - onSale || undefined },
          ] : []),
          { id: 'photos', label: t('fractions.ownPhotos', { defaultValue: 'Photos' }) },
          { id: 'videos', label: t('fractions.ownVideos', { defaultValue: 'Videos' }) },
          { id: 'music', label: t('fractions.ownMusic', { defaultValue: 'Music' }) },
          ...(earning ? [{ id: 'earning' as const, label: t('fractions.ownEarning', { defaultValue: 'With earnings' }) }] : []),
          { id: 'hidden', label: t('fractions.ownHidden', { defaultValue: 'Hidden' }), count: hiddenCount || undefined },
          ...(deletedPosts.length ? [{ id: 'deleted' as const, label: t('fractions.delDeleted', { defaultValue: 'Deleted posts' }), count: deletedPosts.length }] : []),
        ]}
      />
      {filter === 'deleted' ? (
        <>
          <p className="text-[13px] text-zinc-400">{t('fractions.delDeletedHint', { defaultValue: 'These posts are gone, but you still hold all their fractions.' })}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {deletedPosts.map((position) => <DeletedCard key={cardKey(position)} position={position} onDelete={() => setDeleting(position)} />)}
          </div>
        </>
      ) : shown.length === 0 ? (
        <PageEmpty
          icon="fractions"
          title={inHidden ? t('fractions.ownNoneHidden', { defaultValue: 'Nothing hidden' }) : t('fractions.ownNoneMatch', { defaultValue: 'None of your fractions here' })}
          body={inHidden ? t('fractions.ownNoneHiddenHint', { defaultValue: 'Posts you hide from this list wait here. They leave your profile too, and you still own them.' }) : undefined}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((position) => {
            const key = cardKey(position);
            return (
              <PositionCard
                key={key}
                position={position}
                ask={asks.get(key)}
                onSell={() => onSell(position)}
                onSend={() => onSend(position)}
                onOpen={() => onOpen(position)}
                selecting={!!picked}
                selected={!!picked?.has(key)}
                onToggle={() => toggle(key)}
                onSelect={() => setPicked(new Set([key]))}
                listed={listed.get(key) ?? 0}
                hidden={hidden.has(key)}
                onHide={(hide) => void setHidden(position, hide)}
              />
            );
          })}
        </div>
      )}
      {picked && (
        <div
          role="toolbar"
          data-owned-bulk-bar
          aria-label={t('fractions.ownSelect', { defaultValue: 'Select' })}
          className="sticky bottom-[calc(env(safe-area-inset-bottom)+80px)] z-30 flex items-center gap-1 rounded-xl border border-white/10 bg-zinc-900/95 p-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-200 lg:bottom-6"
        >
          <span className="mr-auto min-w-0 truncate pl-1.5 text-[13px] font-semibold tabular-nums text-white">
            {t('fractions.ownSelected', { n: formatCount(chosen.length), defaultValue: '{{n}} selected' })}
          </span>
          <button type="button" data-owned-bulk-hide disabled={!chosen.length || saving} onClick={() => void hideChosen()} className={BAR_BUTTON}>
            {inHidden ? <Eye /> : <EyeOff />}
            {inHidden ? t('fractions.ownShowShort', { defaultValue: 'Show' }) : t('fractions.ownHideShort', { defaultValue: 'Hide' })}
          </button>
          <button type="button" data-owned-bulk-sell disabled={!chosen.length} onClick={() => setSelling(true)} className={BAR_BUTTON}>
            <Tag />{t('fractions.sell')}
          </button>
          <button
            type="button"
            data-owned-bulk-delete
            disabled={!chosen.length}
            onClick={() => setRemoving(true)}
            aria-label={t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
            title={t('fractions.delFractions', { defaultValue: 'Delete fractions' })}
            className={BAR_BUTTON}
          >
            <Trash2 />
          </button>
          <button type="button" onClick={() => setPicked(null)} aria-label={t('fractions.cancel')} className={BAR_BUTTON}>
            <X />
          </button>
        </div>
      )}
      {wallet ? <DeleteFractionsDrawer wallet={wallet} position={deleting} onClose={() => setDeleting(null)} /> : null}
      {wallet ? (
        <BulkDeleteDrawer
          wallet={wallet}
          open={removing}
          onOpenChange={setRemoving}
          positions={chosen}
          onDone={() => { setRemoving(false); setPicked(null); }}
        />
      ) : null}
      <BulkSellDrawer
        open={selling}
        onOpenChange={setSelling}
        positions={chosen}
        listings={listings}
        onDone={() => { setSelling(false); setPicked(null); }}
        onPartial={(keys) => setPicked((prev) => new Set([...(prev ?? [])].filter((k) => !keys.includes(k))))}
      />
    </div>
  );
}
