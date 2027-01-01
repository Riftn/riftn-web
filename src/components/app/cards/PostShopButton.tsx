import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePostForSale } from '@/hooks/use-post-for-sale';
import { usePostNftListing } from '@/hooks/use-post-nft-listing';
import type { MarketOrder } from '@/lib/market/market-data';
import type { FractionListing } from '@/hooks/use-fraction-marketplace';
import { cn } from '@/lib/utils';
import { cornerDrop, HEADER_ICON_SIZE, headGap } from './PostHeaderOptionsButton';

const BuyFractionDrawer = lazy(() => import('@/components/app/fractions/BuyFractionDrawer').then((m) => ({ default: m.BuyFractionDrawer })));
const NftSheet = lazy(() => import('@/components/app/nft-market/NftSheet').then((m) => ({ default: m.NftSheet })));

interface PostShopButtonProps {
  tokenId?: string | number;
  /** In a card's corner: the parent's flex gap, and whether the dots come next (or the bolt). */
  head?: { rowGap: number; beforeDots: boolean };
  className?: string;
  iconClassName?: string;
}

/**
 * The trolley beside a post's three dots, on every post type. Only posts that
 * are for sale have one, in fractions or whole; a tap opens the buy sheet over
 * the feed.
 */
export function PostShopButton({ tokenId, head, className, iconClassName, ...rest }: PostShopButtonProps & Record<`data-${string}`, string | undefined>) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const id = Number(tokenId) > 0 ? String(tokenId) : undefined;
  const listing = usePostForSale(id, walletAddress);
  const whole = usePostNftListing(id, walletAddress);
  // The listing that was tapped stays put while its sheet is open.
  const [tapped, setTapped] = useState<FractionListing | null>(null);
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<MarketOrder | null>(null);
  // Stays mounted after the first tap, so the sheet can close with its motion.
  const [sheetUsed, setSheetUsed] = useState(false);
  if (!listing && !whole && !open && !sheetUsed) return null;

  const icon: CSSProperties | undefined = head
    ? { width: HEADER_ICON_SIZE, height: HEADER_ICON_SIZE, translate: `0 ${cornerDrop(HEADER_ICON_SIZE)}px` }
    : undefined;
  return (
    <>
      <button
        type="button"
        data-post-shop
        {...rest}
        onClick={(event) => { event.stopPropagation(); if (listing) { setTapped(listing); setOpen(true); } else { setSheetUsed(true); setOrder(whole); } }}
        aria-label={t('fractions.forSaleTab', { defaultValue: 'For sale' })}
        className={cn(head && 'relative shrink-0 text-zinc-400 transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-3 hover:text-white active:scale-95', className)}
        style={head ? { marginRight: headGap(head.rowGap, head.beforeDots) } : undefined}
      >
        <ShoppingCart className={iconClassName} data-corner-dots={head ? '' : undefined} style={icon} />
      </button>
      {tapped && (
        // The sheet is a portal, but its clicks still bubble to the card here.
        <span className="contents" data-no-navigate onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
          <Suspense fallback={null}>
            <BuyFractionDrawer listing={tapped} open={open} onOpenChange={setOpen} />
          </Suspense>
        </span>
      )}
      {sheetUsed && (
        <span className="contents" data-no-navigate onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
          <Suspense fallback={null}>
            <NftSheet
              target={order && { chainId: order.chainId, contract: order.contract, tokenId: order.tokenId, standard: order.standard, name: order.nftName, image: order.nftImage, collectionName: order.collectionName, postTokenId: id }}
              onClose={() => setOrder(null)}
            />
          </Suspense>
        </span>
      )}
    </>
  );
}
