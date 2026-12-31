import { useEffect, useState } from 'react';
import { getDefaultChainId } from '@/lib/chains/default-chain';
import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { Loader2 } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SUPPORTED_CHAINS, type ChainId } from '@/components/app/ChainSelector';
import { SOLANA_MAINNET_CHAIN_ID } from '@/lib/chains/constants';
import { getMintFee, type MintFeeQuoteResponse } from '@/lib/api/dehub';
import { isSmartWalletSession } from '@/lib/connection-source';
import { mintTakesCoins, ownGasChain } from '@/lib/chains/own-gas';
import { cn } from '@/lib/utils';
import { MintHomeAllowance, MintHomeAllowanceLine } from './MintHomeAllowance';
import type { PostQuotaStatus } from '@/lib/api/dehub';
import type { EditionChoice } from '@/lib/api/dehub/content';
import { useMintStorage } from '@/hooks/use-mint-storage';
import { EditionOptions } from '@/components/app/collect/EditionOptions';

/**
 * Chains a post that is already published can be minted on. Solana is left
 * out: the backend has no "sign again" step for it (see mint_existing).
 */
export const MINT_LATER_CHAINS = SUPPORTED_CHAINS.filter((c) => c.id !== SOLANA_MAINNET_CHAIN_ID);

const usd = (n?: number) =>
  n == null || !Number.isFinite(n) ? null : n < 0.01 ? '< $0.01' : `$${n.toFixed(2)}`;

const tokens = (n: number, symbol: string) =>
  `${n >= 1 ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : Number(n.toPrecision(3))} ${symbol}`;

interface Cost {
  primary: string;
  secondary: string;
  /** The bare amount taken from the wallet. */
  amount?: string;
}

/** "≈ < $0.01" says it twice. */
const once = (line: string) => line.replace(/≈\s*(?=<)/, '');

/**
 * What the reader pays on one chain. A smart wallet session is sponsored, so
 * it pays the quoted fee (gas is in it); an external wallet, or any wallet on
 * a network Riftn does not cover, pays the gas and nothing else.
 */
export function describeCost(quote: MintFeeQuoteResponse, sponsored: boolean, t: TFunction): Cost | null {
  if (sponsored && !quote.ownGas) {
    if (!quote.chargeable || !(quote.amount > 0)) {
      return { primary: t('mintChain.free', { defaultValue: 'Free' }), secondary: t('mintChain.gasCovered', { defaultValue: 'Gas covered by Riftn' }) };
    }
    const dollars = usd(quote.retailUsd);
    return {
      primary: tokens(quote.amount, quote.symbol),
      secondary: dollars
        ? once(t('mintChain.feeIncludesGas', { defaultValue: '≈ {{usd}}, gas included', usd: dollars }))
        : t('mintChain.gasIncluded', { defaultValue: 'Gas included' }),
    };
  }
  const dollars = usd(quote.gasCostUsd);
  if (!dollars) return null;
  return {
    primary: once(t('mintChain.gasOnly', { defaultValue: '≈ {{usd}} gas', usd: dollars })),
    amount: quote.gasCost != null && quote.gasSymbol ? tokens(quote.gasCost, quote.gasSymbol) : undefined,
    secondary: quote.gasCost != null && quote.gasSymbol
      ? t('mintChain.paidFromWallet', { defaultValue: '{{amount}} from your wallet', amount: tokens(quote.gasCost, quote.gasSymbol) })
      : t('mintChain.paidFromWalletPlain', { defaultValue: 'Paid from your wallet' }),
  };
}

/** Said before the button, on networks where Riftn does not pay the fee. */
export function OwnFeeLine({ chainId, className }: { chainId: number | null; className?: string }) {
  const { t } = useTranslation();
  const chain = ownGasChain(chainId);
  if (!chain) return null;
  return (
    <p data-own-fee className={cn('text-sm leading-snug text-white', className)}>
      {t('mintChain.ownFee', { defaultValue: 'You pay the network fee on {{chain}}.', chain: chain.name })}
    </p>
  );
}

interface MintChainSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The chain the post was published on; picked first. */
  defaultChainId?: number;
  isMinting?: boolean;
  /** `edition` is the creator's copies and resale royalties. */
  onConfirm: (chainId: ChainId, edition: EditionChoice) => void;
  /** Hide the copies and royalties box (posts with a reward pool mint the default). */
  hideEdition?: boolean;
  /** Open the copies and royalties box (state gallery). */
  editionOpen?: boolean;
  /** What the creator already chose before this sheet opened. */
  initialEdition?: EditionChoice;
  /** Override for the state gallery; otherwise read from the session. */
  sponsored?: boolean;
  /** Override for the state gallery; otherwise read from the creator's allowance. */
  homeAllowance?: Pick<PostQuotaStatus, 'mintsPerDay' | 'homeMintsRemaining'>;
  /** Sheet title; "Mint post" when left out. */
  title?: string;
  /** Not a post (NFT market Create): no home-feed mint allowance line. */
  hideAllowance?: boolean;
  /** Lives and videos also pay their first year of storage. */
  postType?: string;
  /** Override for the state gallery; otherwise read from the server. */
  storageTokens?: number;
  /** Only these chains (the NFT market trades on a few). */
  onlyChains?: readonly number[];
}

/**
 * Pick where a published post goes on-chain, with what each chain costs right
 * now. Prices come from GET /api/mint_fee, the same quote the mint charges, so
 * the number on the button is the number taken.
 */
export function MintChainSheet({ open, onOpenChange, defaultChainId, isMinting, onConfirm, sponsored: sponsoredOverride, homeAllowance, hideEdition, editionOpen, initialEdition, title, hideAllowance, onlyChains, postType, storageTokens: storageOverride }: MintChainSheetProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const chains = onlyChains ? MINT_LATER_CHAINS.filter((c) => onlyChains.includes(c.id as number)) : MINT_LATER_CHAINS;
  const sponsored = sponsoredOverride ?? isSmartWalletSession();
  const fallback = chains.some((c) => c.id === defaultChainId)
    ? (defaultChainId as ChainId)
    : chains.some((c) => c.id === getDefaultChainId()) || !chains.length
      ? (getDefaultChainId() as ChainId)
      : (chains[0].id as ChainId);
  const [selected, setSelected] = useState<ChainId>(fallback);
  useEffect(() => { if (open) setSelected(fallback); }, [open, fallback]);
  const [edition, setEdition] = useState<{ value: EditionChoice; valid: boolean }>({ value: {}, valid: true });

  const quotes = useQueries({
    queries: chains.map((chain) => ({
      queryKey: ['mint-fee', chain.id],
      queryFn: () => getMintFee(chain.id as number),
      enabled: open,
      staleTime: 55_000,
      refetchInterval: open ? 60_000 : (false as const),
    })),
  });

  const storage = useMintStorage(postType, open && storageOverride == null);
  const storageTokens = storageOverride ?? storage.quote?.tokens;
  const storagePrice = storageTokens ? t('mintStorage.tokens', { defaultValue: '{{amount}} tokens', amount: storageTokens.toLocaleString() }) : null;

  const short = !!storage.quote && !storage.quote.enough;

  const selectedIndex = chains.findIndex((c) => c.id === selected);
  const selectedChain = chains[selectedIndex];
  const selectedQuote = quotes[selectedIndex]?.data;
  const selectedCost = selectedQuote ? describeCost(selectedQuote, sponsored, t) : null;

  return (
    <Drawer open={open} onOpenChange={(next) => { if (!isMinting) onOpenChange(next); }}>
      <DrawerContent column glass hideHandle data-mint-chain-sheet>
        <DrawerHeader>
          <DrawerTitle className="text-white">{title ?? t('mintChain.title', { defaultValue: 'Mint post' })}</DrawerTitle>
          <p className="text-white/50 text-sm">{sponsored ? '' : `${t('mintChain.paidFromWalletPlain', { defaultValue: 'Paid from your wallet' })}. `}{t('mintChain.subtitle', { defaultValue: 'Prices are live and update every minute.' })}</p>
        </DrawerHeader>
        <div className="p-4 space-y-2" role="radiogroup" aria-label={t('mintChain.title', { defaultValue: 'Mint post' })}>
          {chains.map((chain, i) => {
            const q = quotes[i];
            const cost = q.data ? describeCost(q.data, sponsored, t) : null;
            const isSelected = chain.id === selected;
            return (
              <button
                key={chain.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={isMinting}
                onClick={() => setSelected(chain.id as ChainId)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-left disabled:opacity-60',
                  isSelected ? 'bg-white/10 border border-white/25' : 'bg-white/5 border border-white/10 hover:bg-white/10',
                )}
              >
                <img src={chain.icon} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                <span className="flex-1 min-w-0 text-white font-medium truncate">{chain.name}</span>
                <span className="flex flex-col items-end text-right shrink-0">
                  {q.isLoading ? (
                    <span className="h-4 w-16 rounded theme-skeleton" />
                  ) : cost ? (
                    <>
                      <span className="text-white text-sm font-semibold tabular-nums">{cost.primary}</span>
                      <span className="text-white/50 text-xs tabular-nums">{cost.amount ?? cost.secondary}</span>
                    </>
                  ) : (
                    <span className="text-white/40 text-xs">{t('mintChain.priceUnavailable', { defaultValue: 'Price unavailable' })}</span>
                  )}
                </span>
                <span className="w-5 shrink-0 flex justify-center">
                  {isSelected && <Check className="w-5 h-5 text-white" />}
                </span>
              </button>
            );
          })}
          {(storagePrice || storage.failed) && (
            <div className="space-y-1 px-4 py-1 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-white">{t('mintStorage.year', { defaultValue: 'Storage for 1 year' })}</span>
                <span className="font-semibold tabular-nums text-white">{storagePrice ?? t('mintChain.priceUnavailable', { defaultValue: 'Price unavailable' })}</span>
              </div>
              <p className="text-xs leading-snug text-white/70">{t('mintStorage.terms', { defaultValue: 'Pays for 1 year. After that, you need Premium and a new payment each year to keep posting.' })}</p>
              {short && <p className="text-white">{t('postFile.short', { defaultValue: "You don't have enough tokens for this yet." })}</p>}
            </div>
          )}
          {!hideEdition && open && (
            <div className="px-4 pt-2">
            <EditionOptions
              value={initialEdition ?? edition.value}
              onChange={(value, valid) => setEdition({ value, valid })}
              disabled={isMinting}
              defaultOpen={editionOpen}
            />
            </div>
          )}
        </div>
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {hideAllowance ? null : homeAllowance ? (
            <MintHomeAllowanceLine quota={homeAllowance} className="mb-3 text-center" />
          ) : (
            <MintHomeAllowance enabled={open} className="mb-3 text-center" />
          )}
          <OwnFeeLine chainId={sponsored ? (selected as number) : null} className="mb-3 text-center" />
          <button
            type="button"
            disabled={isMinting || storage.loading || (!short && !storage.failed && !hideEdition && !edition.valid)}
            onClick={() => short ? navigate('/buy') : storage.failed ? storage.retry() : onConfirm(selected, { ...(hideEdition ? {} : edition.value), storageTokens })}
            className="w-full py-3 rounded-[10px] bg-white text-black font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isMinting && <Loader2 className="w-4 h-4 animate-spin" />}
            {short ? t('postComposer.getTokens') : storage.failed ? t('common.retry', { defaultValue: 'Retry' }) : selectedCost
              ? t('mintChain.confirmWithCost', { defaultValue: 'Mint on {{chain}} · {{cost}}', chain: selectedChain?.name, cost: storagePrice && sponsored && !selectedQuote?.ownGas && !mintTakesCoins(selectedQuote) ? storagePrice : [selectedCost.primary, storagePrice].filter(Boolean).join(' + ') })
              : t('mintChain.confirm', { defaultValue: 'Mint on {{chain}}', chain: selectedChain?.name })}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
