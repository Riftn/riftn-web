/**
 * Collected: every NFT a wallet holds on every chain (BNB, Base, Ethereum,
 * Polygon, Robinhood) in one grid. Shown in the Wallet page NFT section and
 * as the profile Collected tab. The owner can hide it from visitors.
 */
import { openOutside } from '@/lib/outside-links';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Flame, Loader2, X } from 'lucide-react';
import MoreVertical from '@/components/ui/cut-icons/morevertical';
import { ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PageEmpty, KitButton, PageTabs } from '@/components/app/page-kit/PageKit';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { NftCard } from '@/components/app/nft-market/NftCard';
import type { NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { Switch } from '@/components/ui/switch';
import { formatCount } from '@/lib/format-count';
import { useCollectedNfts } from '@/hooks/use-collected-nfts';
import { useFractionPortfolio } from '@/hooks/use-fraction-portfolio';
import { nftKey, type NftAsk } from '@/lib/market/my-asks';
import { cardKey } from '@/lib/hidden-cards';
import { usePrivacySettings } from '@/hooks/use-privacy-settings';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { useMediaQuery } from '@/hooks/use-media-query';
import { COLLECTED_CHAINS, COLLECTED_CHAIN_NAME, newestMintedFirst, isSpamNft, oldestMintedFirst, outsideNftUrl, type CollectedNft, type CollectedSort } from '@/lib/market/collected';

const NftSheet = lazy(() => import('@/components/app/nft-market/NftSheet').then((m) => ({ default: m.NftSheet })));

/** Chains the in-app NFT sheet can trade on; others open where they are listed. */
const TRADED = new Set([56, 8453, 1, 4663, 137]);

function HideSwitch({ hint }: { hint?: string }) {
  const { t } = useTranslation();
  const { showCollected, updateSettings, isUpdating, isLoading } = usePrivacySettings({ refreshOnMount: false });
  return (
    <label className="flex min-h-[44px] items-center justify-between gap-3 px-1">
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-white">{t('collected.showOnProfile', { defaultValue: 'Show on my profile' })}</span>
        <span className="block text-[12px] leading-snug text-zinc-500">
          {showCollected
            ? t('collected.showOnProfileOn', { defaultValue: 'Anyone can see your NFTs in the Collected tab.' })
            : t('collected.showOnProfileOff', { defaultValue: 'Only you can see your Collected tab.' })}
          {hint ? ` ${hint}` : null}
        </span>
      </span>
      <Switch
        checked={showCollected}
        disabled={isUpdating || isLoading}
        onCheckedChange={(on) => updateSettings({ show_collected: on })}
        aria-label={t('collected.showOnProfile', { defaultValue: 'Show on my profile' })}
      />
    </label>
  );
}

const assetId = (n: CollectedNft) => nftKey(n);

/**
 * The NFTs a person hid from their wallet grid, saved on the account in the
 * synced preferences blob so every device (web and the app) shows the same
 * picks. Shape: wallet address (lowercase) -> hidden asset ids. The app reads
 * and writes the same key (dehub-mobile components/NftMarket/CollectedGrid.tsx).
 */
const HIDDEN_NFTS_PREF = 'walletHiddenNfts';
type HiddenNftsMap = Record<string, string[]>;

function cleanHiddenIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
}

function HiddenNftsSync({ address, hidden, onRemote, pushRef }: {
  address: string;
  hidden: string[];
  onRemote: (ids: string[]) => void;
  pushRef: MutableRefObject<((ids: string[]) => void) | null>;
}) {
  const addr = address.toLowerCase();
  const remote = useRef<HiddenNftsMap>({});
  const local = useRef(hidden);
  local.current = hidden;
  const pushMapRef = useRef<(value: unknown) => void>(() => {});
  const apply = (value: unknown) => {
    const map: HiddenNftsMap = {};
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [key, ids] of Object.entries(value as Record<string, unknown>)) map[key] = cleanHiddenIds(ids);
    }
    remote.current = map;
    if (addr in map) onRemote(map[addr]);
    // Picks made on this device before they were saved to the account.
    else if (local.current.length) pushMapRef.current({ ...map, [addr]: local.current });
  };
  const { push } = useSyncedPreference<HiddenNftsMap | undefined>(HIDDEN_NFTS_PREF, { ...remote.current, [addr]: hidden }, apply, undefined);
  pushMapRef.current = push;
  pushRef.current = (ids) => {
    remote.current = { ...remote.current, [addr]: ids };
    push(remote.current);
  };
  useEffect(() => () => { pushRef.current = null; }, [pushRef]);
  return null;
}

/** Wallet grid order the owner picked, synced with the app (same key). */
const NFT_SORT_PREF = 'walletNftSort';

function NftSortSync({ sort, onRemote }: { sort: CollectedSort; onRemote: (sort: CollectedSort) => void }) {
  const { push } = useSyncedPreference<CollectedSort>(
    NFT_SORT_PREF,
    sort,
    (value) => onRemote(value === 'oldest' ? 'oldest' : 'newest'),
    'newest',
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    push(sort);
  }, [sort, push]);
  return null;
}

/** Columns of the NFT grid below; must match its grid-cols classes. */
function useGridColumns(): number {
  const sm = useMediaQuery('(min-width: 640px)');
  const xl = useMediaQuery('(min-width: 1280px)');
  return xl ? 4 : sm ? 3 : 2;
}

/** Full rows shown before "Show more". */
const PREVIEW_ROWS = 3;

export default function CollectedNfts({ address, own, showSwitch, profileHint, quickRemove, manage, skip, asks, waiting }: {
  address: string;
  /** The signed-in person is looking at their own wallet. */
  own: boolean;
  /** Show the "Show on my profile" switch above the grid. */
  showSwitch?: boolean;
  profileHint?: string;
  /** An X on every shown NFT, outside the editor too, to take it off the list in one tap. */
  quickRemove?: boolean;
  /** My collection: All / Hidden chips on top and a menu on each NFT to hide it or bring it back. */
  manage?: boolean;
  /** Leaves these out unless they are for sale, as `chainId:tokenId` of Riftn posts (the ones held as fractions). */
  skip?: Set<string>;
  /** What is for sale, by nftKey: its price goes on the picture, and with `manage` it gets its own chips. */
  asks?: Map<string, NftAsk>;
  /** The lists that decide what belongs here are still loading: keep the placeholders until they land. */
  waiting?: boolean;
}) {
  const { t } = useTranslation();
  const q = useCollectedNfts(address);
  const loading = q.isLoading || !!waiting;
  const [chain, setChain] = useState<'all' | number>('all');
  const [sheet, setSheet] = useState<NftSheetTarget | null>(null);
  // Stays mounted after the first open so the sheet can play its close.
  const [sheetUsed, setSheetUsed] = useState(false);

  const held = useMemo(
    () => (skip?.size ? q.items.filter((n) => !n.riftnPost || !skip.has(cardKey(n)) || asks?.has(nftKey(n))) : q.items),
    [q.items, skip, asks],
  );
  // The wallet keeps whole NFTs and posts held as fractions in one grid; these
  // chips split it the way NFTs & Fractions does, so both pages give the same numbers.
  const inWallet = own && !!showSwitch;
  const { data: positions } = useFractionPortfolio(address, { enabled: inWallet, includeWallet: true });
  const asFractions = useMemo(() => new Set((positions ?? []).map((p) => cardKey(p))), [positions]);
  const isFraction = (n: CollectedNft) => n.riftnPost && asFractions.has(cardKey(n));
  const [kind, setKind] = useState<'all' | 'nfts' | 'fractions'>('all');
  // Airdropped spam stays out of the grid until the owner asks to see it: the
  // flag now and then catches a real collection, so it is never just dropped.
  const [showSpam, setShowSpam] = useState(false);
  const spamCount = useMemo(() => held.filter(isSpamNft).length, [held]);
  const items = useMemo(() => (showSpam ? held : held.filter((n) => !isSpamNft(n))), [held, showSpam]);
  const chainsHeld = useMemo(
    () => COLLECTED_CHAINS.filter((c) => items.some((n) => n.chainId === c)),
    [items],
  );
  const [list, setList] = useState<'all' | 'sale' | 'unsold' | 'hidden'>('all');
  const onHidden = !!manage && list === 'hidden';
  const storageKey = own && (showSwitch || manage) ? `wallet-hidden-nfts:${address.toLowerCase()}` : "";
  const [editing, setEditing] = useState(false);
  const [visibility, setVisibility] = useState<{ key: string; hidden: string[] } | null>(null);
  useEffect(() => {
    setEditing(false);
    if (!storageKey) return;
    let active = true;
    const restore = async () => {
      let hidden: string[] = [];
      try {
        const saved = JSON.parse((localStorage.getItem(storageKey)) ?? "[]");
        if (Array.isArray(saved)) hidden = saved.filter(id => typeof id === "string");
      } catch { /* Corrupt or unavailable device storage. */ }
      if (active) setVisibility({ key: storageKey, hidden });
    };
    void restore();
    return () => { active = false; };
  }, [storageKey]);
  const canEdit = !!storageKey && visibility?.key === storageKey;
  const hidden = new Set(canEdit ? visibility.hidden : []);
  const editable = canEdit && !manage && items.length > 0;
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const ids = [...next];
    setVisibility({ key: storageKey, hidden: ids });
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* Session only */ }
    pushHidden.current?.(ids);
  };
  const pushHidden = useRef<((ids: string[]) => void) | null>(null);
  const receiveHidden = (ids: string[]) => {
    if (!storageKey) return;
    setVisibility({ key: storageKey, hidden: ids });
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* Session only */ }
  };
  const [sort, setSort] = useState<CollectedSort>('newest');
  const sortPicked = useRef(false);
  const pickSort = (next: CollectedSort) => { sortPicked.current = true; setSort(next); };
  const receiveSort = (next: CollectedSort) => { if (!sortPicked.current) setSort(next); };
  const order = canEdit ? sort : 'newest';
  const sorted = useMemo(() => (order === 'oldest' ? oldestMintedFirst : newestMintedFirst)(items), [items, order]);
  const inList = editing || !canEdit ? sorted : sorted.filter((n) => hidden.has(assetId(n)) === onHidden);
  const fractionCount = inWallet ? inList.filter(isFraction).length : 0;
  const nftCount = inList.length - fractionCount;
  const split = inWallet && fractionCount > 0 && nftCount > 0;
  const ofKind = split && kind !== 'all' ? sorted.filter((n) => isFraction(n) === (kind === 'fractions')) : sorted;
  const selected = chain === 'all' ? ofKind : ofKind.filter((n) => n.chainId === chain);
  const inView = editing || !canEdit ? selected : selected.filter(n => hidden.has(assetId(n)) === onHidden);
  const onSale = manage && !loading && asks?.size ? items.filter((n) => asks.has(assetId(n)) && !hidden.has(assetId(n))).length : 0;
  // The last one sold takes its chips with it.
  const saleList = onSale > 0 && (list === 'sale' || list === 'unsold') ? list : null;
  const shown = saleList ? inView.filter((n) => !!asks?.has(assetId(n)) === (saleList === 'sale')) : inView;

  // Preview is always whole rows: columns x PREVIEW_ROWS, then a row block per "Show more".
  const columns = useGridColumns();
  const [blocks, setBlocks] = useState(1);
  useEffect(() => { setBlocks(1); }, [chain, kind, list, address]);
  const limit = columns * PREVIEW_ROWS * blocks;
  const visible = editing ? shown : shown.slice(0, limit);
  const moreLeft = !editing && shown.length > limit;
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, isLoading: firstLoad, fetchNextPage } = q;
  // Something for sale can sit on a later page, and its price and chips have to show from the start.
  const saleUnread = useMemo(() => {
    if (!manage || !asks?.size || !hasNextPage) return false;
    const read = new Set(q.items.map(assetId));
    return [...asks.keys()].some((key) => !read.has(key));
  }, [manage, asks, hasNextPage, q.items]);
  // Pages from the API can be short (or mostly hidden picks): keep reading until the preview is full.
  // The editor and oldest-first need every page to put them in order, the wallet to count them.
  useEffect(() => {
    if (q.retryPage || firstLoad || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return;
    if (editing || order === 'oldest' || inWallet || saleUnread || shown.length < limit) void fetchNextPage();
  }, [q.retryPage, firstLoad, hasNextPage, isFetchingNextPage, isFetchNextPageError, editing, order, inWallet, saleUnread, shown.length, limit, fetchNextPage]);
  const showMore = () => {
    if (moreLeft || hasNextPage) setBlocks((b) => b + 1);
  };


  const open = (n: CollectedNft, burn = false) => {
    if (TRADED.has(n.chainId)) {
      setSheetUsed(true);
      setSheet({
        chainId: n.chainId,
        contract: n.contract,
        tokenId: n.tokenId,
        standard: n.standard,
        name: n.name,
        image: n.image,
        collectionName: n.collectionName,
        postTokenId: n.riftnPost ? n.tokenId : undefined,
        burn,
      });
    } else {
      openOutside(outsideNftUrl(n));
    }
  };

  const switchRow = own && showSwitch ? <HideSwitch hint={profileHint} /> : null;

  if (q.hidden && !own) {
    return (
      <PageEmpty
        icon="nfts"
        title={t('collected.private', { defaultValue: 'Collected is private' })}
        body={t('collected.privateBody', { defaultValue: 'This person keeps the NFTs they hold to themselves.' })}
      />
    );
  }

  return (
    <div data-collected-nfts className="space-y-2.5">
      {switchRow}
      {canEdit ? <HiddenNftsSync address={address} hidden={visibility.hidden} onRemote={receiveHidden} pushRef={pushHidden} /> : null}
      {canEdit ? <NftSortSync sort={sort} onRemote={receiveSort} /> : null}
      {manage && canEdit ? (
        <ChipRow>
          <MarketChip on={!onHidden && !saleList} onClick={() => setList('all')}>{t('collected.all', { defaultValue: 'All' })}</MarketChip>
          {onSale ? (
            <>
              <MarketChip on={saleList === 'sale'} count={hasNextPage ? undefined : onSale} onClick={() => setList('sale')}>{t('fractions.forSaleTab', { defaultValue: 'For sale' })}</MarketChip>
              <MarketChip on={saleList === 'unsold'} count={hasNextPage ? undefined : items.filter((n) => !hidden.has(assetId(n))).length - onSale} onClick={() => setList('unsold')}>{t('fractions.notForSale', { defaultValue: 'Not for sale' })}</MarketChip>
            </>
          ) : null}
          <MarketChip on={onHidden} count={items.filter((n) => hidden.has(assetId(n))).length} onClick={() => setList('hidden')}>{t('fractions.ownHidden', { defaultValue: 'Hidden' })}</MarketChip>
        </ChipRow>
      ) : null}
      {split || editable ? (
        <div className="flex items-center justify-between gap-2">
        {split ? <ChipRow>
          <MarketChip on={kind === 'all'} count={nftCount + fractionCount} onClick={() => setKind('all')}>{t('collected.all', { defaultValue: 'All' })}</MarketChip>
          <MarketChip on={kind === 'nfts'} count={nftCount} onClick={() => setKind('nfts')}>{t('collected.walletTitle', { defaultValue: 'NFTs' })}</MarketChip>
          <MarketChip on={kind === 'fractions'} count={fractionCount} onClick={() => setKind('fractions')}>{t('fractions.title', { defaultValue: 'Fractions' })}</MarketChip>
        </ChipRow> : <span />}
        {editable ? <KitButton variant="quiet" className="shrink-0" onClick={() => setEditing(!editing)}>{editing ? t("common.done") : t("common.edit")}</KitButton> : null}
        </div>
      ) : null}
      {chainsHeld.length > 1 && !manage ? (
        <GlowTabs
          label={t('collected.chains', { defaultValue: 'Chains' })}
          value={String(chain)}
          onChange={(id) => setChain(id === 'all' ? 'all' : Number(id))}
          tabs={[
            { id: 'all', label: t('collected.all', { defaultValue: 'All' }) },
            ...chainsHeld.map((c) => ({ id: String(c), label: COLLECTED_CHAIN_NAME[c] })),
          ]}
        />
      ) : null}
      {editing && canEdit && items.length > 1 ? (
        <PageTabs<CollectedSort>
          size="sm"
          value={sort}
          onChange={pickSort}
          tabs={[
            { id: 'newest', label: t('collected.newestFirst') },
            { id: 'oldest', label: t('collected.oldestFirst') },
          ]}
        />
      ) : null}

      {loading ? (
        // Same seats as the real tiles so nothing jumps when they land.
        <div aria-busy="true" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: columns * PREVIEW_ROWS }, (_, i) => (
            <div key={i} data-page-bento className="aspect-[3/4] animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : q.isError ? (
        <PageEmpty
          icon="nfts"
          title={t('collected.error', { defaultValue: 'Could not read NFTs right now' })}
          action={<KitButton variant="quiet" onClick={() => void q.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
        />
      ) : onHidden && !shown.length && !hasNextPage ? (
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-10 text-center">
          <p className="text-sm text-zinc-300">{t('fractions.ownNoneHidden', { defaultValue: 'Nothing hidden' })}</p>
          <p className="mt-1 text-xs text-zinc-400">{t('fractions.noneHiddenNftHint', { defaultValue: 'NFTs you hide from this list wait here. You still own them.' })}</p>
        </div>
      ) : shown.length === 0 && selected.length > 0 ? null : shown.length === 0 ? (
        <PageEmpty
          icon="nfts"
          title={own
            ? t('collected.emptyOwn', { defaultValue: 'No NFTs in your wallet yet' })
            : t('collected.empty', { defaultValue: 'No NFTs yet' })}
        />
      ) : (
        <div data-nft-grid className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {visible.map((n, i) => {
            const id = assetId(n);
            const editable = editing && canEdit;
            const off = editable && hidden.has(id);
            const label = n.name || `#${n.tokenId}`;
            const removable = editable ? !off : !!quickRemove && canEdit;
            return (
            <div className="relative min-w-0" key={id}>
            <NftCard
              index={i}
              name={label}
              collection={n.collectionName ?? COLLECTED_CHAIN_NAME[n.chainId]}
              image={n.image}
              postTokenId={n.riftnPost ? n.tokenId : undefined}
              chainId={n.chainId}
              badge={!removable && n.standard === 'erc1155' && n.balance !== '1' ? `×${n.balance}` : null}
              ask={asks?.get(id)}
              dimmed={off}
              menuRoom={manage && canEdit}
              onClick={() => editable ? toggle(id) : open(n)}
            />
            {removable ? (
              // Sits on the art, so its colours are pinned like the card's own badges.
              <button
                type="button"
                data-on-media
                onClick={() => toggle(id)}
                aria-label={t('collected.removeShown', { name: label })}
                title={t('collected.removeShown', { name: label })}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center active:scale-[0.97]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full ring-1 ring-white/25" style={{ background: 'rgba(0,0,0,0.62)', color: '#fff' }}>
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </button>
            ) : null}
            {manage && canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    data-collected-menu
                    aria-label={t('fractions.ownMore', { name: label, defaultValue: 'More options for {{name}}' })}
                    className="absolute bottom-1 right-0 flex h-11 w-9 items-center justify-center text-zinc-300 transition-colors [@media(hover:hover)]:hover:text-white"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => toggle(id)}>
                    {onHidden ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}
                    {onHidden ? t('fractions.ownShow', { defaultValue: 'Show in list' }) : t('fractions.ownHide', { defaultValue: 'Hide from list' })}
                  </DropdownMenuItem>
                  {TRADED.has(n.chainId) ? (
                    <DropdownMenuItem data-collected-burn onSelect={() => open(n, true)}>
                      <Flame className="mr-2 h-4 w-4" />
                      {t('nftMarket.burn', { defaultValue: 'Burn' })}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {editable ? (
              <div className="flex min-h-11 items-center justify-center">
                <Switch checked={!off} onCheckedChange={() => toggle(id)} aria-label={label} />
              </div>
            ) : null}
            </div>
            );
          })}
        </div>
      )}

      {q.failed.length > 0 && !loading ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 px-1 text-[13px] text-zinc-500">
          <span>
            {t('collected.someFailed', {
              defaultValue: 'Could not read {{chains}} right now.',
              chains: q.failed.map((c) => COLLECTED_CHAIN_NAME[c] ?? c).join(', '),
            })}
          </span>
          <KitButton disabled={q.isFetching} variant="quiet" onClick={() => void q.retryFailed()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>
        </div>
      ) : null}

      {!loading && !q.isError && (moreLeft || (!editing && !q.retryPage && hasNextPage)) ? (
        <div className="flex justify-center pt-1">
          <KitButton variant="quiet" disabled={!moreLeft && q.isFetchingNextPage} onClick={showMore}>
            {!moreLeft && q.isFetchingNextPage
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : t('collected.more', { defaultValue: 'Show more' })}
          </KitButton>
        </div>
      ) : null}

      {own && spamCount > 0 && !loading ? (
        <div className="flex justify-center">
          <KitButton variant="quiet" data-spam-toggle aria-pressed={showSpam} onClick={() => setShowSpam((v) => !v)}>
            {showSpam
              ? t('collected.hideSpam', { defaultValue: 'Hide spam NFTs' })
              : t('collected.showSpam', { value: formatCount(spamCount), defaultValue: 'Show {{value}} hidden as spam' })}
          </KitButton>
        </div>
      ) : null}

      {sheetUsed ? (
        <Suspense fallback={null}>
          <NftSheet target={sheet} onClose={() => setSheet(null)} />
        </Suspense>
      ) : null}
    </div>
  );
}
