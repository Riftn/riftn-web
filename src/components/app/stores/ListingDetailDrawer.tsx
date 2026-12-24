import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
/**
 * Listing Detail Drawer
 * =====================
 * Shows full listing details with Buy Now flow.
 *
 * The price the buyer pays is quoted by the server when this drawer opens, and
 * is the only price it will charge against. It used to be computed here, as
 * `priceUsd / prices.DHB` — and `useTokenPrices` reports DHB as 0 both before
 * its first fetch and after a failed one, so a hiccup in get-dhb-price made the
 * amount 0, sent ZERO DHB, and still wrote an order marked paid with the seller
 * notified. Now a missing price is a 503 that this drawer shows instead of a
 * free item, and the order row is written by the server after it has read the
 * transfer back off Base.
 */

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerClose, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ShopRecipient } from '@/lib/api/dehub/app-tokens';
import { ShippingAddressForm } from '@/components/app/live/ShippingAddressForm';
import { ShoppingCart, Loader2, ChevronLeft, Package, Truck, PauseCircle } from "lucide-react";
import ExternalLink from "@/components/ui/cut-icons/open-externally";

import MessageSquare from "@/components/ui/cut-icons/messages";
import ChevronRight from "@/components/ui/cut-icons/next";
import Share2 from "@/components/ui/cut-icons/feedshare";

import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { dehubLinkFor } from '@/lib/dehub-links';
import { useAuth } from '@/contexts/AuthContext';
import { useProductCheckout, type ProductQuote } from '@/hooks/use-product-checkout';
import { useNavigate } from 'react-router-dom';
import { openDmDock } from '@/hooks/use-dm-dock';
import X from '@/components/ui/cut-icons/close';
import { ReviewSection } from './ReviewSection';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { podProviderLabel, parsePodUrl } from '@/lib/pod-providers';
import { readVariants, variantPrice } from '@/lib/store-variants';
import { useSellerTakesMessages } from '@/hooks/use-seller-messages';
import { TokenAmount } from '@/components/app/DhbAmount';
import { TokenBalanceLine, TokensSoonNote, useTokenShortfall } from './TokenCheckout';

/** Earned NFTs for this group or product; nothing renders unless one was made. */
const LazyEarnNftStrip = lazy(() => import('@/components/app/earn/EarnNft'));

interface Props {
  listing: any;
  open: boolean;
  onClose: () => void;
}

/** Condition and category are database slugs; the pills want the reader's language. */
const CONDITION_KEYS: Record<string, string> = {
  new: 'stores.condNew',
  like_new: 'stores.condLikeNew',
  used: 'stores.condUsed',
};

const CATEGORY_KEYS: Record<string, string> = {
  digital: 'stores.catDigital',
  merch: 'stores.catMerch',
  art: 'stores.catArt',
  service: 'stores.catService',
  other: 'stores.catOther',
};

export function ListingDetailDrawer({ listing, open, onClose }: Props) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  // No stream attached: same quote → pay → verify path the live rail uses.
  const { getQuote, buy } = useProductCheckout(null);
  const navigate = useNavigate();
  const [quote, setQuote] = useState<ProductQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [shippingAddress, setShippingAddress] = useState('');
  const [recipient, setRecipient] = useState<ShopRecipient>();
  const [notes, setNotes] = useSurfaceDraft("components/app/stores/ListingDetailDrawer.tsx:notes", '', draftIdentity(listing));
  const [shareOpen, setShareOpen] = useState(false);
  const [variantId, setVariantId] = useState<string | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  const sellerAddress = listing?.wallet_address || listing?.stores?.wallet_address;
  const isSelf = !!walletAddress && walletAddress.toLowerCase() === sellerAddress?.toLowerCase();
  const sellerTakesMessages = useSellerTakesMessages(sellerAddress);
  const variants = readVariants(listing?.variants);
  const variant = variants.find(v => v.id === variantId) ?? null;
  const needsVariant = variants.length > 0 && !variant;
  const soldOut = variant ? variant.stock === 0 : listing?.stock_quantity === 0;
  const listingId = listing?.id as string | undefined;
  useEffect(() => {
    setImgIdx(0);
    setFailedImage(null);
    // Pre-pick the only option, or the first one in stock, so Buy works straight away.
    const opts = readVariants(listing?.variants);
    setVariantId((opts.find(v => v.stock !== 0) ?? opts[0])?.id ?? null);
    galleryRef.current?.scrollTo({ left: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingId]);
  // Quoting needs a Riftn token, so a signed-out browser would only get a 401
  // back. They see the USD price and Buy opens the login modal; the quote
  // fetches on its own once they are in, because this flips with it.
  // Print-on-demand listings are bought on the provider's site, never quoted here.
  const podUrl = listing?.external_url ? parsePodUrl(listing.external_url) : null;
  const canQuote = open && !!listingId && isAuthenticated && !isSelf && !soldOut && !podUrl && !needsVariant;

  // Re-quote on every open. A listing can sit in the grid for days and the peg
  // moves, so a quote from the last time this drawer was open is not one to
  // charge against. Skipped for the seller's own listing, which cannot be
  // bought — the server would answer 400 and the drawer would show it as an
  // error under a price the viewer was never going to pay.
  useEffect(() => {
    if (!canQuote) return;
    let cancelled = false;
    setQuote(null);
    setQuoteError(null);
    getQuote
      .mutateAsync({ listingId: listingId!, variantId })
      .then(q => { if (!cancelled) setQuote(q); })
      .catch((err: Error) => { if (!cancelled) setQuoteError(err.message); });
    return () => { cancelled = true; };
    // getQuote is a fresh mutation object each render; keying on the listing is
    // what stops this from re-firing forever.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canQuote, listingId, variantId]);

  const { short: tokensShort } = useTokenShortfall(quote);

  if (!listing) return null;

  const images = (listing.images as string[]) || [];
  const priceUsd = variantPrice(Number(listing.price), variant);
  const goTo = (i: number) => {
    const el = galleryRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  const needsShipping = !listing.is_digital;
  // Signed out, Buy is live purely to open the login modal — there is nothing
  // to charge yet. Signed in, it needs a server quote behind it.
  const canBuy = !isSelf && !soldOut && !needsVariant && (
    !isAuthenticated || (
      !!quote &&
      !quote.paymentsFrozen &&
      tokensShort === 0 &&
      (!needsShipping || shippingAddress.trim().length > 0) &&
      !buy.isPending
    )
  );

  const handleBuy = async () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (!quote) return;
    try {
      await buy.mutateAsync({
        quote,
        shippingAddress: shippingAddress.trim() || undefined,
        recipient: needsShipping ? recipient : undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch {
      // useProductCheckout toasts the reason; the drawer stays open so the
      // buyer can read it and retry without retyping their shipping address.
    }
  };

  return (
    <>
    <Drawer open={open && !shareOpen} onOpenChange={v => !v && onClose()}>
      <DrawerContent column hideClose className="bg-background text-foreground">
        <DrawerHeader className="flex flex-row items-center gap-2">
          <DrawerTitle className="min-w-0 flex-1 truncate text-left text-foreground">{listing.title}</DrawerTitle>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={t('stores.shareItem')}
            className="shrink-0 w-9 h-9 flex items-center justify-center rounded-xl hover:bg-accent text-foreground transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <DrawerClose asChild>
            <button type="button" aria-label={t('common.close')} className="grid size-9 shrink-0 place-items-center rounded-xl text-foreground hover:bg-accent">
              <X className="size-4" />
            </button>
          </DrawerClose>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Photo gallery: swipe on phones, arrows on devices with a mouse. */}
          {images.length > 0 && (
            <div className="group relative mx-auto aspect-square max-h-[40vh] overflow-hidden rounded-xl bg-muted">
              <div
                ref={galleryRef}
                data-vaul-no-drag
                onScroll={e => {
                  const el = e.currentTarget;
                  const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
                  if (i !== imgIdx) setImgIdx(i);
                }}
                className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {images.map((src, i) => (
                  <div key={`${src}-${i}`} className="h-full w-full shrink-0 snap-center">
                    {src !== failedImage ? (
                      <img src={src} alt={i === 0 ? listing.title : ''} loading={i === 0 ? 'eager' : 'lazy'} className="h-full w-full object-cover" onError={() => setFailedImage(src)} />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <ThemedIcon icon="images" alt="" className="w-14 h-14 object-contain opacity-70" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {images.length > 1 && (
                <>
                  <button type="button" data-on-media aria-label={t('common.previous', { defaultValue: 'Previous' })} onClick={() => goTo(Math.max(0, imgIdx - 1))} className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/60 p-1 text-white [@media(hover:hover)]:group-hover:block">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button type="button" data-on-media aria-label={t('common.next', { defaultValue: 'Next' })} onClick={() => goTo(Math.min(images.length - 1, imgIdx + 1))} className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/60 p-1 text-white [@media(hover:hover)]:group-hover:block">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1">
                    {images.map((_, i) => (
                      <div key={i} className={`h-1.5 w-1.5 rounded-full ${i === imgIdx ? 'bg-white' : 'bg-white/40'}`} />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Price & meta */}
          <div className="flex items-center justify-between">
            <div>
              {/* The DHB figure only ever comes from the server's quote. While
                  it is loading, or if pricing is down, the listing shows its
                  USD price — which is a display value and not something the
                  wallet can be asked to send. */}
              <span className="text-xl font-bold flex items-center gap-1.5 text-foreground">
                {quote ? <TokenAmount amount={quote.dhbAmount.toLocaleString()} coinClassName="w-5 h-5" /> : `$${priceUsd.toLocaleString()}`}
              </span>
              <p className="text-xs text-muted-foreground">${priceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</p>
            </div>
            <div className="flex gap-2">
              {listing.is_digital && <span className="text-xs bg-muted text-foreground px-2 py-0.5 rounded">{t('stores.digital')}</span>}
              <span className="text-xs bg-muted px-2 py-0.5 rounded capitalize text-foreground">{t(CONDITION_KEYS[listing.condition] ?? 'stores.condUsed')}</span>
              <span className="text-xs bg-muted px-2 py-0.5 rounded capitalize text-foreground">{t(CATEGORY_KEYS[listing.category] ?? 'stores.catOther')}</span>
            </div>
          </div>

          {variants.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">{t('stores.pickOption', { defaultValue: 'Pick an option' })}</p>
              <div className="flex flex-wrap gap-2" role="radiogroup">
                {variants.map(v => {
                  const selected = v.id === variantId;
                  const out = v.stock === 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={out}
                      onClick={() => setVariantId(v.id)}
                      className={`min-h-9 rounded-lg border px-3 text-sm transition-colors disabled:opacity-45 ${selected ? 'border-foreground bg-foreground text-background' : 'border-border bg-muted text-foreground [@media(hover:hover)]:hover:border-foreground/40'}`}
                    >
                      {v.label}
                      {v.price != null && <span className={selected ? 'ml-1.5 opacity-80' : 'ml-1.5 text-muted-foreground'}>${v.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>}
                      {out && <span className="ml-1.5">· {t('stores.soldOutStatus')}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {podUrl && (
            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted">
              <Package className="w-4 h-4 text-foreground shrink-0 mt-0.5" />
              <p className="text-xs text-foreground">
                {t('stores.podNote', { provider: podProviderLabel(listing.pod_provider) ?? podUrl.hostname })}
              </p>
            </div>
          )}

          {/* Description */}
          {listing.description && (
            <p className="text-sm whitespace-pre-wrap text-foreground">{listing.description}</p>
          )}

          {/* Stock */}
          <div className="flex items-center gap-2 text-xs text-foreground">
            <Package className="w-3.5 h-3.5" />
            {(() => {
              const stock = variant ? variant.stock : listing.stock_quantity;
              return stock === null || stock === undefined
                ? t('stores.unlimitedStock')
                : stock === 0
                  ? t('stores.soldOutStatus')
                  : t('stores.availableCount', { count: stock });
            })()}
          </div>

          {/* Shipping */}
          {!listing.is_digital && listing.shipping_info && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Truck className="w-3.5 h-3.5" />
              {listing.shipping_info}
            </div>
          )}

          {/* Seller */}
          <button
            onClick={() => { onClose(); navigate(`/app/stores/${listing.store_id}`); }}
            className="flex items-center gap-2 text-sm transition-colors text-foreground"
          >
            <Avatar className="w-6 h-6">
              <AvatarImage src={listing.stores?.avatar_url || undefined} className="object-cover" alt="" />
              <AvatarFallback className="bg-muted text-[10px] font-bold text-foreground">
                {(listing.stores?.name || 'S')[0].toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {listing.stores?.name || t('stores.store')}
          </button>

          <Suspense fallback={null}>
            <LazyEarnNftStrip action="buy_product" targetId={listing.id} className="my-0" />
          </Suspense>

          {/* Reviews */}
          <ReviewSection listingId={listing.id} sellerAddress={sellerAddress} />

          {/* Pricing state. A quote that never arrives is the case this whole
              path exists for: no quote means no purchase, rather than a
              purchase for nothing. */}
          {isAuthenticated && !isSelf && !soldOut && !podUrl && !needsVariant && !quote && (
            quoteError ? (
              <p className="text-sm text-red-400">{quoteError}</p>
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />{_copy("copy.ac1528d83ae7", { defaultValue: " Getting price…" })}</div>
            )
          )}

          {/* DHB is ERC20Pausable and paused right now. Saying so beats letting
              the wallet open, charge gas, and revert. Recomputed per quote, so
              this disappears on its own once the token is unpaused. */}
          {quote?.tokensSoon && <TokensSoonNote className="border-border bg-muted text-foreground" />}

          {quote?.paymentsFrozen && !quote.tokensSoon && (
            <div className="flex gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10">
              <PauseCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-200/90">
                <p className="font-semibold text-amber-300">{t('stores.transfersPaused')}</p>
                <p className="mt-0.5">
                  {t('stores.buyingUnavailable')}
                </p>
              </div>
            </div>
          )}

          {/* Buy form */}
          {!isSelf && !soldOut && !podUrl && quote && !quote.paymentsFrozen && (
            <>
              {needsShipping && (
                <ShippingAddressForm onChange={(line, fields) => { setShippingAddress(line); setRecipient(fields); }} />
              )}
              <div>
                <Label className="text-foreground">{t('stores.noteToSeller')}</Label>
                <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('stores.notePlaceholder')} className="bg-muted border-border text-foreground placeholder:text-muted-foreground" />
              </div>
              <TokenBalanceLine quote={quote} className="text-foreground" />
            </>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            {podUrl && (
              <Button asChild className="flex-1">
                <a href={podUrl.href} target="_blank" rel="noopener noreferrer nofollow">
                  <ExternalLink className="w-4 h-4 mr-2" />
                  {t('stores.podBuyOn', { provider: podProviderLabel(listing.pod_provider) ?? podUrl.hostname })}
                </a>
              </Button>
            )}
            {!isSelf && !podUrl && (
              <Button onClick={handleBuy} disabled={!canBuy} className="flex-1">
                {buy.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
                {soldOut ? t('stores.soldOutButton') : buy.isPending ? t('stores.confirmingPayment') : quote?.payWithTokens ? t('stores.payWithTokens', { defaultValue: 'Pay with tokens' }) : t('stores.buyNow')}
              </Button>
            )}
            {/* Docks the thread bottom-right instead of navigating — the buyer
                keeps the listing they were reading open behind it. */}
            {sellerTakesMessages && (
              <Button variant="outline" onClick={() => { if (!isAuthenticated) { openLoginModal(); return; } onClose(); openDmDock({ address: sellerAddress }); }} className="flex-1">
                <MessageSquare className="w-4 h-4 mr-2" />
                {t('stores.messageSeller')}
              </Button>
            )}
          </div>

          {buy.isPending && !quote?.payWithTokens && (
            <p className="text-[11px] text-center text-muted-foreground">{_copy("copy.30e0ca60e549", { defaultValue: "Don't close this — the order is written once the transfer is confirmed on Base." })}</p>
          )}
        </div>
      </DrawerContent>
    </Drawer>

    {/* Sibling, not a child: a Drawer nested inside another Drawer's root is
        how the "DialogPortal must be used within Dialog" crash gets in. */}
    <ShareEntityDrawer
      open={shareOpen}
      onOpenChange={setShareOpen}
      url={dehubLinkFor.listing(listing.store_id, listing.id)}
      shareTitle={listing.title}
      onLeave={onClose}
    />
    </>
  );
}
