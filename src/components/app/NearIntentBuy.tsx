import './wallet/crypto-token-buy.css';
import { PeerEstimate } from './wallet/PeerEstimate';
import { ArrowLeft, Check } from 'lucide-react';
import { isPrimaryPayment } from '@/lib/payment-options';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { sendSolanaPurchase, connectPurchaseSolanaWallet } from '@/lib/wallet/solana-purchase';
import { usePaymentPicker } from '@/hooks/use-payment-picker';
import { loadPaymentBalances } from '@/lib/wallet/payment-balances';
import { walletRpc } from '@/lib/wallet/rpc';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { isBuyRoute } from '@/lib/buy-route';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cryptoPurchaseApi, tokenPurchaseApi } from '@/lib/api/crypto-purchase';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { canSendPayment, estimateMinutes, formatPaymentAmount, paymentChainName, purchasePhase, validDhbAmount } from '@/lib/crypto-purchase';
import { useCryptoPurchase } from '@/hooks/use-crypto-purchase';
import { refreshWalletBalances } from '@/lib/wallet/balance-refresh';
import { sendNativeToken, sendERC20Token } from '@/lib/wallet/send';
import type { Purchase } from '@/lib/crypto-purchase';
import type { ChainId } from '@/components/app/ChainSelector';
import { Interface, formatUnits, parseUnits } from 'ethers';
import { ensureSignerOnChain, getActiveProvider, isSelfFundedGasInsufficientError, writeBatchAA, type AABatchCall } from '@/lib/contracts/aa-utils';
import { getAccount } from '@wagmi/core';
import { wagmiConfig } from '@/lib/wagmi';
import { ArrowDown } from 'lucide-react';
import dehubCoin from '@/assets/dehub-coin.png';
import ethLogo from '@/assets/eth-logo.png';
import usdcLogo from '@/assets/usdc-logo.png';
import usdtLogo from '@/assets/usdt-logo.png';
import btcLogo from '@/assets/btc-logo.png';
import solLogo from '@/assets/icons/solana-logo.png';
import bnbLogo from '@/assets/bnb-logo.png';
import { DHB_SALES_PAUSED } from '@/lib/dhb-sales';

const tokenLogos: Record<string, string> = { ETH: ethLogo, USDC: usdcLogo, USDT: usdtLogo, BTC: btcLogo, SOL: solLogo, BNB: bnbLogo };

// Amount edits and quote timers do not change the currency list.
const PaymentRows = memo(function PaymentRows({
  rows, balances, other, choose, selectedId, disabled, showPrimaryAddress,
}: Pick<ReturnType<typeof usePaymentPicker>, 'rows' | 'balances' | 'other' | 'choose'> & {
  selectedId: string;
  disabled: boolean;
  showPrimaryAddress: boolean;
}) {
  const { t } = useTranslation();
  return <>
    {rows.map(asset => <button type="button" key={asset.assetId} disabled={disabled} aria-pressed={asset.assetId === selectedId}
      onClick={() => choose(asset)}
      className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-start text-sm hover:bg-white/5 aria-pressed:bg-white/10">
      {tokenLogos[asset.symbol] && <img src={tokenLogos[asset.symbol]} alt="" className="size-8 shrink-0 rounded-full object-contain" />}
      <span className="min-w-0 flex-1 break-words"><strong>{asset.symbol}</strong>
        <span className="block text-xs text-zinc-400">{paymentChainName(asset.blockchain)}</span>
        {other && asset.contractAddress && (showPrimaryAddress || !isPrimaryPayment(asset)) &&
          <span className="block break-all text-[10px] text-zinc-400">{asset.contractAddress}</span>}
      </span>
      <span className="max-w-[45%] break-words text-end text-xs tabular-nums">
        {balances[asset.assetId] == null ? t('nearBuy.balanceUnknown') :
          t('nearBuy.balanceAmount', { amount: balances[asset.assetId], symbol: asset.symbol })}
      </span>
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-current token-gold-check"
        aria-current={asset.assetId === selectedId}>
        {asset.assetId === selectedId && <Check size={13} />}
      </span>
    </button>)}
  </>;
});

function PaymentPair({ payAmount, paySymbol, payChain, receiveAmount, receiveChain = 'Base', editable = false, onPayChange, onReceiveChange }: { payAmount?: string; paySymbol?: string; payChain?: string; receiveAmount: number; receiveChain?: string; editable?: boolean; onPayChange?: (value: string) => void; onReceiveChange?: (value: string) => void }) {
  const { t } = useTranslation();
  const payLogo = paySymbol ? tokenLogos[paySymbol] : undefined;
  return <div className="relative space-y-2" aria-label={t('nearBuy.title')}>
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5">
      <div className="flex items-center justify-between text-xs text-zinc-400"><span>{t('buyCoins.youPay')}</span><span>{payChain ? paymentChainName(payChain) : ''}</span></div>
      <div className="mt-2 flex items-center gap-3">
        {payLogo ? <img src={payLogo} alt="" className="h-9 w-9 shrink-0 rounded-full object-contain" /> : <div className="h-9 w-9 shrink-0 rounded-full bg-white/10" />}
        {editable ? <Input inputMode="decimal" value={payAmount || ''} onChange={e => onPayChange?.(e.target.value)} className="min-w-0 flex-1 border-0 bg-transparent px-0 text-xl font-semibold tabular-nums text-white focus-visible:ring-0" aria-label={t('buyCoins.youPay')} /> : <span className="min-w-0 flex-1 truncate text-xl font-semibold tabular-nums text-white">{payAmount ? `≈${formatPaymentAmount(payAmount)}` : '—'}</span>}
        <span className="text-sm font-semibold text-white">{paySymbol || '—'}</span>
      </div>
    </div>
    <div className="relative z-10 -my-4 flex justify-center"><span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-zinc-900 text-white"><ArrowDown className="h-4 w-4" /></span></div>
    <div className="rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-3.5">
      <div className="flex items-center justify-between text-xs text-zinc-400"><span>{t('buyCoins.youReceive')}</span><span>{receiveChain}</span></div>
      <div className="mt-2 flex items-center gap-3"><img src={dehubCoin} alt="" className="h-9 w-9 shrink-0 rounded-full object-contain" />{editable ? <Input inputMode="numeric" value={receiveAmount > 0 ? String(receiveAmount) : ''} onChange={e => onReceiveChange?.(e.target.value)} className="min-w-0 flex-1 border-0 bg-transparent px-0 text-xl font-semibold tabular-nums text-white focus-visible:ring-0" aria-label={t('buyCoins.youReceive')} /> : <span className="min-w-0 flex-1 truncate text-xl font-semibold tabular-nums text-white">{receiveAmount > 0 ? receiveAmount.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—'}</span>}</div>
    </div>
  </div>;
}

/** Smallest Token purchase, US$1 at 1,000 Tokens per dollar. */
export const MIN_TOKEN_PURCHASE = 1000;

/**
 * `deliverAs="app_tokens"` buys Riftn Tokens: the payment is added to the
 * buyer's Token balance and nothing is sent on chain, so the DHB sales pause
 * does not apply.
 */
export function NearIntentBuy({ tokensToReceive, active, onDelivered, deliverAs, renderPacks }: { renderPacks?: (locked: boolean) => ReactNode; tokensToReceive: number; active?: boolean; onDelivered?: () => void; deliverAs?: 'app_tokens' }) {
  const { t } = useTranslation();
  const { walletAddress, user, refreshUser } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [visible, setVisible] = useState(document.visibilityState === 'visible');
  const [search, setSearch] = useSurfaceDraft("components/app/NearIntentBuy.tsx:search", '');
  const [agreed, setAgreed] = useState(false);
  const [connectingSolana, setConnectingSolana] = useState(false);
  const [amountText, setAmountText] = useState(String(Math.max(1, Math.floor(tokensToReceive))));
  const amount = renderPacks ? tokensToReceive : Math.floor(Number(amountText) || 0);
  const appTokens = deliverAs === 'app_tokens';
  const salesPaused = DHB_SALES_PAUSED && !appTokens;
  const validAmount = validDhbAmount(amount) && (!appTokens || amount >= MIN_TOKEN_PURCHASE);
  const isActive = visible && (active || isBuyRoute(location.pathname));
  const flow = useCryptoPurchase(appTokens ? tokenPurchaseApi : cryptoPurchaseApi, walletAddress || '', amount, isActive, user?.solanaAddress || undefined);
  const { purchase, selected, busy } = flow;
  // Editing invalidates the quote. Keep its rate only for the local estimate.
  const [payDraft, setPayDraft] = useState<{ text: string; rate: number } | null>(null);
  const quote = payDraft ? null : flow.quote;
  useEffect(() => {
    setPayDraft(null);
  }, [walletAddress, tokensToReceive, deliverAs, flow.assetId, flow.refund, purchase]);
  const deliveredRef = useRef<string | null>(null);
  const [cryptoOpen, setCryptoOpen] = useState(!renderPacks);
  const picker = usePaymentPicker(flow.assets, walletAddress || '', user?.solanaAddress || undefined, isActive && cryptoOpen, loadPaymentBalances, flow.selectAsset);
  useEffect(() => { setAmountText(String(Math.max(1, Math.floor(tokensToReceive)))); }, [tokensToReceive]);
  const changeReceiveAmount = (value: string) => {
    setPayDraft(null);
    setAmountText(value.replace(/[^0-9]/g, ''));
  };
  const changePayAmount = (value: string) => {
    if (!/^\d*\.?\d*$/.test(value)) return;
    const rate = payDraft?.rate ?? (quote && Number(quote.estimatedTokensToReceive || amount) / Number(quote.amountInFormatted));
    if (!rate || !Number.isFinite(rate) || rate <= 0) return;
    setPayDraft({ text: value, rate });
    setAgreed(false);
    const tokens = Math.floor(Number(value) * rate);
    setAmountText(Number(value) > 0 ? String(Math.max(1, tokens)) : '');
  };
  const sendPayment = async (receipt: Purchase) => {
    if (receipt.paymentChainId === 101) return sendSolanaPurchase(receipt);
    const chain = receipt.paymentChainId as ChainId;
    if (!chain || receipt.paymentDecimals == null) throw new Error(t('nearBuy.statusError'));
    await ensureSignerOnChain(chain);
    const { provider } = await getActiveProvider(chain);
    const sender = provider ? (await provider.request({ method: 'eth_accounts' }))?.[0] : getAccount(wagmiConfig).address;
    if (sender?.toLowerCase() !== receipt.refundTo?.toLowerCase()) throw new Error(t('nearBuy.wrongWallet'));
    if (receipt.expiresAt * 1000 <= Date.now()) throw new Error(t('nearBuy.phase_expired'));
    if (!receipt.paymentTokenAddress || receipt.wrapNativePayment) {
      const required = parseUnits(receipt.amountInFormatted, receipt.paymentDecimals);
      const balance = BigInt(await walletRpc(chain, 'eth_getBalance', [sender, 'latest']));
      if (balance < required) {
        const symbol = receipt.originSymbol || t('copy.23d2c78e67a0', { defaultValue: 'native token' });
        throw new Error(t('copy.b9dd5e4e9c87', {
          defaultValue: 'Insufficient {{value1}} on {{value2}}. Your wallet has {{value3}} {{value1}}; this payment needs {{value4}} {{value1}}. Choose another currency or a smaller amount.',
          value1: symbol,
          value2: paymentChainName(receipt.originBlockchain || ''),
          value3: formatPaymentAmount(formatUnits(balance, receipt.paymentDecimals)),
          value4: formatPaymentAmount(receipt.amountInFormatted),
        }));
      }
    }
    if (provider?.smartAccount) {
      const token = new Interface(['function deposit() payable', 'function transfer(address to,uint256 amount) returns (bool)']);
      const value = parseUnits(receipt.amountInFormatted, receipt.paymentDecimals);
      const calls: AABatchCall[] = receipt.wrapNativePayment && receipt.paymentTokenAddress
        ? [
            { to: receipt.paymentTokenAddress, data: token.encodeFunctionData('deposit') as `0x${string}`, value },
            { to: receipt.paymentTokenAddress, data: token.encodeFunctionData('transfer', [receipt.depositAddress, value]) as `0x${string}` },
          ]
        : receipt.paymentTokenAddress
          ? [{ to: receipt.paymentTokenAddress, data: token.encodeFunctionData('transfer', [receipt.depositAddress, value]) as `0x${string}` }]
          : [{ to: receipt.depositAddress, data: '0x', value }];
      try {
        return (await writeBatchAA(calls, { chainId: chain, context: 'crypto purchase', sponsored: false })).hash;
      } catch (error) {
        if (!isSelfFundedGasInsufficientError(error)) throw error;
        return (await writeBatchAA(calls, { chainId: chain, context: 'crypto purchase' })).hash;
      }
    }
    const sent = receipt.paymentTokenAddress
      ? await sendERC20Token(receipt.paymentTokenAddress, receipt.depositAddress, receipt.amountInFormatted, receipt.paymentDecimals, chain)
      : await sendNativeToken(receipt.depositAddress, receipt.amountInFormatted, receipt.paymentDecimals, chain);
    return sent.hash;
  };
  const connectSolana = async () => {
    setConnectingSolana(true);
    try { await connectPurchaseSolanaWallet(walletAddress || ''); await refreshUser(); }
    catch (error) { toast.error(error instanceof Error ? error.message : t('nearBuy.statusError')); }
    finally { setConnectingSolana(false); }
  };
  const begin = async () => {
    picker.lockSelection();
    if (!quote) {
      setPayDraft(null);
      return flow.price();
    }
    if (salesPaused) return;
    const saved = await flow.create();
    if (saved?.route === 'direct' && saved.amountInFormatted === quote.amountInFormatted) await flow.pay(saved, sendPayment);
  };
  useEffect(() => { if (selected?.blockchain === 'sol' && user?.solanaAddress) flow.setRefund(user.solanaAddress); }, [selected?.assetId, user?.solanaAddress]);
  const needsSolana = selected?.route === 'direct' && selected?.blockchain === 'sol' && (!user?.solanaAddress || !user?.solanaAddressVerifiedAt);
  const phase = purchase ? purchasePhase(purchase, flow.now) : null;
  const minutes = estimateMinutes(purchase?.timeEstimateSeconds ?? quote?.timeEstimateSeconds);
  const query = picker.other ? search.trim().toLowerCase() : '';
  const rows = useMemo(() => query ? picker.rows.filter(asset =>
    `${asset.symbol} ${paymentChainName(asset.blockchain)} ${asset.contractAddress || ''} ${asset.assetId}`.toLowerCase().includes(query)
  ) : picker.rows, [picker.rows, query]);

  useEffect(() => {
    const visibility = () => setVisible(document.visibilityState === 'visible');
    const online = () => flow.refresh();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', online);
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('online', online); };
  }, [flow.refresh]);
  useEffect(() => {
    if (purchase?.tokenSendStatus === 'sent' && purchase.id !== deliveredRef.current) {
      deliveredRef.current = purchase.id;
      refreshWalletBalances(queryClient);
      if (appTokens) {
        queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
        toast.success(t('bankTopup.added'));
      }
      onDelivered?.();
    }
  }, [purchase?.id, purchase?.tokenSendStatus, queryClient, onDelivered, appTokens, t]);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(t('nearBuy.copied')); }
    catch { toast.error(t('nearBuy.copyFailed')); }
  };
  const [choosing, setChoosing] = useState(false);
  const { choose } = picker;
  const chooseAsset = useCallback<typeof choose>(asset => {
    choose(asset);
    setChoosing(false);
    setAgreed(false);
  }, [choose]);
  const picking = choosing || !selected || (!picker.other && selected.symbol !== picker.currency);
  const priceKey = JSON.stringify([walletAddress, flow.assetId, amount, flow.refund.trim()]);
  const attempted = useRef('');
  useEffect(() => {
    if (purchase) attempted.current = '';
  }, [purchase]);
  const requestPrice = useRef(flow.price);
  requestPrice.current = flow.price;
  const packCheckout = !!renderPacks;
  const ready = packCheckout && cryptoOpen && isActive && !purchase && !picking && !picker.loading &&
    !flow.loading && !flow.historyFailed && !busy && !needsSolana && validAmount && !!walletAddress;
  useEffect(() => {
    if (packCheckout) setAgreed(false);
  }, [priceKey, packCheckout, quote]);
  // Fetch once per settled selection. Expired prices and failures require a manual refresh.
  useEffect(() => {
    if (!ready || quote || attempted.current === priceKey) return;
    const timer = window.setTimeout(() => {
      attempted.current = priceKey;
      void requestPrice.current();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [ready, priceKey, quote]);

  const direct = purchase ? purchase.route === 'direct' : selected?.route === 'direct';
  const estimate = <p className="text-xs text-zinc-400">{direct ? t('nearBuy.directTiming') : <>{minutes ? t('nearBuy.swapEstimate', { minutes }) : t('nearBuy.estimateUnknown')} {t('nearBuy.confirmationTime')}</>}</p>;
  const field = 'bg-zinc-800 border-zinc-700 text-white';

  const packTotal = renderPacks && <div className="flex items-center justify-between gap-2 pt-3 font-semibold" aria-live="polite">
    <span>{t('tokenPacks.total', { defaultValue: 'Total' })}</span>
    <span className="text-2xl tabular-nums">${(amount / 1000).toFixed(2)}</span>
  </div>;
  return <section data-page-bento={renderPacks ? undefined : ""} className={renderPacks ? "space-y-4 text-white" : "bg-zinc-900 rounded-2xl p-4 space-y-4"} aria-label={t('nearBuy.title')}>
    {!renderPacks && <div><h2 className="text-white font-semibold">{t('nearBuy.title')}</h2><p className="text-xs text-zinc-400 mt-1">{t(appTokens ? 'cryptoTopup.subtitle' : 'nearBuy.description')}</p></div>}
    {flow.historyFailed && <p role="alert" className="text-amber-300 text-sm">{t('nearBuy.historyError')} <button onClick={flow.refresh} className="underline">{t('nearBuy.retry')}</button></p>}
    {purchase ? <div className="space-y-3">
      <div aria-live="polite" className="space-y-1"><h3 className="text-white font-semibold">{t(`nearBuy.phase_${phase}`)}</h3><p className="text-zinc-400 text-sm">{t(direct && phase === 'awaiting' ? 'nearBuy.reviewPay' : appTokens && phase === 'delivered' ? 'cryptoTopup.delivered' : `nearBuy.detail_${phase}`)}</p></div>
      <PaymentPair payAmount={purchase.amountInFormatted} paySymbol={purchase.originSymbol} payChain={purchase.originBlockchain} receiveAmount={Number(purchase.creditedTokens || purchase.tokenReceived || purchase.estimatedTokensToReceive || 0)} receiveChain={appTokens ? 'Riftn' : 'Base'} />
      {flow.statusFailed && <p role="alert" className="text-amber-300 text-sm">{t('nearBuy.statusError')}</p>}
      {phase === 'awaiting' && !canSendPayment(purchase, flow.now) && <p role="alert" className="text-amber-300 text-sm">{t('nearBuy.statusError')}</p>}
      <Button variant="glass" onClick={flow.refresh}>{t('nearBuy.checkStatus')}</Button>
      {flow.lastChecked && <p className="text-xs text-zinc-500">{t('nearBuy.lastChecked', { time: new Date(flow.lastChecked).toLocaleTimeString() })}</p>}
      {!direct && canSendPayment(purchase, flow.now) && <p className="text-xs text-amber-200">{t('nearBuy.sendExact', { amount: purchase.amountInFormatted || '', symbol: purchase.originSymbol || '', chain: paymentChainName(purchase.originBlockchain || '') })}</p>}
      <div className="space-y-1 text-xs text-zinc-500">{estimate}{!appTokens && <p>{t('nearBuy.gasReserve', { amount: (purchase.gasReserveUsd || 0).toFixed(4) })}</p>}<p>{t('nearBuy.saved')}</p></div>
      <p className="text-xs text-zinc-400">{t('nearBuy.deadline', { date: new Date(purchase.expiresAt * 1000).toLocaleString() })}</p>
      {direct && canSendPayment(purchase, flow.now) && <Button variant="glass" className="w-full" disabled={!!busy} onClick={() => flow.pay(purchase, sendPayment)}>{busy ? t('nearBuy.loading') : t('nearBuy.pay')}</Button>}
      {!direct && <div className="rounded-lg bg-zinc-800 p-3 break-all font-mono text-xs text-white select-all">{purchase.depositAddress}</div>}
      {!direct && canSendPayment(purchase, flow.now) && <Button variant="glass" className="w-full" onClick={() => copy(purchase.depositAddress)}>{t('nearBuy.copyPayment')}</Button>}
      {purchase.depositMemo != null && <div className="rounded-xl border border-amber-400/40 p-3 space-y-2"><p className="text-amber-300 text-sm">{t('nearBuy.memoNotice')}</p><p className="text-white font-mono break-all select-all">{purchase.depositMemo}</p>{canSendPayment(purchase, flow.now) && <Button variant="glass" onClick={() => copy(purchase.depositMemo!)}>{t('nearBuy.copyMemo')}</Button>}</div>}
      {!direct && <p className="text-xs text-zinc-400 break-all">{t('nearBuy.refundReceipt', { address: purchase.refundTo || '' })}</p>}
      {!appTokens && <p className="text-xs text-zinc-400 break-all">{t('nearBuy.destination', { address: purchase.receiverAddress || walletAddress })}</p>}
      {!appTokens && purchase.tokenSendTxnHash && /^0x[0-9a-fA-F]{64}$/.test(purchase.tokenSendTxnHash) && <a className="text-white underline text-sm" href={`https://basescan.org/tx/${purchase.tokenSendTxnHash}`} target="_blank" rel="noreferrer">{t('nearBuy.viewDelivery')}</a>}
      <button className="block text-xs text-zinc-400 underline break-all" onClick={() => copy(purchase.id)}>{t('nearBuy.purchaseId', { id: purchase.id })}</button>
      <Button variant="ghost" className="w-full text-white" onClick={() => { flow.setPurchase(null); setAgreed(false); }}>{t('nearBuy.startAnother')}</Button>
    </div> : <>
      {renderPacks?.(busy === 'create' || busy === 'pay')}
      {renderPacks && !cryptoOpen && <PeerEstimate usd={amount / 1000} onCrypto={() => {
        setSearch.complete(search, '');
        picker.showOther();
        setAgreed(false);
        setChoosing(true);
        setCryptoOpen(true);
      }}>{packTotal}</PeerEstimate>}
      {renderPacks && cryptoOpen && <div className="flex items-center justify-between gap-2">
        <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-semibold" disabled={!!busy}
          onClick={() => { setAgreed(false); setCryptoOpen(false); }}>
          <ArrowLeft size={17} />{t('tokenPacks.payWith')}
        </button>
        {picking ? <h2 className="text-sm font-semibold">{t('peerBuy.near')}</h2> :
          <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-semibold underline" disabled={!!busy}
            onClick={() => { setAgreed(false); setChoosing(true); }}>
            {selected && tokenLogos[selected.symbol] && <img src={tokenLogos[selected.symbol]} alt="" className="size-6" />}
            {selected && selected.symbol + ' · ' + paymentChainName(selected.blockchain)}
          </button>}
      </div>}
      {cryptoOpen && (!renderPacks || picking) && <>
      {!renderPacks && <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('nearBuy.currency')}>
        {picker.currencies.map(symbol => <button key={symbol} disabled={!!busy} aria-pressed={!picker.other && picker.currency === symbol} onClick={() => { picker.chooseCurrency(symbol); setAgreed(false); }} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${!picker.other && picker.currency === symbol ? 'border-white/40 bg-white/15 text-white' : 'border-white/10 bg-zinc-800 text-zinc-300'}`}>{tokenLogos[symbol] && <img src={tokenLogos[symbol]} alt="" className="h-6 w-6 rounded-full object-contain" />}{symbol}</button>)}
      </div>
      <p className="text-xs text-zinc-400">{t(picker.loading ? 'nearBuy.checkingBalances' : picker.hasFunds ? 'nearBuy.walletBalances' : 'nearBuy.noWalletFunds')}</p>
      <button className="text-sm text-white underline" onClick={() => { picker.showOther(); setSearch.complete(search, ''); }}>{t('nearBuy.otherCurrencies')}</button>
      </>}
      {picker.other && <Input value={search} onChange={e => setSearch(e.target.value)} disabled={busy === 'create'} placeholder={t('nearBuy.search')} aria-label={t('nearBuy.search')} className={field} />}
      {renderPacks && <div className="flex justify-between gap-2 text-xs text-zinc-400">
        <span>{t('nearBuy.currency')}</span>
        <span>{t(picker.loading ? 'nearBuy.checkingBalances' : 'peerBuy.available')}</span>
      </div>}
      <div className="max-h-72 overflow-y-auto space-y-1" role="group" aria-label={t('nearBuy.search')}>
        <PaymentRows rows={rows} balances={picker.balances} other={picker.other} choose={chooseAsset}
          selectedId={flow.assetId} disabled={busy === 'create'} showPrimaryAddress={!renderPacks || !!query} />
        {flow.loading && <p className="text-zinc-400 text-sm">{t('nearBuy.loading')}</p>}
        {flow.assetsFailed && <p className="text-amber-300 text-sm">{t('nearBuy.tokensError')} <button className="underline" onClick={flow.refresh}>{t('nearBuy.retry')}</button></p>}
        {!flow.loading && !flow.assetsFailed && rows.length === 0 && <p className="text-zinc-400 text-sm">{t('nearBuy.noMatches')}</p>}
      </div>
      </>}
      {cryptoOpen && packTotal}
      {cryptoOpen && (!renderPacks || !picking) && selected && (picker.other || selected.symbol === picker.currency) && <>
        {!direct && <><label className="block text-sm text-zinc-300">{t('nearBuy.refundAddress', { chain: paymentChainName(selected.blockchain) })}<Input value={flow.refund} onChange={e => flow.setRefund(e.target.value)} disabled={!!busy} placeholder={t('nearBuy.refundPlaceholder')} className={`mt-1 ${field}`} /></label>
        <p className="text-xs text-zinc-400">{t('nearBuy.refundHint')}</p></>}
        {renderPacks ? <div className="break-all text-right text-sm tabular-nums" aria-live="polite">
          {quote ? <strong>{quote.amountInFormatted} {selected.symbol} · {paymentChainName(selected.blockchain)}</strong>
            : busy === 'quote' ? t('nearBuy.loading') : null}
        </div> : <PaymentPair editable onPayChange={changePayAmount} onReceiveChange={changeReceiveAmount} payAmount={payDraft?.text ?? quote?.amountInFormatted} paySymbol={selected.symbol} payChain={selected.blockchain} receiveAmount={quote?.estimatedTokensToReceive || amount} receiveChain={appTokens ? 'Riftn' : 'Base'} />}
        {quote && <div className="space-y-1 text-xs text-zinc-500">{!appTokens && <p>{t('nearBuy.gasReserve', { amount: (quote.gasReserveUsd || 0).toFixed(4) })}</p>}{estimate}</div>}
        {quote && <label className="flex gap-2 text-xs text-zinc-300"><input type="checkbox" checked={agreed} disabled={busy === 'create'} onChange={e => setAgreed(e.target.checked)} /><span>{t('nearBuy.acceptTerms')} <a href="/docs/terms-of-service" target="_blank" rel="noreferrer" className="underline">{t('nearBuy.terms')}</a></span></label>}
        {needsSolana && <Button variant="glass" className="w-full" disabled={connectingSolana} onClick={connectSolana}>{t(connectingSolana ? 'nearBuy.loading' : 'nearBuy.connectSolana')}</Button>}
        {renderPacks && ready && !quote && attempted.current === priceKey &&
          <button type="button" className="w-full py-2 underline" onClick={() => void flow.price()}>{t('tokenPacks.refresh', { defaultValue: 'Refresh price' })}</button>}
        {!needsSolana && (!renderPacks || !!quote) && <Button variant="glass" className="w-full" disabled={flow.loading || flow.historyFailed || !!busy || !validAmount || (!!quote && (salesPaused || !flow.refund.trim() || !agreed))} onClick={begin}>{busy ? t('nearBuy.loading') : quote && salesPaused ? t('stores.soldOutButton') : quote ? t(direct ? 'nearBuy.pay' : 'nearBuy.paymentAction') : t('nearBuy.getQuote')}</Button>}
      </>}
    </>}
    {(cryptoOpen || purchase) && flow.error && <p role="alert" className="text-sm text-red-400">{flow.error}</p>}
    {flow.history.length > 0 && <details open={renderPacks ? undefined : true} className={renderPacks ? 'pt-3 space-y-2' : 'border-t border-white/10 pt-3 space-y-2'}><summary className="cursor-pointer text-sm text-white">{t('nearBuy.history')}</summary><div className="max-h-48 overflow-y-auto space-y-1">{flow.history.map(row => <button key={row.id} onClick={() => { flow.setPurchase(row); flow.refresh(); }} className="w-full p-2 rounded-lg bg-zinc-800 text-left text-xs text-zinc-300"><span>{row.originSymbol} · {paymentChainName(row.originBlockchain || '')} · {t(`nearBuy.phase_${purchasePhase(row, flow.now)}`)}</span><span className="block text-zinc-500">{row.createdAt ? new Date(row.createdAt).toLocaleString() : row.id}</span></button>)}</div></details>}
  </section>;
}
