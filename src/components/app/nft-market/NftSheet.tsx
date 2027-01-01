import { withSaleCheck } from './sale-check';
import { shortDay } from '@/lib/short-date';
import { cn } from '@/lib/utils';
import { TokenAmount } from '@/components/app/DhbAmount';
/**
 * NFT sheet: everything you can do with one NFT on the market.
 *
 * Buy the cheapest listing, list yours, make or accept an offer, cancel your
 * own orders, and see recent sales. Every trade is one Seaport swap, so the
 * buyer and seller never wait on each other.
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Interface, parseUnits } from 'ethers';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { AuthContext } from '@/contexts/AuthContext';
import { readContract } from '@/lib/contracts/aa-utils';
import type { ChainId } from '@/components/app/ChainSelector';
import {
  CHAIN_LABEL,
  EXPLORER,
  addAlert,
  cancelOrder,
  ensureNftApproval,
  ensureTokenAllowance,
  ensureWrapped,
  fetchMarketConfig,
  fetchNft,
  fetchTerms,
  fillOrder,
  postOrder,
  isBuyable,
  listingCurrencies,
  offerCurrency,
  walletAddress,
  type MarketCurrency,
  type MarketOrder,
} from '@/lib/market/market';
import { NATIVE, buildListing, buildOffer, priceNow, type RoyaltyTerm } from '@/lib/market/seaport';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { NftArt, formatPrice } from './NftCard';
import { AuctionBox } from './AuctionBox';
import { BurnNftDialog } from './BurnNftDialog';
import { burnNft } from '@/lib/market/burn';
import { CollectorPanel } from '@/components/app/collect/CollectorPanel';
import { OwnersSection } from '@/components/app/fractions/OwnersSection';
import { useEdition } from '@/hooks/use-edition';
import { fetchAuctionForNft, type Auction } from '@/lib/api/dehub/collect';
import { PersonName } from '@/components/app/person/PersonName';
import { formatCount } from '@/lib/format-count';
import { deviceWidth, fitImage } from '@/lib/media-url';
import { StatusNote } from '@/components/app/StatusNote';

export interface NftSheetTarget {
  chainId: number;
  contract: string;
  tokenId: string;
  standard?: 'erc721' | 'erc1155';
  name?: string | null;
  image?: string | null;
  postTokenId?: string;
  collectionName?: string | null;
  /** Opened from "Burn" in an NFT's menu: ask to burn it as soon as the wallet is seen to hold it. */
  burn?: boolean;
  /** Opens on a form: `offerUnlisted` only when there is nothing to buy or bid on instead. */
  start?: 'offer' | 'offerUnlisted' | 'list';
}

const HOLD_IFACE = new Interface([
  'function ownerOf(uint256) view returns (address)',
  'function balanceOf(address,uint256) view returns (uint256)',
  'function supportsInterface(bytes4) view returns (bool)',
]);

const DAYS = [7, 30, 90];

export function errorText(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string } | null;
  const msg = err?.shortMessage || err?.message || String(e);
  if (/user rejected|denied|cancell?ed by user/i.test(msg)) return 'Cancelled in your wallet';
  return msg.length > 160 ? `${msg.slice(0, 157)}…` : msg;
}

export async function heldAmount(t: NftSheetTarget, me: string): Promise<{ held: bigint; standard: 'erc721' | 'erc1155' }> {
  const is721 = t.standard
    ? t.standard === 'erc721'
    : await readContract<boolean>(t.contract, HOLD_IFACE, 'supportsInterface', ['0x80ac58cd'], t.chainId as ChainId).catch(() => false);
  if (is721) {
    const owner = await readContract<string>(t.contract, HOLD_IFACE, 'ownerOf', [t.tokenId], t.chainId as ChainId).catch(() => '');
    return { held: owner.toLowerCase() === me ? 1n : 0n, standard: 'erc721' };
  }
  const bal = await readContract<bigint>(t.contract, HOLD_IFACE, 'balanceOf', [me, t.tokenId], t.chainId as ChainId).catch(() => 0n);
  return { held: BigInt(bal), standard: 'erc1155' };
}

/** The one owner of an NFT outside Riftn; null for ones with many copies, which no single read can list. */
async function singleOwner(t: NftSheetTarget): Promise<string | null> {
  if (t.standard === 'erc1155') return null;
  const owner = await readContract<string>(t.contract, HOLD_IFACE, 'ownerOf', [t.tokenId], t.chainId as ChainId).catch(() => '');
  return /^0x0*$/.test(owner) ? null : owner.toLowerCase() || null;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-zinc-500">{label}</span>
      <span className={`tabular-nums ${strong ? 'font-semibold text-white' : 'text-zinc-300'}`}>{value}</span>
    </div>
  );
}

function Chips<T extends string | number>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <GlowTabs
      value={String(value)}
      onChange={(id) => { const o = options.find((x) => String(x.id) === id); if (o) onChange(o.id); }}
      tabs={options.map((o) => ({ id: String(o.id), label: o.label }))}
    />
  );
}

/** Fee terms for a bundle: each NFT's royalty on its even share of the price, per creator. */
async function bundleTerms(items: NftSheetTarget[], price: bigint, currency: string) {
  const share = price / BigInt(items.length);
  const all = await Promise.all(
    items.map((i) => fetchTerms({ chainId: i.chainId, contract: i.contract, tokenId: i.tokenId, price: share.toString(), currency })),
  );
  const byReceiver = new Map<string, bigint>();
  for (const t of all) {
    for (const r of Array.isArray(t.royalty) ? t.royalty : t.royalty ? [t.royalty] : []) {
      byReceiver.set(r.receiver, (byReceiver.get(r.receiver) ?? 0n) + BigInt(r.amount));
    }
  }
  const royalty: RoyaltyTerm[] = [...byReceiver].map(([receiver, amount]) => ({ receiver, amount: amount.toString() }));
  return { feeRecipient: all[0]?.feeRecipient ?? null, feeBps: all[0]?.feeBps ?? 0, fee: '0', royalty };
}

function royaltyTotal(r: RoyaltyTerm | RoyaltyTerm[] | null | undefined, skip: string): bigint {
  if (!r) return 0n;
  return (Array.isArray(r) ? r : [r]).filter((x) => x.receiver.toLowerCase() !== skip).reduce((s, x) => s + BigInt(x.amount), 0n);
}

export function NftSheet({
  target,
  bundle,
  collectionOffer,
  onClose,
  auctionPreview,
}: {
  target: NftSheetTarget | null;
  /** Opens straight into an offer on any NFT in the target's collection. */
  collectionOffer?: boolean;
  /** Two to four NFTs to list together; opens straight into the listing form. */
  bundle?: NftSheetTarget[] | null;
  onClose: () => void;
  /** State gallery: show this auction instead of asking the server. */
  auctionPreview?: Auction | null;
}) {
  const { t } = useTranslation();
  // useContext, not useAuth: the state gallery renders this sheet with no AuthProvider.
  const auth = useContext(AuthContext);
  const isAuthenticated = !!auth?.isAuthenticated;
  const authWallet = auth?.walletAddress ?? null;
  const qc = useQueryClient();
  const open = !!target;
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'list' | 'offer' | 'alert'>('view');
  // Deciding which part to open on; the loading shape shows until then.
  const [starting, setStarting] = useState(!!target?.start);
  const [burnOpen, setBurnOpen] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [endText, setEndText] = useState('');
  const [anyInCollection, setAnyInCollection] = useState(false);
  const [alertScope, setAlertScope] = useState<'token' | 'collection'>('collection');
  const isBundle = !!bundle && bundle.length > 1;
  const [currency, setCurrency] = useState<string>(NATIVE);
  const [priceText, setPriceText] = useState('');
  const [days, setDays] = useState(30);
  const [qty, setQty] = useState('1');

  useEffect(() => {
    setMode(isBundle ? 'list' : collectionOffer ? 'offer' : 'view');
    setPriceText('');
    setEndText('');
    setDropping(false);
    setAnyInCollection(!!collectionOffer);
    setQty('1');
    setBusy(null);
    setStarting(!!target?.start);
  }, [target?.chainId, target?.contract, target?.tokenId, target?.start, isBundle, collectionOffer]);

  const me: string = String(authWallet ?? '').toLowerCase();

  const config = useQuery({ queryKey: ['nft-market', 'config'], queryFn: fetchMarketConfig, staleTime: 10 * 60_000, enabled: open });
  const detail = useQuery({
    queryKey: ['nft-market', 'nft', target?.chainId, target?.contract, target?.tokenId],
    queryFn: () => fetchNft(target!.chainId, target!.contract, target!.tokenId),
    enabled: open,
    staleTime: 15_000,
  });
  // Create-tab NFTs carry copies, royalties and owner extras; posts do not.
  const edition = useEdition(open && detail.data?.isDehub && !isBundle ? target?.tokenId : null);
  const holding = useQuery({
    queryKey: ['nft-market', 'held', target?.chainId, target?.contract, target?.tokenId, me],
    queryFn: () => heldAmount(target!, me),
    enabled: open && !!me,
    staleTime: 15_000,
  });

  const currencies: MarketCurrency[] = useMemo(
    () => config.data?.chains.find((c) => c.chainId === target?.chainId)?.currencies ?? [],
    [config.data, target?.chainId],
  );
  // Listings in the chain's coin (ETH / BNB / POL); offers in its wrapped coin.
  const listCurs = useMemo(() => listingCurrencies(currencies), [currencies]);
  const offerCur = offerCurrency(currencies);
  const cur = mode === 'offer' ? offerCur : listCurs.find((c) => c.address === currency) ?? listCurs[0];

  const parse = (text: string) => {
    try {
      if (!cur || !text.trim()) return 0n;
      return parseUnits(text.trim(), cur.decimals);
    } catch {
      return 0n;
    }
  };
  const priceWei = useMemo(() => parse(priceText), [priceText, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const endWei = useMemo(() => (dropping ? parse(endText) : 0n), [endText, cur, dropping]); // eslint-disable-line react-hooks/exhaustive-deps
  const endValid = !dropping || (endWei > 0n && endWei < priceWei);

  const standard = holding.data?.standard ?? target?.standard ?? 'erc721';
  const terms = useQuery({
    queryKey: ['nft-market', 'terms', target?.chainId, target?.contract, target?.tokenId, priceWei.toString(), cur?.address, isBundle ? bundle!.map((b) => b.tokenId).join(',') : ''],
    queryFn: () =>
      isBundle
        ? bundleTerms(bundle!, priceWei, cur!.address)
        : fetchTerms({ chainId: target!.chainId, contract: target!.contract, tokenId: anyInCollection && mode === 'offer' ? '0' : target!.tokenId, price: priceWei.toString(), currency: cur!.address }),
    enabled: open && (mode === 'list' || mode === 'offer') && priceWei > 0n && !!cur,
    staleTime: 60_000,
  });

  const nft = detail.data?.nft;
  const name = isBundle
    ? t('nftMarket.bundleOf', { defaultValue: 'Bundle of {{n}}', n: bundle!.length })
    : nft?.name?.trim() || target?.name?.trim() || `#${target?.tokenId ?? ''}`;
  // The grid's CDN art first: it is already loaded, and the API's copy can be slower.
  const image = target?.image ?? nft?.image ?? null;
  const collection = nft?.collectionName ?? target?.collectionName ?? null;
  const listings = detail.data?.listings ?? [];
  const offers = detail.data?.offers ?? [];
  const sales = detail.data?.sales ?? [];
  // Power first: it is what collectors compare.
  const traits = [...(nft?.attributes ?? [])].sort((a, b) => Number(/power/i.test(b.trait)) - Number(/power/i.test(a.trait)));
  const held = holding.data?.held ?? 0n;
  const burnAsked = !!target?.burn && !isBundle && held > 0n;
  useEffect(() => { if (burnAsked) setBurnOpen(true); }, [burnAsked, target]);
  const cheapest = listings.find((l) => l.maker !== me && isBuyable(l)) ?? null;
  const auction = useQuery({
    queryKey: ['nft-market', 'auction', target?.chainId, target?.contract.toLowerCase(), target?.tokenId],
    queryFn: () => fetchAuctionForNft(target!.chainId, target!.contract, target!.tokenId),
    enabled: open && !!target && ((starting && target.start === 'offerUnlisted') || (!!detail.data?.isDehub && !isBundle && auctionPreview === undefined)),
    staleTime: 15_000,
  });
  const singlePost = (detail.data?.isDehub || target?.postTokenId) && edition.data?.supply === 1;
  const listed = !!singlePost && listings.some(order => order.status === 'active');
  const saleBlocked = listed || (singlePost && auction.data?.auction?.status === 'live');
  const startKnown = !detail.isLoading && !config.isLoading && !holding.isLoading && !auction.isLoading;
  useEffect(() => {
    if (!starting || !startKnown) return;
    setStarting(false);
    if (!isAuthenticated || detail.isError) return;
    if (target?.start === 'list') {
      if (held > 0n && !saleBlocked) setMode('list');
    } else if (held === 0n && offerCur && (target?.start === 'offer' || (!cheapest && auction.data?.auction?.status !== 'live'))) {
      setMode('offer');
    }
  }, [starting, startKnown, isAuthenticated, detail.isError, target?.start, held, offerCur, cheapest, auction.data, saleBlocked]);
  const mine = [...listings, ...offers].filter((o) => o.maker === me);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['nft-market'] });
  };

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      toast.success(done);
      refresh();
      setMode('view');
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const saveAlert = () =>
    run(
      'alert',
      async () => {
        if (!target) return;
        const max = priceText.trim() ? Number(priceText.trim()) : null;
        await addAlert({
          chainId: target.chainId,
          contract: target.contract,
          tokenId: alertScope === 'token' ? target.tokenId : null,
          maxPrice: max && max > 0 ? max : null,
          currency: max ? cur?.address ?? null : null,
        });
      },
      t('nftMarket.alertSaved', { defaultValue: 'Alert on. We will tell you when one is listed.' }),
    );

  const buy = (order: MarketOrder) =>
    run(`fill:${order.orderHash}`, async () => fillOrder(order, await walletAddress()), t('nftMarket.bought', { defaultValue: 'Bought. It is in your wallet now.' }));

  const accept = (order: MarketOrder) =>
    run(`fill:${order.orderHash}`, async () => {
      const me = await walletAddress();
      if (order.isCollection && target) await ensureNftApproval(target.contract, me, target.chainId);
      return fillOrder(order, me, target?.tokenId);
    }, t('nftMarket.sold', { defaultValue: 'Sold. The payment is in your wallet.' }));

  const burn = () =>
    run('burn', async () => {
      if (!target) return;
      const from = await walletAddress();
      await burnNft({ chainId: target.chainId, contract: target.contract, tokenId: target.tokenId, standard }, from, standard === 'erc1155' ? held : 1n);
      setBurnOpen(false);
      void qc.invalidateQueries({ queryKey: ['collected-nfts'] });
      onClose();
    }, t('nftMarket.burned', { defaultValue: 'Burned. It has left your wallet for good.' }));

  const cancel = (order: MarketOrder) =>
    run(`cancel:${order.orderHash}`, () => cancelOrder(order), t('nftMarket.cancelled', { defaultValue: 'Cancelled' }));

  const submit = () => {
    if (!target || !cur || priceWei <= 0n || !terms.data || !terms.data.feeRecipient) return;
    const feeTerms = { feeRecipient: terms.data.feeRecipient, feeBps: terms.data.feeBps, royalty: terms.data.royalty };
    if (mode === 'list') {
      if (!endValid) return;
      const amount = standard === 'erc1155' ? String(Math.max(1, Math.min(Number(qty) || 1, Number(held) || 1))) : '1';
      const nfts = isBundle
        ? bundle!.map((b) => ({ contract: b.contract, tokenId: b.tokenId, standard: b.standard ?? 'erc721', amount: '1' }))
        : { contract: target.contract, tokenId: target.tokenId, standard, amount };
      return run(
        'post',
        () => withSaleCheck(isBundle ? bundle! : [target], t('nftMarket.saleBusy', { defaultValue: 'A sale or auction is already in progress.' }), async () => {
          const seller = await walletAddress();
          const contracts = isBundle ? [...new Set(bundle!.map((b) => b.contract))] : [target.contract];
          for (const c of contracts) await ensureNftApproval(c, seller, target.chainId);
          await postOrder('listing', target.chainId, seller, (counter) =>
            buildListing({ seller, nft: nfts, currency: cur.address, price: priceWei, endPrice: dropping ? endWei : undefined, terms: feeTerms, days, counter }),
          );
        }),
        t('nftMarket.listed', { defaultValue: 'Listed. Anyone can buy it now.' }),
      );
    }
    return run(
      'post',
      async () => {
        const buyer = await walletAddress();
        // Offers pay in the wrapped coin: wrap what is missing, then let Seaport use it.
        await ensureWrapped(cur.address, buyer, priceWei, target.chainId);
        await ensureTokenAllowance(cur.address, buyer, priceWei, target.chainId);
        await postOrder('offer', target.chainId, buyer, (counter) =>
          buildOffer({ buyer, nft: { contract: target.contract, tokenId: target.tokenId, standard, amount: '1' }, currency: cur.address, price: priceWei, terms: feeTerms, days, counter, collection: anyInCollection }),
        );
      },
      t('nftMarket.offered', { defaultValue: 'Offer sent. The holder can accept it any time.' }),
    );
  };

  const fee = priceWei > 0n && cur ? (priceWei * BigInt(cur.feeBps)) / 10_000n : 0n;
  const royalty = royaltyTotal(terms.data?.royalty, mode === 'list' ? me : '0x0');
  const proceeds = terms.data && priceWei > 0n ? priceWei - fee - royalty : 0n;
  const fmt = (v: bigint) => (cur ? `${formatPrice(v.toString(), cur.decimals)} ${cur.symbol}` : '');
  const ready = isAuthenticated && priceWei > 0n && endValid && !!terms.data?.feeRecipient && !terms.isFetching;

  // Where it lives, whose set it is from, and how many you have: one line.
  const facts = [
    CHAIN_LABEL[target?.chainId ?? 0],
    detail.data?.isDehub ? t('nftMarket.dehubPost', { defaultValue: 'Riftn post' }) : collection,
    held > 0n ? t('nftMarket.youHold', { defaultValue: 'You hold {{n}}', n: held.toString() }) : null,
  ].filter(Boolean).join(' · ');

  return (
    <>
    {/* The burn question takes this sheet's place instead of stacking on it. */}
    <Drawer open={open && !burnOpen} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent glass data-nft-sheet className="max-h-[92vh]">
        <DrawerHeader className="sr-only">
          <DrawerTitle>{name}</DrawerTitle>
        </DrawerHeader>
        <div className="mx-auto w-full max-w-xl overflow-y-auto px-4 pb-8">
          {/* The art leads, big, with its own colours glowing behind it. Forms put it away so the fields fit. */}
          {mode === 'view' && !starting ? <div className="relative mt-12 overflow-hidden rounded-2xl" style={{ background: '#09090b' }}>
            {!isBundle && image ? (
              <img src={fitImage(image, 60)} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl" />
            ) : null}
            {isBundle ? (
              <div className="relative mx-auto grid aspect-square w-full max-w-[22rem] grid-cols-2 gap-0.5 overflow-hidden">
                {bundle!.slice(0, 4).map((b) => <NftArt key={`${b.contract}:${b.tokenId}`} src={b.image ?? null} alt={b.name ?? ''} className="h-full w-full" />)}
              </div>
            ) : (
              <NftArt key={`${target?.contract}:${target?.tokenId}`} width={deviceWidth(352)} src={image} fallback={nft?.image ?? null} postTokenId={target?.postTokenId} alt={name} className="relative mx-auto aspect-square max-h-[42vh] w-full max-w-[22rem] !object-contain animate-in zoom-in-95 duration-500" />
            )}
          </div> : null}
          <div className={cn('flex min-w-0 flex-col gap-1', mode === 'view' && !starting ? 'mt-3' : 'mt-12')}>
            <p className="line-clamp-2 text-[20px] font-extrabold leading-tight text-white">{name}</p>
            <p className="truncate text-[13px] text-zinc-500">{facts}</p>
          </div>

          {detail.isLoading || starting ? (
            <div aria-busy="true" className="mt-4 flex flex-col gap-4">
              <div className="h-[66px] rounded-xl theme-skeleton" />
              <div className="flex gap-2"><div className="h-[42px] w-32 rounded-[10px] theme-skeleton" /><div className="h-[42px] w-24 rounded-[10px] theme-skeleton" /></div>
            </div>
          ) : mode === 'view' ? (
            <div className="mt-4 flex flex-col gap-4">
              {cheapest ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[18px] font-bold tabular-nums text-white">
                      <TokenAmount amount={formatPrice(priceNow(cheapest), cheapest.currencyDecimals)} currency={cheapest.currencySymbol} />
                    </p>
                    {cheapest.amount !== '1' ? <p className="text-[12px] text-zinc-500">×{formatCount(Number(cheapest.amount))}</p> : null}
                    {cheapest.endPrice && cheapest.endPrice !== cheapest.price ? (
                      <p className="text-[12px] text-zinc-500">
                        {t('nftMarket.dropsTo', {
                          defaultValue: 'Price drops to {{price}} by {{date}}',
                          price: `${formatPrice(cheapest.endPrice, cheapest.currencyDecimals)} ${cheapest.currencySymbol}`,
                          date: shortDay(cheapest.endTime),
                        })}
                      </p>
                    ) : null}
                    {(cheapest.items?.length ?? 1) > 1 ? (
                      <p className="text-[12px] text-zinc-500">{t('nftMarket.inBundle', { defaultValue: 'Sold as a bundle of {{n}}', n: cheapest.items!.length })}</p>
                    ) : null}
                  </div>
                  <KitButton disabled={!isAuthenticated || !!busy} onClick={() => buy(cheapest)}>
                    {busy === `fill:${cheapest.orderHash}` ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftMarket.buy', { defaultValue: 'Buy' })}
                  </KitButton>
                </div>
              ) : null}

              {!isBundle && target ? (
                <AuctionBox
                  listed={listed}
                  target={target}
                  me={me}
                  isAuthenticated={isAuthenticated}
                  held={held}
                  standard={standard}
                  dhb={offerCur}
                  offers={offers}
                  name={name}
                  image={image}
                  preview={auctionPreview}
                />
              ) : null}

              {!isBundle && target && detail.data?.isDehub && (edition.data?.nftOnly || edition.data?.madeInCreate) && edition.data?.creationKind !== 'fraction' && !auctionPreview ? (
                <CollectorPanel tokenId={target.tokenId} chainId={target.chainId} />
              ) : null}

              {isAuthenticated ? <div className="flex flex-wrap gap-2">
                {held > 0n && !saleBlocked ? (
                  <KitButton variant={cheapest ? 'quiet' : 'primary'} onClick={() => { setCurrency(NATIVE); setMode('list'); }}>
                    {t('nftMarket.listForSale', { defaultValue: 'List for sale' })}
                  </KitButton>
                ) : null}
                {held > 0n && !isBundle ? (
                  <KitButton variant="quiet" data-nft-burn onClick={() => setBurnOpen(true)}>
                    {t('nftMarket.burn', { defaultValue: 'Burn' })}
                  </KitButton>
                ) : null}
                {offerCur && held === 0n ? (
                  <KitButton variant="quiet" onClick={() => setMode('offer')}>
                    {t('nftMarket.makeOffer', { defaultValue: 'Make an offer' })}
                  </KitButton>
                ) : null}
                {held === 0n ? (
                  <KitButton variant="quiet" onClick={() => { setPriceText(''); setCurrency(NATIVE); setMode('alert'); }}>
                    {t('nftMarket.priceAlert', { defaultValue: 'Price alert' })}
                  </KitButton>
                ) : null}
              </div> : null}
              {!isAuthenticated ? (
                <div className="flex flex-col gap-2">
                  <KitButton onClick={() => auth?.openLoginModal?.()}>{t('nftMarket.signInToTradeCta', { defaultValue: 'Sign in to trade' })}</KitButton>
                  <p className="text-[12.5px] text-zinc-500">{t('nftMarket.signInToTrade', { defaultValue: 'Sign in with your wallet to buy, sell or make offers.' })}</p>
                </div>
              ) : null}

              {!isBundle && traits.length ? (
                <section data-nft-traits className="flex flex-col gap-2">
                  <h3 className="text-[13px] font-semibold text-white">{t('nftMarket.traits', { defaultValue: 'Traits' })}</h3>
                  <dl className="divide-y divide-white/10">
                    {traits.map((a, i) => (
                      <div key={`${a.trait}:${i}`} className="flex min-w-0 items-baseline justify-between gap-3 py-2 text-[13px]">
                        <dt className="min-w-0 truncate text-zinc-400">{a.trait || '·'}</dt>
                        <dd className="min-w-0 truncate font-semibold text-white" title={a.value}>{a.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}

              {!isBundle && target && !auctionPreview ? (
                detail.data?.isDehub
                  ? <OwnersSection tokenId={target.tokenId} />
                  : <OwnersSection readKey={`${target.chainId}:${target.contract.toLowerCase()}:${target.tokenId}`} readOwner={() => singleOwner(target)} />
              ) : null}

              {offers.length ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[13px] font-semibold text-white">{t('nftMarket.offers', { defaultValue: 'Offers' })}</h3>
                  {offers.map((o) => (
                    <div key={o.orderHash} className="flex items-center justify-between gap-3 border-t border-white/10 pt-2">
                      <div className="min-w-0 text-[13px]">
                        <span className="tabular-nums text-white"><TokenAmount amount={formatPrice(o.price, o.currencyDecimals)} currency={o.currencySymbol} /></span>
                        {o.isCollection ? <span className="ml-2 text-zinc-400">{t('nftMarket.anyInCollection', { defaultValue: 'Any in collection' })}</span> : null}
                        <span className="ml-2 text-zinc-500"><PersonName handle address={o.maker} person={o.makerProfile} /></span>
                      </div>
                      {o.maker === me ? (
                        <KitButton variant="quiet" disabled={!!busy} onClick={() => cancel(o)}>
                          {busy === `cancel:${o.orderHash}` ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftMarket.cancel', { defaultValue: 'Cancel' })}
                        </KitButton>
                      ) : held > 0n && isBuyable(o) ? (
                        <KitButton disabled={!!busy} onClick={() => accept(o)}>
                          {busy === `fill:${o.orderHash}` ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftMarket.accept', { defaultValue: 'Accept' })}
                        </KitButton>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}

              {mine.filter((o) => o.kind === 'listing').length ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[13px] font-semibold text-white">{t('nftMarket.yourListings', { defaultValue: 'Your listings' })}</h3>
                  {mine.filter((o) => o.kind === 'listing').map((o) => (
                    <div key={o.orderHash} className="flex items-center justify-between gap-3 border-t border-white/10 pt-2">
                      <div className="min-w-0">
                        <span className="text-[13px] tabular-nums text-white">
                          {isBuyable(o) ? <TokenAmount amount={formatPrice(o.price, o.currencyDecimals)} currency={o.currencySymbol} /> : `${formatPrice(o.price, o.currencyDecimals)} DHB`}
                        </span>
                        {!isBuyable(o) ? (
                          <StatusNote className="mt-1">
                            {t('nftMarket.dhbPausedNote', { defaultValue: "Priced in old DHB, which can't be sent right now, so nobody can buy it. Cancel and relist in {{coin}}.", coin: listCurs[0]?.symbol ?? 'ETH' })}
                          </StatusNote>
                        ) : null}
                      </div>
                      <KitButton variant="quiet" disabled={!!busy} onClick={() => cancel(o)}>
                        {busy === `cancel:${o.orderHash}` ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftMarket.cancel', { defaultValue: 'Cancel' })}
                      </KitButton>
                    </div>
                  ))}
                </section>
              ) : null}

              {sales.length ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[13px] font-semibold text-white">{t('nftMarket.recentSales', { defaultValue: 'Recent sales' })}</h3>
                  {sales.slice(0, 6).map((s) => (
                    <a
                      key={s.orderHash}
                      href={s.fillTxHash ? `${EXPLORER[s.chainId]}/tx/${s.fillTxHash}` : undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-3 border-t border-white/10 pt-2 text-[13px]"
                    >
                      <span className="tabular-nums text-white"><TokenAmount amount={formatPrice(s.price, s.currencyDecimals)} currency={s.currencySymbol} /></span>
                      <span className="text-zinc-500">{s.filledAt ? shortDay(s.filledAt) : ''}</span>
                    </a>
                  ))}
                </section>
              ) : null}

              {!cheapest && !offers.length && !sales.length && held === 0n ? (
                <p className="text-[13px] text-zinc-500">{t('nftMarket.notListed', { defaultValue: 'Not for sale yet. Make an offer and the holder can accept it.' })}</p>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[15px] font-semibold text-white">
                {mode === 'list'
                  ? isBundle
                    ? t('nftMarket.listBundle', { defaultValue: 'List as a bundle' })
                    : t('nftMarket.listForSale', { defaultValue: 'List for sale' })
                  : mode === 'alert'
                    ? t('nftMarket.priceAlert', { defaultValue: 'Price alert' })
                    : t('nftMarket.makeOffer', { defaultValue: 'Make an offer' })}
              </p>
              {mode === 'alert' ? (
                <>
                  <Chips
                    value={alertScope}
                    options={[
                      { id: 'collection', label: t('nftMarket.anyInCollection', { defaultValue: 'Any in collection' }) },
                      { id: 'token', label: t('nftMarket.thisNft', { defaultValue: 'This NFT' }) },
                    ]}
                    onChange={(v) => setAlertScope(v as 'token' | 'collection')}
                  />
                  {listCurs.length > 1 ? <Chips value={currency} options={listCurs.map((c) => ({ id: c.address, label: c.symbol }))} onChange={(v) => setCurrency(String(v))} /> : null}
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] text-zinc-500">{t('nftMarket.alertUnder', { defaultValue: 'Tell me when listed at or under ({{symbol}}, optional)', symbol: cur?.symbol ?? '' })}</span>
                    <input
                      id="nft-market-alert"
                      inputMode="decimal"
                      value={priceText}
                      onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.]/g, ''))}
                      placeholder={t('nftMarket.anyPrice', { defaultValue: 'Any price' })}
                      className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-[16px] tabular-nums text-white outline-none"
                    />
                  </label>
                  <div className="flex gap-2">
                    <KitButton variant="quiet" disabled={!!busy} onClick={() => setMode('view')}>{t('nftMarket.back', { defaultValue: 'Back' })}</KitButton>
                    <KitButton disabled={!isAuthenticated || !!busy} onClick={saveAlert}>
                      {busy === 'alert' ? <Loader2 className="h-4 w-4 animate-spin" /> : t('nftMarket.turnOnAlert', { defaultValue: 'Turn on alert' })}
                    </KitButton>
                  </div>
                </>
              ) : null}
              {mode === 'offer' ? (
                <Chips
                  value={anyInCollection ? 'collection' : 'token'}
                  options={[
                    { id: 'token', label: t('nftMarket.thisNft', { defaultValue: 'This NFT' }) },
                    { id: 'collection', label: t('nftMarket.anyInCollection', { defaultValue: 'Any in collection' }) },
                  ]}
                  onChange={(v) => setAnyInCollection(v === 'collection')}
                />
              ) : null}
              {mode !== 'alert' ? <>
              {mode === 'list' && listCurs.length > 1 ? (
                <Chips value={currency} options={listCurs.map((c) => ({ id: c.address, label: c.symbol }))} onChange={(v) => setCurrency(String(v))} />
              ) : null}
              <label className="flex flex-col gap-1">
                <span className="text-[12px] text-zinc-500">
                  {mode === 'list'
                    ? t('nftMarket.priceBuyerPays', { defaultValue: 'Price the buyer pays ({{symbol}})', symbol: cur?.symbol ?? '' })
                    : t('nftMarket.yourOffer', { defaultValue: 'Your offer ({{symbol}})', symbol: cur?.symbol ?? '' })}
                </span>
                <input
                  id="nft-market-price"
                  inputMode="decimal"
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="0.0"
                  className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-[16px] tabular-nums text-white outline-none"
                />
              </label>
              {mode === 'list' ? (
                <div className="flex flex-col gap-2">
                  <Chips
                    value={dropping ? 'drop' : 'fixed'}
                    options={[
                      { id: 'fixed', label: t('nftMarket.fixedPrice', { defaultValue: 'Fixed price' }) },
                      { id: 'drop', label: t('nftMarket.priceDrop', { defaultValue: 'Price drops over time' }) },
                    ]}
                    onChange={(v) => setDropping(v === 'drop')}
                  />
                  {dropping ? (
                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] text-zinc-500">{t('nftMarket.endPrice', { defaultValue: 'Lowest price, reached at the end ({{symbol}})', symbol: cur?.symbol ?? '' })}</span>
                      <input
                        id="nft-market-end-price"
                        inputMode="decimal"
                        value={endText}
                        onChange={(e) => setEndText(e.target.value.replace(/[^0-9.]/g, ''))}
                        placeholder="0.0"
                        className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-[16px] tabular-nums text-white outline-none"
                      />
                      {endText && !endValid ? (
                        <span className="text-[12px] text-red-400">{t('nftMarket.endBelowStart', { defaultValue: 'Must be below the starting price' })}</span>
                      ) : null}
                    </label>
                  ) : null}
                </div>
              ) : null}
              {mode === 'list' && !isBundle && standard === 'erc1155' && held > 1n ? (
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] text-zinc-500">{t('nftMarket.quantity', { defaultValue: 'How many (you hold {{n}})', n: held.toString() })}</span>
                  <input
                    id="nft-market-qty"
                    inputMode="numeric"
                    value={qty}
                    onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ''))}
                    className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-[16px] tabular-nums text-white outline-none"
                  />
                </label>
              ) : null}
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-zinc-500">{t('nftMarket.lasts', { defaultValue: 'Lasts' })}</span>
                <Chips value={days} options={DAYS.map((d) => ({ id: d, label: t('nftMarket.days', { defaultValue: '{{n}} days', n: d }) }))} onChange={(v) => setDays(Number(v))} />
              </div>
              {priceWei > 0n ? (
                <div data-page-bento className="flex flex-col gap-1.5 rounded-xl bg-zinc-900 p-3">
                  <Row label={t('nftMarket.dehubFee', { defaultValue: 'Riftn fee ({{pct}}%)', pct: (cur?.feeBps ?? 0) / 100 })} value={fmt(fee)} />
                  {royalty > 0n ? <Row label={t('nftMarket.creatorRoyalty', { defaultValue: 'Creator royalty' })} value={fmt(royalty)} /> : null}
                  <Row
                    strong
                    label={mode === 'list' ? t('nftMarket.youGet', { defaultValue: 'You get' }) : t('nftMarket.holderGets', { defaultValue: 'Holder gets' })}
                    value={terms.isFetching ? '…' : fmt(proceeds)}
                  />
                </div>
              ) : null}
              {mode === 'offer' && cur ? (
                <p className="text-[12px] text-zinc-500">
                  {t('nftMarket.offerNote', { defaultValue: 'Your {{symbol}} stays in your wallet until the holder accepts. Cancel any time.', symbol: cur.symbol })}
                </p>
              ) : (
                <p className="text-[12px] text-zinc-500">
                  {t('nftMarket.listNote', { defaultValue: 'The NFT stays in your wallet until it sells. The first time, your wallet asks to let the market move this collection.' })}
                </p>
              )}
              {terms.data && !terms.data.feeRecipient ? (
                <p className="text-[12px] text-red-400">{t('nftMarket.notOpen', { defaultValue: 'The market is not open yet.' })}</p>
              ) : null}
              <div className="flex gap-2">
                <KitButton variant="quiet" disabled={!!busy} onClick={() => (isBundle ? onClose() : setMode('view'))}>{t('nftMarket.back', { defaultValue: 'Back' })}</KitButton>
                <KitButton disabled={!ready || !!busy} onClick={submit}>
                  {busy === 'post' ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'list' ? t('nftMarket.list', { defaultValue: 'List' }) : t('nftMarket.sendOffer', { defaultValue: 'Send offer' })}
                </KitButton>
              </div>
              </> : null}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
      <BurnNftDialog
        open={burnOpen}
        onOpenChange={setBurnOpen}
        name={name}
        chain={CHAIN_LABEL[target?.chainId ?? 0] ?? ''}
        copies={standard === 'erc1155' ? held : null}
        riftnPost={!!target?.postTokenId}
        busy={busy === 'burn'}
        onConfirm={burn}
      />
    </>
  );
}
