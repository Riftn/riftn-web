import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { OutArrow } from '@/components/ui/out-arrow';
import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokenLabel, tokenName } from '@/lib/token-label';
import { useEffect, useRef, useState, useMemo, lazy, Suspense } from 'react';
import { DhbCoin } from '@/components/app/DhbAmount';
import qrcode from 'qrcode-generator';
import { useQuery } from '@tanstack/react-query';
import { CrossChainDepositDrawer } from '@/components/app/command-centre/CrossChainDepositDrawer';
import { RecentTransactions } from '@/components/app/command-centre/RecentTransactions';
import { SubscriptionsSummary } from '@/components/app/command-centre/SubscriptionsSummary';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { Eye, EyeOff, QrCode, ArrowDownToLine, Loader2, ShoppingCart, ChartNoAxesColumn, CreditCard, Globe, ArrowDownUp } from "lucide-react";
import Copy from "@/components/ui/cut-icons/copy";
import Check from "@/components/ui/cut-icons/check";
import Lock from "@/components/ui/cut-icons/privacy";
import Wallet from "@/components/ui/cut-icons/wallet";
import Info from "@/components/ui/cut-icons/information";

import Send from "@/components/ui/cut-icons/send";
import Plus from "@/components/ui/cut-icons/add";
import Search from "@/components/ui/cut-icons/search";

import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { BackupReminderBanner } from '@/components/app/wallet/BackupReminderBanner';
import { AuthGate } from '@/components/app/AuthGate';
import { PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { AppState } from '@/components/app/AppState';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useAllChainsTokens } from '@/hooks/use-wallet-tokens';
import { useDhbHoldings } from '@/hooks/use-dhb-holdings';
import { tokenAmount, sumTokenAmounts } from '@/lib/wallet/token-amount';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { getERC20Metadata, saveCustomToken, type WalletChainId, type WalletToken } from '@/lib/wallet/tokens';
import { BASE_CHAIN_ID, BNB_CHAIN_ID, CHAIN_CONFIGS } from '@/lib/contracts/dhb-token';
import { getDefaultChainId } from '@/lib/chains/default-chain';
import { SOLANA_MAINNET_CHAIN_ID, isSolanaChainId } from '@/lib/chains/solana';
import type { ChainId } from '@/components/app/ChainSelector';
import { toast } from 'sonner';
import dehubCoin from '@/assets/dehub-coin.png';
import { SEOHead } from '@/components/SEOHead';
import { useBannedAccount } from '@/hooks/use-banned-account';
import { BannedAccountNotice } from '@/components/app/BannedAccountNotice';
import { WalletRecoveryTools } from '@/components/app/settings/WalletRecoveryTools';

import { useWalletAddresses } from '@/hooks/use-wallet-addresses';
import { CopyAddressRows } from '@/components/app/wallet/CopyAddressRows';
import { TradeSheet } from '@/components/app/wallet/TradeSheet';
import { BitcoinRow } from '@/components/app/wallet/BitcoinRow';
import { SubscriptionTokensRow } from '@/components/app/wallet/SubscriptionTokensRow';
import { SendCoinDialog, SendCoinPicker } from '@/components/app/wallet/SendCoin';
import { CHAIN_OPTIONS, TOKEN_ICONS } from '@/components/app/wallet/coin-icons';
import { isSmartWalletSession } from '@/lib/connection-source';
import { HIDDEN_BALANCE, setBalanceHidden, useBalanceHidden } from '@/lib/balance-privacy';
import { StorageBillRow } from '@/components/app/wallet/StorageBillRow';
import { AppTokensRow, AppTokenSendDialog } from '@/components/app/wallet/AppTokens';
import { BankTopupReturn } from '@/components/app/wallet/BankTopup';
import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// NFTs on every chain (Polygon too). Lazy: the grid and its sheet are not needed for the first paint.
const CollectedNfts = lazy(() => import('@/components/app/wallet/CollectedNfts'));

const fmtBal = (v: string) => {
  if (v === '<0.01') return '<0.01';
  const n = parseFloat(v);
  if (isNaN(n) || n === 0) return '0';
  if (n < 0.01) return '<0.01';
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

// Grouped token: combines balances across chains
interface GroupedToken {
  symbol: string;
  name: string;
  totalBalance: bigint;
  totalFormattedBalance: string;
  decimals: number;
  logo?: string;
  isCustom?: boolean;
  chains: WalletToken[]; // individual per-chain entries
}

// Peer handles payment verification. Never infer settlement from a browser return.
const PEER_BUY = 'https://app.peer.xyz/buy';
const PEER_METHODS = [
  ['Revolut', '/revolut'], ['Wise', '/wise'], ['PayPal', '/paypal'],
  ['Venmo', '/venmo'], ['Cash App', '/cashapp'], ['Zelle', '/zelle'], ['UPI', '/upi'],
] as const;
const BASE_USDC_ADDRESS = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';

export default function FullWalletPage() {
  const immersive = useImmersivePage();
  const { t: _copy } = _useCopy();
  const { isAuthenticated, walletAddress } = useAuth();
  // A banned account only has this page: see it and take its money out, no buying in.
  const { isBanned } = useBannedAccount();
  const { isCollapsed } = useSidebarCollapse();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [receiveDialogOpen, setReceiveDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [crossChainBuyOpen, setCrossChainBuyOpen] = useState(false);
  const [crossChainDestSymbol, setCrossChainDestSymbol] = useState<string>('ETH');
  const [importChainId, setImportChainId] = useState<WalletChainId>(() => getDefaultChainId());
  const [selectedToken, setSelectedToken] = useState<WalletToken | null>(null);
  const [searchQuery, setSearchQuery] = useSurfaceDraft("pages/app/FullWalletPage.tsx:searchQuery", '');
  const [actionGrouped, setActionGrouped] = useState<GroupedToken | null>(null);
  const [picker, setPicker] = useState<{ coins: WalletToken[]; withTokens: boolean }>({ coins: [], withTokens: false });
  const [pickerOpen, setPickerOpen] = useState(false);
  const amountsHidden = useBalanceHidden();
  const [showBalanceBreakdown, setShowBalanceBreakdown] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);

  const { allTokens, isLoading, failedChains, refetch } = useAllChainsTokens();

  const [peerOwner, setPeerOwner] = useState<string | null>(null);
  const peerAddress = walletAddress && /^0x[0-9a-f]{40}$/i.test(walletAddress) && !/^0x0{40}$/i.test(walletAddress) ? walletAddress : null;
  const peerOpen = !!peerAddress && peerOwner === peerAddress;
  const peerUsdc = allTokens.find(token => token.chainId === BASE_CHAIN_ID && token.address.toLowerCase() === BASE_USDC_ADDRESS);
  useEffect(() => {
    if (!peerOpen) return;
    const refresh = () => { void refetch(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [peerOpen, refetch]);

  // Wallet + staked, defined once in the hook so this page, the
  // Settings row and the badge ladder cannot drift apart again.
  const holdings = useDhbHoldings();

  // App tokens: when the server switches them on, DHB is the in-app balance
  // (opened from what was held and staked at launch) and Send moves app
  // tokens only. Onchain DHB stays in the wallet but is not shown or sent here.
  const tokensConfig = useAppTokensConfig().data;
  const appTokensOn = tokensConfig?.enabled === true;
  const { data: appTokens } = useAppTokens(appTokensOn);
  const appDhb = Number(appTokens?.balance ?? 0) + Number(appTokens?.staked ?? 0);
  // Not read yet, or the read failed: a dash, never a zero that isn't true.
  const chainDhb = Number.isFinite(holdings.total) && (holdings.total > 0 || (!isLoading && !failedChains.length)) ? holdings.total : null;
  const held = !tokensConfig ? null : appTokensOn ? (appTokens ? appDhb : null) : chainDhb;
  const assetSearch = searchQuery.trim().toLowerCase();
  const showAppTokens = appTokensOn && `dhb dehub $rift riftn tokens ${tokenLabel()}`.toLowerCase().includes(assetSearch);
  const [appSendOpen, setAppSendOpen] = useState(false);

  // Collect auto-detected tokens (not in TOKEN_ICONS) for dynamic price lookups
  const extraTokensForPricing = useMemo(() => {
    const known = new Set(Object.keys(TOKEN_ICONS));
    const seen = new Set<string>();
    const extras: { address: string; symbol: string }[] = [];
    for (const tk of allTokens) {
      // Solana mints are skipped: this list feeds an EVM contract-address
      // price lookup, and a base58 mint sent to it is a guaranteed miss that
      // costs a request per unknown SPL token an owner happens to hold.
      if (isSolanaChainId(tk.chainId)) continue;
      if (!known.has(tk.symbol) && tk.address !== '0x0' && !seen.has(tk.address.toLowerCase())) {
        seen.add(tk.address.toLowerCase());
        extras.push({ address: tk.address, symbol: tk.symbol });
      }
    }
    return extras;
  }, [allTokens]);

  const { data: prices = {} } = useTokenPrices(extraTokensForPricing.length > 0 ? extraTokensForPricing : undefined);

  // Compute total USD across all chains.
  //
  // Staked DHB is part of the holding, not separate from it: the DHB figure
  // above this line already reads wallet + staked, so a total that counted only
  // liquid wallet tokens read lower than the balance it sat under.
  const totalUsd = useMemo(() => {
    const walletUsd = allTokens.reduce((sum, token) => {
      if (appTokensOn && token.symbol === 'DHB') return sum;
      const price = prices[token.symbol] ?? 0;
      const value = tokenAmount(token) * price;
      return sum + (isNaN(value) ? 0 : value);
    }, 0);
    const dhbPrice = prices.DHB ?? 0;
    // `walletUsd` already priced the DHB sitting in the wallet, so only the
    // off-wallet part is added here.
    const offWalletDhb = appTokensOn ? appDhb : holdings.staked;
    const offWalletUsd = offWalletDhb * dhbPrice;
    return walletUsd + (isNaN(offWalletUsd) ? 0 : offWalletUsd);
  }, [allTokens, prices, holdings.staked, appTokensOn, appDhb]);

  // Group tokens by symbol across chains
  // Tokens may have different decimals across chains (e.g. USDT: 6 on Base, 18 on BNB)
  // so we sum human-readable values instead of raw bigints
  const groupedTokens = useMemo(() => {
    const map = new Map<string, GroupedToken>();
    for (const token of allTokens) {
      const existing = map.get(token.symbol);
      if (existing) {
        // Sum human-readable balances to avoid decimal mismatch
        const total = sumTokenAmounts([...existing.chains, token]);
        existing.totalFormattedBalance = String(total);
        existing.totalBalance = existing.totalBalance + token.balance; // keep for reference but not used for display
        existing.chains.push(token);
        if (token.isCustom) existing.isCustom = true;
      } else {
        map.set(token.symbol, {
          symbol: token.symbol,
          name: token.name,
          totalBalance: token.balance,
          totalFormattedBalance: String(tokenAmount(token)),
          decimals: token.decimals,
          logo: token.logo,
          isCustom: token.isCustom,
          chains: [token],
        });
      }
    }
    const ORDER: Record<string, number> = { DHB: 0, ETH: 1, BNB: 2, BTC: 3, USDT: 4, USDC: 5 };
    return Array.from(map.values()).sort((a, b) => (ORDER[a.symbol] ?? 99) - (ORDER[b.symbol] ?? 99));
  }, [allTokens]);

  const filteredGrouped = useMemo(() => {
    if (!searchQuery.trim()) return groupedTokens;
    const q = searchQuery.trim().toLowerCase();
    return groupedTokens.filter(g => `${g.symbol} ${g.name} ${tokenLabel(g.symbol)}`.toLowerCase().includes(q));
  }, [groupedTokens, searchQuery]);

  // Use raw balances so even holdings below the display precision remain visible.
  const withBalance = useMemo(
    () => filteredGrouped.filter(g => g.totalBalance > BigInt(0) && !(appTokensOn && g.symbol === 'DHB')),
    [filteredGrouped, appTokensOn],
  );

  const [copied, setCopied] = useState(false);

  /**
   * Which address the Receive dialog is showing.
   *
   * Not cosmetic. SOL and SPL tokens sent to an `0x…` address are gone — the
   * two chains do not share an address space — so a dialog that shows only the
   * EVM address beside a list of Solana balances is an invitation to lose
   * money. The toggle only appears when there is a Solana address to switch to
   * — Riftn's own derived one for a built-in wallet, a linked Phantom for the
   * rest (see hooks/use-wallet-addresses).
   */
  const [receiveNetwork, setReceiveNetwork] = useState<'evm' | 'solana'>('evm');
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const { solana: solanaAddress, hasChoice: hasAddressChoice } = useWalletAddresses();
  const receiveAddress =
    receiveNetwork === 'solana' && solanaAddress ? solanaAddress : walletAddress;

  // Everything held on a network. Our own coin moves as in-app Tokens instead.
  const sendable = useMemo(() => {
    const value = (tk: WalletToken) => tokenAmount(tk) * (prices[tk.symbol] ?? 0);
    return allTokens
      .filter(tk => tk.balance > BigInt(0) && !(appTokensOn && tk.symbol === 'DHB'))
      .sort((a, b) => value(b) - value(a));
  }, [allTokens, appTokensOn, prices]);

  // "Send" in the command centre lands here on the pick of what to send. The
  // ask is dropped from the address, so Back or a refresh does not repeat it.
  const askedToSend = isAuthenticated && location.state?.send === true;
  const sendRef = useRef(() => {});
  useEffect(() => {
    if (!askedToSend || (isLoading && !sendable.length)) return;
    navigate('/app/wallet', { replace: true, state: { from: 'command-centre' } });
    sendRef.current();
  }, [askedToSend, isLoading, sendable.length, navigate]);

  if (!isAuthenticated) {
    return <AuthGate description={t('wallet.loginRequired')} />;
  }

  // Takes the address explicitly: the header button always copies the EVM
  // address, while the Receive dialog copies whichever network is selected.
  const handleCopy = (address?: string | null) => {
    const target = address ?? walletAddress;
    if (!target) return;
    navigator.clipboard.writeText(target)
      .then(() => {
        setCopied(true);
        toast.success(t('wallet.addressCopied'));
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => toast.error(_copy("copy.90d6f4c823a9", { defaultValue: "Could not copy address" })));
  };

  const handleSend = (token: WalletToken) => {
    setSelectedToken(token);
    setSendDialogOpen(true);
  };

  // One coin to choose from needs no question; a coin on several networks does.
  const chooseWhatToSend = (coins: WalletToken[], withTokens: boolean) => {
    if (withTokens && coins.length === 0) setAppSendOpen(true);
    else if (!withTokens && coins.length === 1) handleSend(coins[0]);
    else if (coins.length > 0) { setPicker({ coins, withTokens }); setPickerOpen(true); }
    else toast.info(t('wallet.noTokensToSend'));
  };

  sendRef.current = () => chooseWhatToSend(sendable, appTokensOn);

  // Always open action drawer directly
  const handleGroupedTokenClick = (grouped: GroupedToken) => {
    setActionGrouped(grouped);
  };

  return (
    // data-wallet-page scopes the light-mode remaps in index.css; the
    // portaled Send/Receive/Buy/Import dialogs and drawers carry the same
    // attribute (portals escape this subtree).
    <div data-wallet-page className="min-h-screen">
      <SEOHead title={_copy("copy.b98adf20f5f3", { defaultValue: "Wallet: Manage Your Crypto Assets" })} description={_copy("copy.00787feeb046", { defaultValue: "View balances, send and receive tokens, and manage your crypto assets across multiple chains on Riftn." })} url="https://riftn.com/app/wallet" />
      <h1 className="sr-only">{_copy("copy.112e22b0fd15", { defaultValue: "Riftn Wallet — Decentralised Social Media, Censorship Resistant & Freedom of Speech" })}</h1>
      <PageIsland
        icon="wallet"
        title={t('wallet.title')}
        back={isBanned ? false : undefined}
        onBack={location.state?.from === 'command-centre' ? () => navigate('/app/command-centre') : undefined}
      />

      <PageBody>
      {isBanned ? <BannedAccountNotice held={appTokens?.held} /> : <BackupReminderBanner />}

      {/* Wallet balance bar */}
      <div {...(immersive ? { 'data-im-section': '', 'data-im-balance': '' } : {
        'data-page-bento': '', 'data-kit-section': '', className: 'bg-zinc-900 p-4 border border-zinc-800',
      })}>
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <img src={dehubCoin} alt={tokenLabel()} className="w-7 h-7" />
              <p className="text-white text-2xl font-bold">
                {held === null ? '—' : amountsHidden ? HIDDEN_BALANCE : Math.floor(held).toLocaleString('en-US')}
              </p>
              <button
                type="button"
                onClick={() => setBalanceHidden(!amountsHidden)}
                aria-label={amountsHidden ? t('wallet.showBalance') : t('wallet.hideBalance')}
                aria-pressed={amountsHidden}
                className="-my-2 grid h-11 w-9 shrink-0 place-items-center text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                {amountsHidden ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
              {!appTokensOn && (
                <button aria-label={t('common.more')}
                  onClick={() => setShowBalanceBreakdown(!showBalanceBreakdown)}
                  className="text-zinc-500 hover:text-white transition-colors ml-1"
                >
                  <Info className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-zinc-500 text-xs mt-1">
              {t('wallet.totalWalletValue')}: {isLoading || held === null || !Object.keys(prices).length || (failedChains.length > 0 && totalUsd === 0)
                ? '—'
                : amountsHidden ? HIDDEN_BALANCE : `${failedChains.length ? '≈ ' : ''}$${totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </p>
          </div>
          {hasAddressChoice ? (
            <Popover open={copyMenuOpen} onOpenChange={setCopyMenuOpen}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-auto min-h-10 max-w-[45%] whitespace-normal px-2 text-xs text-zinc-400 hover:text-white" title={t('wallet.chooseAddressNetwork')}>
                  <span className="[overflow-wrap:anywhere]">{t('wallet.walletAddress')}</span>
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 bg-black/60 backdrop-blur-[24px] border border-white/10 p-2">
                <CopyAddressRows onCopied={() => setCopyMenuOpen(false)} />
              </PopoverContent>
            </Popover>
          ) : (
            <Button variant="ghost" size="sm" className="h-auto min-h-10 max-w-[45%] whitespace-normal px-2 text-xs text-zinc-400 hover:text-white" onClick={() => handleCopy()} title={walletAddress || ''}>
              <span className="[overflow-wrap:anywhere]">{t('wallet.walletAddress')}</span>
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </Button>
          )}
        </div>
        {showBalanceBreakdown && !appTokensOn && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mt-3 pt-3 border-t border-zinc-800 space-y-1.5"
          >
            {(() => {
              const dhb = groupedTokens.find(t => t.symbol === 'DHB');
              const baseBal = dhb?.chains.find(c => c.chainId === BASE_CHAIN_ID);
              const bnbBal = dhb?.chains.find(c => c.chainId === BNB_CHAIN_ID);
              const baseVal = baseBal ? tokenAmount(baseBal) : 0;
              const bnbVal = bnbBal ? tokenAmount(bnbBal) : 0;
              const stakedVal = holdings.staked;
              return (
                <>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500">Base</span>
                    <span className="text-white font-medium">{amountsHidden ? HIDDEN_BALANCE : Math.floor(baseVal).toLocaleString('en-US')} <DhbCoin /></span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500">{_copy("copy.5dc85dbc155e", { defaultValue: "BNB Chain" })}</span>
                    <span className="text-white font-medium">{amountsHidden ? HIDDEN_BALANCE : Math.floor(bnbVal).toLocaleString('en-US')} <DhbCoin /></span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500">{_copy("copy.6b8a9141538a", { defaultValue: "Staked" })}</span>
                    <span className="text-white font-medium">{amountsHidden ? HIDDEN_BALANCE : Math.floor(stakedVal).toLocaleString('en-US')} <DhbCoin /></span>
                  </div>
                </>
              );
            })()}
          </motion.div>
        )}
      </div>


      <div className="!mt-0 space-y-4 pt-4">
      {/* Wallet controls share one inset, with space between each section. */}
      <div data-wallet-actions className={cn('grid gap-1.5 sm:gap-2', isBanned ? 'grid-cols-4' : 'grid-cols-5')}>
        <Button variant="glass" quiet className="flex-col h-auto px-1 py-3 gap-1.5 min-w-0" onClick={() => setReceiveDialogOpen(true)}>
          <ArrowDownToLine className="w-5 h-5" />
          <span className="max-w-full truncate text-xs">{t('wallet.receive')}</span>
        </Button>
        <Button variant="glass" quiet className="flex-col h-auto px-1 py-3 gap-1.5 min-w-0" onClick={() => chooseWhatToSend(sendable, appTokensOn)}>
          <Send className="w-5 h-5" />
          <span className="max-w-full truncate text-xs">{t('wallet.send')}</span>
        </Button>
        {!isBanned && (
          <Button variant="glass" quiet className="flex-col h-auto px-1 py-3 gap-1.5 min-w-0" onClick={() => navigate('/app/buy')}>
            <ShoppingCart className="w-5 h-5" />
            <span className="max-w-full truncate text-xs">{t('wallet.buy')}</span>
          </Button>
        )}
        <Button variant="glass" quiet className="flex-col h-auto px-1 py-3 gap-1.5 min-w-0" onClick={() => navigate('/app/stake')}>
          <Lock className="w-5 h-5" />
          <span className="max-w-full truncate text-xs">{isBanned ? t('staking.appUnstake', 'Unstake') : t('wallet.stake')}</span>
        </Button>
        <Button variant="glass" quiet className="flex-col h-auto px-1 py-3 gap-1.5 min-w-0" onClick={() => setTradeOpen(true)}>
          <ChartNoAxesColumn className="w-5 h-5" />
          <span className="max-w-full truncate text-xs">{t('wallet.trade')}</span>
        </Button>
      </div>


      {peerAddress && !isBanned && (
        <Button variant="glass" quiet className="w-full gap-2" onClick={() => setPeerOwner(peerAddress)}>
          <Globe className="h-4 w-4" />{t('wallet.peer.title', { defaultValue: 'Buy USDC with Peer' })} · Base
        </Button>
      )}

      <PageSection flush>
      {/* Search */}
      <div className="px-4 py-3">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <Input
          aria-label={t('wallet.searchTokens')}
          placeholder={t('wallet.searchTokens')}
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="h-11 rounded-xl border-white/10 bg-white/[0.05] pl-10 text-white"
        />
      </div>
      </div>

      {/* Token list */}
      <div className="pb-1">
        {failedChains.length > 0 && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-zinc-400">
            <span>{t('common.failedToLoad', "Couldn't load")}: {failedChains.join(', ')}</span>
            <Button variant="glass" size="sm" onClick={() => { void refetch(); }}>{t('common.retry', 'Retry')}</Button>
          </div>
        )}
        {isLoading && allTokens.length === 0 ? (
          <PageRowsLoading rows={5} className="px-4 py-2" />
        ) : (
          <>
            {showAppTokens && <StorageBillRow />}
            {showAppTokens && <AppTokensRow onSend={() => setAppSendOpen(true)} />}
            {!isBanned && walletAddress && isSmartWalletSession() && 'bitcoin btc lightning sats'.includes(assetSearch) && (
              <BitcoinRow owner={walletAddress} price={prices.BTC} />
            )}
            {withBalance.map(grouped => (
              <GroupedTokenRow key={grouped.symbol} grouped={grouped} onClick={() => handleGroupedTokenClick(grouped)} price={prices[grouped.symbol]} />
            ))}
            {!isLoading && !withBalance.length && !failedChains.length && !showAppTokens && (
              <p className="py-8 text-center text-sm text-zinc-400">{t(searchQuery.trim() ? 'follow.noResults' : 'wallet.zeroBalance')}</p>
            )}
            <SubscriptionTokensRow />
          </>
        )}
      </div>

      {/* Import Token button */}
      <button
        onClick={() => setImportDialogOpen(true)}
        className="flex h-12 w-full items-center gap-3 border-t border-white/10 px-4 text-left text-sm font-medium text-white transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
      >
        <span className="grid w-9 place-items-center"><Plus className="h-4 w-4" /></span>
        {t('wallet.importCustomToken')}
      </button>
      </PageSection>

      {/* NFTs held on every chain, Polygon included (Requests b4faaa3c). */}
      {walletAddress ? (
        <PageSection data-wallet-nfts title={_copy("collected.walletTitle", { defaultValue: "NFTs" })}>
          <Suspense fallback={null}>
            <CollectedNfts
              address={walletAddress}
              own
              inPane
              showSwitch={!isBanned}
              quickRemove={!isBanned}
            />
          </Suspense>
        </PageSection>
      ) : null}
        {/* Moved from the old Command page so nothing is lost. */}
        {isBanned ? <WalletRecoveryTools /> : (
          <>
            <RecentTransactions />
            <SubscriptionsSummary />
          </>
        )}
      </div>
      </PageBody>

      {/* Token Action Drawer - shows actions for grouped token */}
      <GroupedActionDrawer
        open={!!actionGrouped}
        onOpenChange={v => { if (!v) setActionGrouped(null); }}
        grouped={actionGrouped}
        onSend={() => {
          const g = actionGrouped;
          setActionGrouped(null);
          if (g) chooseWhatToSend(g.chains.filter(tk => tk.balance > BigInt(0)), false);
        }}
        onReceive={() => { setActionGrouped(null); setReceiveDialogOpen(true); }}
        canBuy={!isBanned}
        onBuyCrypto={(symbol) => {
          setActionGrouped(null);
          setCrossChainDestSymbol(symbol);
          setTimeout(() => setCrossChainBuyOpen(true), 200);
        }}
        walletAddress={walletAddress}
      />

      {appTokensOn && <AppTokenSendDialog open={appSendOpen} onOpenChange={setAppSendOpen} />}
      {appTokensOn && <BankTopupReturn />}

      <TradeSheet open={tradeOpen} onOpenChange={setTradeOpen} tokens={allTokens} />

      <SendCoinPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        coins={picker.coins}
        tokensBalance={picker.withTokens ? appTokens?.balance ?? '0' : null}
        onPick={token => { setPickerOpen(false); setTimeout(() => handleSend(token), 200); }}
        onPickTokens={() => { setPickerOpen(false); setTimeout(() => setAppSendOpen(true), 200); }}
      />
      <SendCoinDialog
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        coin={selectedToken}
        builtInWallet={isSmartWalletSession()}
        evmAddress={walletAddress}
        solanaAddress={solanaAddress}
      />

      {peerOpen && peerAddress && (
        <Dialog open onOpenChange={open => { if (!open) setPeerOwner(null); }}>
          <DialogContent data-wallet-page className="max-h-[85dvh] overflow-y-auto bg-zinc-950 text-white border-white/10 sm:max-w-sm">
            <DialogHeader><DialogTitle>{t('wallet.peer.title', { defaultValue: 'Buy USDC with Peer' })}</DialogTitle></DialogHeader>
            <p className="text-sm text-zinc-300">{t('wallet.peer.guide', { defaultValue: 'Choose USDC on Base. Check fees, holds and the receiving wallet before paying the seller. Peer may require its app or browser extension.' })}</p>
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">{t('wallet.peer.address', { defaultValue: 'Your Riftn address on Base' })}</p>
              <p className="font-mono text-sm break-all select-all">{peerAddress}</p>
              <Button variant="glass" className="w-full" onClick={() => handleCopy(peerAddress)}>{t('wallet.copyAddress', 'Copy address')}</Button>
            </div>
            <p className="text-xs text-zinc-300">{t('wallet.peer.transfer', { defaultValue: 'If Peer pays a different wallet you control, send the USDC from there to this address on Base. Verify the full address before sending. Buying USDC does not buy Riftn tokens.' })}</p>
            <div className="grid grid-cols-2 gap-2">
              {PEER_METHODS.map(([name, path]) => (
                <a key={path} href={PEER_BUY + path} target="_blank" rel="noopener noreferrer" className="rounded-[10px] bg-white/10 p-3 text-center text-sm hover:bg-white/20">{name} <OutArrow /></a>
              ))}
              <a href={PEER_BUY} target="_blank" rel="noopener noreferrer" className="rounded-[10px] bg-white p-3 text-center text-sm text-black font-semibold">{t('wallet.peer.more', { defaultValue: 'All payment methods' })}{'\u00a0'}<OutArrow /></a>
            </div>
            <p aria-live="polite" className="text-sm">{t('wallet.peer.balance', { defaultValue: 'Base USDC balance' })} · {!peerUsdc ? '—' : amountsHidden ? HIDDEN_BALANCE : peerUsdc.formattedBalance}</p>
            <Button variant="glass" onClick={() => void refetch()}>{t('wallet.peer.refresh', { defaultValue: 'Refresh balance' })}</Button>
            {peerUsdc && peerUsdc.balance > BigInt(0) && (
              <Button onClick={() => { setPeerOwner(null); setTradeOpen(true); }}>{t('wallet.trade')}</Button>
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* Receive Dialog */}
      <Dialog open={receiveDialogOpen} onOpenChange={setReceiveDialogOpen}>
        <DialogContent data-wallet-page className="bg-black/60 backdrop-blur-[24px] border border-white/10 shadow-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white">{t('wallet.receiveTokens')}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            {solanaAddress && (
              <div className="flex w-full rounded-xl bg-white/5 border border-white/10 p-1 gap-1">
                {([
                  { key: 'evm' as const, label: t('wallet.receiveEvm') },
                  { key: 'solana' as const, label: t('wallet.solanaAddressLabel') },
                ]).map(option => (
                  <button
                    aria-pressed={receiveNetwork === option.key}
                    key={option.key}
                    type="button"
                    onClick={() => setReceiveNetwork(option.key)}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs transition-colors ${
                      receiveNetwork === option.key
                        ? 'bg-white/15 text-white'
                        : 'text-white/50 hover:text-white/80'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            <div data-keep-white className="bg-white rounded-2xl p-4">
              <div className="w-48 h-48 flex items-center justify-center">
                {receiveAddress ? (
                  <AddressQr address={receiveAddress} />
                ) : (
                  <QrCode className="w-32 h-32 text-zinc-900" />
                )}
              </div>
            </div>
            <p className="text-xs text-white/60 text-center">
              {receiveNetwork === 'solana'
                ? t('wallet.receiveSolanaDescription')
                : t('wallet.receiveDescription')}
            </p>
            <p className="w-full break-all text-center font-mono text-xs text-white/60">{receiveAddress}</p>
            <Button variant="glass" className="w-full" onClick={() => handleCopy(receiveAddress)}>
              {copied ? <Check className="w-4 h-4 mr-2 text-emerald-400" /> : <Copy className="w-4 h-4 mr-2" />}
              {t('wallet.copyAddress')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Token Dialog */}
      <ImportTokenDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        chainId={importChainId}
        onImported={() => { setImportDialogOpen(false); }}
      />

      <CrossChainDepositDrawer open={crossChainBuyOpen} onOpenChange={setCrossChainBuyOpen} destinationSymbol={crossChainDestSymbol} />
    </div>
  );
}

/* ─── Grouped Token Row ─── */
function GroupedTokenRow({ grouped, onClick, price }: { grouped: GroupedToken; onClick: () => void; price?: number }) {
  const { t } = useTranslation();
  const amountsHidden = useBalanceHidden();
  const icon = TOKEN_ICONS[grouped.symbol] || grouped.logo;
  const hasBalance = grouped.totalBalance > BigInt(0);

  const fmtPrice = (p?: number) => {
    if (!p || p === 0) return '';
    if (p >= 1000) return `$${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (p >= 1) return `$${p.toFixed(2)}`;
    if (p >= 0.01) return `$${p.toFixed(4)}`;
    return `$${p.toFixed(6)}`;
  };

  const usdValue = price && price > 0 ? parseFloat(grouped.totalFormattedBalance) * price : 0;
  const fmtUsd = (v: number) => {
    if (!v || isNaN(v) || v === 0) return '';
    if (v < 0.01) return '<$0.01';
    return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="group flex cursor-pointer items-center justify-between px-4 py-3 transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
      onClick={onClick}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon ? (
          <img src={icon} alt={tokenLabel(grouped.symbol)} className="w-9 h-9 rounded-full shrink-0" />
        ) : (
          <div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-zinc-400">{grouped.symbol.slice(0, 2)}</span>
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium text-white">{tokenName(grouped.symbol)}</span>
            {grouped.isCustom && <span className="text-xs text-zinc-400">{t('wallet.custom')}</span>}
          </div>
          <span className="text-xs text-zinc-500 truncate block">{fmtPrice(price) || grouped.name}</span>
        </div>
      </div>
      <div className="text-right">
        <span className={`text-sm font-medium ${hasBalance ? 'text-white' : 'text-zinc-500'}`}>{amountsHidden ? HIDDEN_BALANCE : fmtBal(grouped.totalFormattedBalance)}</span>
        {usdValue > 0 && (
          <span className="text-xs text-zinc-500 block">{amountsHidden ? HIDDEN_BALANCE : fmtUsd(usdValue)}</span>
        )}
      </div>
    </motion.div>
  );
}

/* ─── Grouped Action Drawer ─── */
/**
 * Real, scannable QR of the wallet address. The Receive dialog previously
 * rendered a decorative lucide QrCode icon — scanning it yielded nothing.
 */
function AddressQr({ address }: { address: string }) {
  const { t: _copy } = _useCopy();
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(address);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [address]);
  return (
    <div
      aria-label={_copy("copy.1132ea896089", { defaultValue: "QR code for wallet address {{value1}}", value1: address })}
      className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function GroupedActionDrawer({ open, onOpenChange, grouped, onSend, onReceive, onBuyCrypto, canBuy, walletAddress }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  grouped: GroupedToken | null;
  onSend: () => void;
  onReceive: () => void;
  onBuyCrypto: (symbol: string) => void;
  canBuy: boolean;
  walletAddress?: string;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const amountsHidden = useBalanceHidden();
  const [buyMethodOpen, setBuyMethodOpen] = useState(false);
  // Coinbase sells only these for a card. Everything else goes straight to crypto.
  const cardBuy = !!walletAddress && ['ETH', 'USDT', 'USDC'].includes(grouped?.symbol || '');
  if (!grouped) return null;
  const icon = TOKEN_ICONS[grouped.symbol] || grouped.logo;
  const hasBalance = grouped.totalBalance > BigInt(0);
  return (
    <>
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass data-wallet-page>
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-3 text-white">
            {icon ? (
              <img src={icon} alt={tokenLabel(grouped.symbol)} className="w-8 h-8 rounded-full" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center">
                <span className="text-xs font-bold text-zinc-400">{grouped.symbol.slice(0, 2)}</span>
              </div>
            )}
            <div>
              <span className="block">{tokenName(grouped.symbol)}</span>
              <span className="text-xs text-zinc-400 font-normal">
                {amountsHidden ? HIDDEN_BALANCE : fmtBal(grouped.totalFormattedBalance)} {tokenLabel(grouped.symbol)}
              </span>
            </div>
          </DrawerTitle>
        </DrawerHeader>
        <div className={cn('grid gap-2 px-4 pb-6', canBuy ? 'grid-cols-3' : 'grid-cols-2')}>
          <Button
            variant="glass"
            className="flex-col h-auto py-4 gap-2"
            onClick={onSend}
            disabled={!hasBalance}
          >
            <Send className="w-5 h-5" />
            <span className="text-xs">{t('wallet.send')}</span>
          </Button>
          <Button
            variant="glass"
            className="flex-col h-auto py-4 gap-2"
            onClick={onReceive}
          >
            <ArrowDownToLine className="w-5 h-5" />
            <span className="text-xs">{t('wallet.receive')}</span>
          </Button>
          {canBuy && <Button
            variant="glass"
            className="flex-col h-auto py-4 gap-2"
            onClick={() => {
              if (grouped.symbol === 'DHB') {
                onOpenChange(false);
                navigate('/app/buy');
              } else if (cardBuy) {
                setBuyMethodOpen(true);
              } else {
                onOpenChange(false);
                onBuyCrypto(grouped.symbol);
              }
            }}
          >
            <ShoppingCart className="w-5 h-5" />
            <span className="text-xs">{t('wallet.buy')}</span>
          </Button>}
        </div>
      </DrawerContent>
    </Drawer>

      {/* Buy Method Sub-Drawer */}
      <Drawer open={buyMethodOpen} onOpenChange={setBuyMethodOpen}>
        <DrawerContent column glass data-wallet-page>
          <div className="p-4 pb-8 space-y-2">
            <DrawerTitle className="mb-4 text-white">{_copy("copy.e8c84f1c82bf", { defaultValue: "Buy " })}{tokenLabel(grouped?.symbol)}</DrawerTitle>
            {grouped?.symbol !== 'DHB' && (
              <>
                {cardBuy ? (
                  <button
                    onClick={() => {
                      const url = `https://pay.coinbase.com/buy/select-asset?appId=default&addresses=${encodeURIComponent(JSON.stringify({ [walletAddress]: ['base'] }))}&assets=${encodeURIComponent(JSON.stringify([grouped!.symbol]))}`;
                      window.open(url, '_blank');
                      setBuyMethodOpen(false);
                      onOpenChange(false);
                    }}
                    className="w-full flex items-center gap-3 rounded-lg py-3 transition-colors active:bg-white/10 [@media(hover:hover)]:hover:bg-white/[0.06]"
                  >
                    <CreditCard className="w-5 h-5 text-white/70" />
                    <div className="text-left">
                      <span className="text-sm font-medium text-white">{_copy("copy.a0027ccd58bf", { defaultValue: "Buy with card" })}</span>
                      <p className="text-xs text-zinc-300">{t('wallet.cardEligibility', { provider: 'Coinbase', defaultValue: 'Check whether {{provider}} accepts your debit or credit card.' })}</p>
                    </div>
                  </button>
                ) : null}
                <button
                  onClick={() => {
                    setBuyMethodOpen(false);
                    onOpenChange(false);
                    if (grouped) {
                      onBuyCrypto(grouped.symbol);
                    }
                  }}
                  className="w-full flex items-center gap-3 rounded-lg py-3 transition-colors active:bg-white/10 [@media(hover:hover)]:hover:bg-white/[0.06]"
                >
                  <Wallet className="w-5 h-5 text-white/70" />
                  <div className="text-left">
                    <span className="text-sm font-medium text-white">{_copy("copy.69cda82c3af5", { defaultValue: "Buy with crypto" })}</span>
                    <p className="text-xs text-white/60">{_copy("copy.4be8f5f56303", { defaultValue: "BTC, SOL, ETH, USDC & more from any chain" })}</p>
                  </div>
                </button>
              </>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

/* ─── Import Token Drawer ─── */
function ImportTokenDialog({ open, onOpenChange, chainId: initialChainId, onImported }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  chainId: WalletChainId;
  onImported: () => void;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const { solana: solanaAddress } = useWalletAddresses();
  const [chainId, setChainId] = useState<WalletChainId>(initialChainId);
  const [address, setAddress] = useSurfaceDraft("pages/app/FullWalletPage.tsx:address", '');
  const [loading, setLoading] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<{ name: string; symbol: string; decimals: number } | null>(null);

  // Discover all wallet tokens via Alchemy
  const selectedAddress = chainId === SOLANA_MAINNET_CHAIN_ID ? solanaAddress : walletAddress;
  const selectedChain = CHAIN_OPTIONS.find((chain) => chain.id === chainId);
  const isSolana = chainId === SOLANA_MAINNET_CHAIN_ID;

  const { data: discoveredTokens = [], isLoading: discovering } = useQuery({
    queryKey: ['wallet-discover', selectedAddress?.toLowerCase(), chainId],
    queryFn: async () => {
      if (isSolana) {
        const { getSolanaTokenBalances } = await import('@/lib/wallet/solana-tokens');
        return getSolanaTokenBalances(selectedAddress, chainId);
      }
      const { discoverAlchemyTokens } = await import('@/lib/wallet/alchemy-tokens');
      // Get ALL tokens (including defaults) for display
      const { getAllTokenBalances } = await import('@/lib/wallet/tokens');
      // Independent lookups — run in parallel
      const [allKnown, discovered] = await Promise.all([
        getAllTokenBalances(selectedAddress!, chainId),
        discoverAlchemyTokens(selectedAddress!, chainId),
      ]);
      // Merge: known tokens first, then discovered (no duplicates)
      const knownAddrs = new Set(allKnown.map(t => t.address.toLowerCase()));
      const extra = discovered.filter(t => !knownAddrs.has(t.address.toLowerCase()));
      return [...allKnown.filter(t => !t.isNative && t.balance > BigInt(0)), ...extra];
    },
    enabled: !!selectedAddress && open,
    staleTime: 5 * 60_000,
  });

  const handleLookup = async () => {
    const trimmed = address.trim();
    const valid = isSolana
      ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)
      : /^0x[a-fA-F0-9]{40}$/.test(trimmed);
    if (!valid) {
      toast.error(isSolana ? _copy("copy.c2291a9f191a", { defaultValue: "Enter a valid Solana mint address" }) : t('wallet.invalidContractAddress'));
      return;
    }
    setLoading(true);
    try {
      const info = isSolana
        ? await (await import('@/lib/wallet/solana-tokens')).getSolanaTokenMetadata(trimmed, chainId)
        : await getERC20Metadata(trimmed, chainId);
      setTokenInfo(info);
    } catch {
      toast.error(t('wallet.cannotReadContract'));
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    if (!tokenInfo) return;
    saveCustomToken(chainId, { address: address.trim(), ...tokenInfo });
    toast.success(t('wallet.imported', { symbol: tokenLabel(tokenInfo.symbol) }));
    setAddress.complete(address, '');
    setTokenInfo(null);
    onImported();
  };

  const handleQuickImport = (token: WalletToken) => {
    saveCustomToken(chainId, {
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      decimals: token.decimals,
    });
    toast.success(t('wallet.imported', { symbol: tokenLabel(token.symbol) }));
    onImported();
  };

  return (
    <Drawer open={open} onOpenChange={v => { onOpenChange(v); if (!v) { setTokenInfo(null); } }}>
      <DrawerContent column glass data-wallet-page>
        <div className="p-4 pb-8 max-h-[85vh] overflow-y-auto">
          <DrawerHeader className="p-0 mb-4">
            <DrawerTitle className="text-white">{t('wallet.importCustomToken')}</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-4">
            {/* Chain selector for import */}
            <FadeRow className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-hide">
              {CHAIN_OPTIONS.map(chain => (
                <button
                  key={chain.id}
                  aria-pressed={chainId === chain.id}
                  onClick={() => { setChainId(chain.id); setTokenInfo(null); }}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    chainId === chain.id ? 'border border-white bg-white text-black' : 'bg-white/5 text-zinc-400 hover:text-zinc-200 hover:bg-white/10 border border-white/5'
                  }`}
                >
                  <img src={chain.icon} alt={chain.name} className="w-4 h-4 rounded-sm" />
                  {chain.name}
                </button>
              ))}
            </FadeRow>

            <div className="space-y-2">
              <label className="text-sm text-zinc-400">{isSolana ? _copy("copy.15e17712534d", { defaultValue: "Token mint address" }) : t('wallet.tokenContractAddress')}</label>
              <Input
                placeholder={isSolana ? _copy("copy.0aeda7534815", { defaultValue: "Solana mint address" }) : '0x...'}
                value={address}
                onChange={e => { setAddress(e.target.value); setTokenInfo(null); }}
                className="bg-white/5 border-white/10 text-white font-mono text-sm placeholder:text-zinc-500"
              />
            </div>

            {!tokenInfo ? (
              <Button variant="glass" className="w-full" onClick={handleLookup} disabled={loading || !address.trim()}>
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Search className="w-4 h-4 mr-2" />}
                {loading ? t('wallet.lookingUp') : t('wallet.lookUpToken')}
              </Button>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-400">{t('wallet.name')}</span>
                    <span className="text-sm text-white font-medium">{tokenInfo.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-400">{t('wallet.symbol')}</span>
                    <span className="text-sm text-white font-medium">{tokenName(tokenInfo.symbol)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-400">{t('wallet.decimals')}</span>
                    <span className="text-sm text-white font-medium">{tokenInfo.decimals}</span>
                  </div>
                </div>
                <Button variant="glass" className="w-full" onClick={handleImport}>
                  <Plus className="w-4 h-4 mr-2" />
                  {t('wallet.importToken', { symbol: tokenLabel(tokenInfo.symbol) })}
                </Button>
              </>
            )}

            {/* Discovered wallet tokens */}
            <div className="pt-2 border-t border-white/10">
              <p className="text-xs text-zinc-400 mb-3">{_copy("copy.0730ee08cd26", { defaultValue: "Your tokens on " })}{selectedChain?.name || CHAIN_CONFIGS[chainId as ChainId]?.name || _copy("copy.b4c1cebc35f6", { defaultValue: "this network" })}</p>
              {discovering ? (
                <PageRowsLoading rows={3} round />
              ) : discoveredTokens.length > 0 ? (
                <div className="space-y-1 max-h-[280px] overflow-y-auto">
                  {discoveredTokens.map(token => (
                    <div
                      key={token.address}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {token.logo ? (
                          <img src={token.logo} alt={tokenLabel(token.symbol)} className="w-7 h-7 rounded-full" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[10px] text-zinc-400 font-bold">
                            {token.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm text-white font-medium truncate">{tokenName(token.symbol)}</p>
                          <p className="text-xs text-zinc-400 truncate">{token.name}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-400">{token.formattedBalance}</span>
                        {!token.isCustom && (
                          <button
                            aria-label={t('wallet.importToken', { symbol: tokenLabel(token.symbol) })}
                            onClick={() => handleQuickImport(token)}
                            className="-mr-2 grid h-9 w-9 place-items-center rounded-lg text-zinc-300 transition-colors hover:text-white"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <AppState icon="search" title={_copy("copy.6cd980a3f9e2", { defaultValue: "No tokens found" })} kind="search-empty" size="compact" />
              )}
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
