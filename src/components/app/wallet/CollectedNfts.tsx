/**
 * Collected: every NFT a wallet holds on every chain (BNB, Base, Ethereum,
 * Polygon, Robinhood) in one grid. Shown in the Wallet page NFT section and
 * as the profile Collected tab. The owner can hide it from visitors.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { NftCard } from '@/components/app/nft-market/NftCard';
import type { NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { Switch } from '@/components/ui/switch';
import { useCollectedNfts } from '@/hooks/use-collected-nfts';
import { usePrivacySettings } from '@/hooks/use-privacy-settings';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { COLLECTED_CHAINS, COLLECTED_CHAIN_NAME, newestMintedFirst, outsideNftUrl, type CollectedNft } from '@/lib/market/collected';

const NftSheet = lazy(() => import('@/components/app/nft-market/NftSheet').then((m) => ({ default: m.NftSheet })));

/** Chains the in-app NFT sheet can trade on; others open where they are listed. */
const TRADED = new Set([56, 8453, 1, 4663, 137]);

function HideSwitch() {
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

const assetId = (n: CollectedNft) => `${n.chainId}:${n.contract.toLowerCase()}:${n.tokenId}`;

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

export default function CollectedNfts({ address, own, showSwitch }: {
  address: string;
  /** The signed-in person is looking at their own wallet. */
  own: boolean;
  /** Show the "Show on my profile" switch above the grid. */
  showSwitch?: boolean;
}) {
  const { t } = useTranslation();
  const q = useCollectedNfts(address);
  const [chain, setChain] = useState<'all' | number>('all');
  const [sheet, setSheet] = useState<NftSheetTarget | null>(null);
  // Stays mounted after the first open so the sheet can play its close.
  const [sheetUsed, setSheetUsed] = useState(false);

  const chainsHeld = useMemo(
    () => COLLECTED_CHAINS.filter((c) => q.items.some((n) => n.chainId === c)),
    [q.items],
  );
  const storageKey = own && showSwitch ? `wallet-hidden-nfts:${address.toLowerCase()}` : "";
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
  const sorted = useMemo(() => newestMintedFirst(q.items), [q.items]);
  const selected = chain === 'all' ? sorted : sorted.filter((n) => n.chainId === chain);
  const shown = editing || !canEdit ? selected : selected.filter(n => !hidden.has(assetId(n)));


  const open = (n: CollectedNft) => {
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
      });
    } else {
      window.open(outsideNftUrl(n), '_blank', 'noopener,noreferrer');
    }
  };

  const switchRow = own && showSwitch ? <HideSwitch /> : null;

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
      {canEdit && q.items.length > 0 ? (
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <span>{t("wallet.title")}</span>
          <KitButton variant="quiet" onClick={() => setEditing(!editing)}>{editing ? t("common.done") : t("common.edit")}</KitButton>
        </div>
      ) : null}
      {chainsHeld.length > 1 ? (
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

      {q.isLoading ? (
        // Same seats as the real tiles so nothing jumps when they land.
        <div aria-busy="true" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} data-page-bento className="aspect-[3/4] animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : q.isError ? (
        <PageEmpty
          icon="nfts"
          title={t('collected.error', { defaultValue: 'Could not read NFTs right now' })}
          action={<KitButton variant="quiet" onClick={() => void q.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
        />
      ) : shown.length === 0 && selected.length > 0 ? null : shown.length === 0 ? (
        <PageEmpty
          icon="nfts"
          title={own
            ? t('collected.emptyOwn', { defaultValue: 'No NFTs in your wallet yet' })
            : t('collected.empty', { defaultValue: 'No NFTs yet' })}
          body={t('collected.emptyBody', { defaultValue: 'NFTs on BNB, Base, Ethereum, Polygon and Robinhood show up here.' })}
        />
      ) : (
        <div data-nft-grid className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((n, i) => (
            <div className="min-w-0" key={assetId(n)}>
            <NftCard
              index={i}
              name={n.name || `#${n.tokenId}`}
              collection={n.collectionName ?? COLLECTED_CHAIN_NAME[n.chainId]}
              image={n.image}
              postTokenId={n.riftnPost ? n.tokenId : undefined}
              chainId={n.chainId}
              badge={n.standard === 'erc1155' && n.balance !== '1' ? `×${n.balance}` : null}
              onClick={() => editing && canEdit ? toggle(assetId(n)) : open(n)}
            />
            {editing && canEdit ? (
              <div className="flex min-h-11 items-center justify-center">
                <Switch checked={!hidden.has(assetId(n))} onCheckedChange={() => toggle(assetId(n))} aria-label={n.name || `#${n.tokenId}`} />
              </div>
            ) : null}
            </div>
          ))}
        </div>
      )}

      {q.failed.length > 0 && !q.isLoading ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 px-1 text-[13px] text-zinc-500">
          <span>
            {t('collected.someFailed', {
              defaultValue: 'Could not read {{chains}} right now.',
              chains: q.failed.map((c) => COLLECTED_CHAIN_NAME[c] ?? c).join(', '),
            })}
          </span>
          <KitButton variant="quiet" onClick={() => void q.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>
        </div>
      ) : null}

      {q.hasNextPage ? (
        <div className="flex justify-center pt-1">
          <KitButton variant="quiet" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
            {q.isFetchingNextPage
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : t('collected.more', { defaultValue: 'Show more' })}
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
