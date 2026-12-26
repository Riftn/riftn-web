import { useTranslation as _useCopy } from 'react-i18next';
import { useState, useEffect, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { JobCostRows } from '@/components/app/credits/JobCostRows';
import { Button } from '@/components/ui/button';
import { Loader2, ChevronDown } from 'lucide-react';
import { AiToolModel, AiToolCategory, getToolCostUsd, getToolCostDhb, getToolsByCategory, CATEGORY_LABELS } from '@/constants/ai-tools.constants';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useJobQuote, DHB_USD_PEG } from '@/hooks/use-ai-quote';
import { payForJob, useSpendableDhb } from '@/lib/ai-payment';
import { useTopUpAndCreate } from '@/components/app/credits/top-up';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

// Opens when Create is pressed without enough DHB: pay the same amount in another coin.
const PayWithCoinSheet = lazy(() => import('@/components/app/credits/PayWithCoinSheet'));
const TopUpAndCreate = lazy(() => import('@/components/app/credits/TopUpAndCreate'));

interface AiToolPaywallModalProps {
  /** What was asked for, shown beside the price when Tokens run short. */
  prompt?: string;
  picture?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: AiToolModel;
  selectedModelId: string;
  onModelChange: (modelId: string) => void;
  /** Receives the hash of the transfer that paid for this run. */
  onConfirm: (txHash: string) => void;
  isProcessing?: boolean;
  category: AiToolCategory;
}

export function AiToolPaywallModal({
  open,
  onOpenChange,
  model,
  selectedModelId,
  onModelChange,
  onConfirm,
  isProcessing = false,
  category,
  prompt,
  picture,
}: AiToolPaywallModalProps) {
  const { t: _copy } = _useCopy();
  const [dhbPrice, setDhbPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const { walletAddress } = useAuth();
  // What the wallet actually holds on the two chains the treasury accepts —
  // the only balance there is now. The run is paid for by a transfer signed
  // here and verified on chain by fal-ai-tools.
  const { walletDhb, inAppDhb, isLoading: isWalletLoading } = useSpendableDhb();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const categoryInfo = CATEGORY_LABELS[category];
  const categoryModels = getToolsByCategory(category);

  useEffect(() => {
    if (open) fetchDhbPrice();
  }, [open]);

  const fetchDhbPrice = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.functions.invoke('get-dhb-price');
      if (fetchError) throw fetchError;
      const price = data?.prices?.DHB;
      if (price) setDhbPrice(price);
      else throw new Error('Failed to get DHB price');
    } catch (err) {
      console.error('Error fetching DHB price:', err);
      setError(t('tokenPaywall.priceFetchFailed'));
      setDhbPrice(0.001);
    } finally {
      setLoading(false);
    }
  };

  const costUsd = getToolCostUsd(model);
  // Priced by the server, not from the constants. The wallet transfers exactly
  // this number and fal-ai-tools checks the transfer against its own quote, so
  // a client price that drifted would fail at the chain rather than look wrong.
  const { priceDhb: costDhb, isLoading: isQuoting, error: quoteError } = useJobQuote(
    { kind: 'tool', modelId: selectedModelId },
    open,
  );
  // Offering a payment someone cannot make would only fail at the signature,
  // so a wallet short of the price is sent to buy instead.
  const needsTokens = !isWalletLoading && costDhb > 0 && walletDhb < costDhb;
  const [coinPayOpen, setCoinPayOpen] = useState(false);
  const topUp = useTopUpAndCreate({ open, short: needsTokens, cost: costDhb, held: inAppDhb });

  const formatDhb = (amount: number) => {
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(2)}M`;
    if (amount >= 1000) return `${(amount / 1000).toFixed(1)}K`;
    return amount.toFixed(0);
  };

  const handlePayAndExecute = async (funded = false) => {
    if (costDhb <= 0) return;
    setIsPaying(true);
    try {
      if (needsTokens && !funded) {
        toast.dismiss('ai-tool-payment');
        setCoinPayOpen(true);
        setIsPaying(false);
        return;
      }

      toast.loading(t('tokenPaywall.paying', { amount: formatDhb(costDhb) }), { id: 'ai-tool-payment' });
      const txHash = await payForJob(costDhb);

      toast.dismiss('ai-tool-payment');
      onConfirm(txHash);
    } catch (err: unknown) {
      console.error('[AiToolPaywall] Tool setup failed:', err);
      toast.dismiss('ai-tool-payment');
      toast.error(err instanceof Error ? err.message : _copy("copy.d701b3a4c2eb", { defaultValue: "Could not start the tool." }));
    } finally {
      setIsPaying(false);
    }
  };

  return (
    // Locked shut while a transfer is in flight: it cannot be recalled once
    // signed, and a modal that unmounts mid-payment takes the hash with it.
    <>
    <Dialog open={open && !topUp} onOpenChange={(next) => { if (!isPaying) onOpenChange(next); }}>
      <DialogContent className="bg-black/60 backdrop-blur-[24px] border border-white/10 shadow-2xl max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white">
            {categoryInfo.label}
          </DialogTitle>
          <DialogDescription className="sr-only">{_copy("copy.a16541cb1ea8", { defaultValue: "Select a model and confirm payment" })}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Model Selector */}
          {categoryModels.length > 1 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setModelSelectorOpen(!modelSelectorOpen)}
                className="w-full bg-zinc-800/50 hover:bg-zinc-800 transition-colors rounded-xl p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="font-medium text-white">{model.name}</p>
                      <p className="text-sm text-zinc-500">{model.description}</p>
                    </div>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-zinc-400 transition-transform ${modelSelectorOpen ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {modelSelectorOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-zinc-800 border border-zinc-700 rounded-xl overflow-hidden z-10 max-h-64 overflow-y-auto">
                  {categoryModels.map((option) => {
                    const optionCostUsd = getToolCostUsd(option);
                    const optionCostDhb = dhbPrice ? getToolCostDhb(option, dhbPrice) : 0;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          onModelChange(option.id);
                          setModelSelectorOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-700 transition-colors ${
                          selectedModelId === option.id ? 'bg-zinc-700/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div>
                            <p className="font-medium text-white text-sm">{option.name}</p>
                            <p className="text-xs text-zinc-500">{option.description}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-medium text-white">${optionCostUsd.toFixed(2)}</p>
                          <p className="text-xs text-zinc-500">{formatDhb(optionCostDhb)} <DhbCoin label={t('buyCoins.tokensUnit')} /></p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Single model display */}
          {categoryModels.length === 1 && (
            <div className="bg-zinc-800/50 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div>
                  <p className="font-medium text-white">{model.name}</p>
                  <p className="text-sm text-zinc-500">{model.description}</p>
                </div>
              </div>
            </div>
          )}

          <JobCostRows
            cost={formatDhb(costDhb)}
            usd={costUsd.toFixed(costUsd < 0.1 ? 3 : 2)}
            held={formatDhb(walletDhb)}
            missing={needsTokens ? formatDhb(costDhb - walletDhb) : null}
            pricing={loading || isQuoting}
            reading={isWalletLoading}
            error={quoteError || error}
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1 bg-zinc-800 border-zinc-700 text-white hover:bg-zinc-700"
            onClick={() => onOpenChange(false)}
            disabled={isProcessing}
          >{_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}</Button>
          <Button
            variant="glass"
            className="flex-1 font-medium"
            onClick={() => handlePayAndExecute()}
            disabled={loading || isQuoting || isWalletLoading || isProcessing || isPaying}
          >
            {isPaying ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />{_copy("copy.6f1c75a574dc", { defaultValue: "Paying..." })}</>
            ) : isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />{_copy("copy.f40a853e58a1", { defaultValue: "Processing..." })}</>
            ) : needsTokens ? (
              t('coinPay.open', { defaultValue: 'Pay with another coin' })
            ) : (
              _copy("copy.f47bd0deae98", { defaultValue: "Confirm & pay" })
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
      {topUp && (
        <Suspense fallback={null}>
          <TopUpAndCreate
            open={topUp}
            onClose={() => onOpenChange(false)}
            cost={costDhb}
            held={inAppDhb}
            busy={isPaying}
            onFunded={() => void handlePayAndExecute(true)}
            job={{
              kind: 'image',
              name: model.name,
              prompt,
              picture,
              models: categoryModels.filter(option => option.id !== selectedModelId).map(option => ({
                id: option.id, name: option.name, note: option.description,
                tokens: Math.ceil(getToolCostUsd(option) / DHB_USD_PEG),
              })),
              onModel: onModelChange,
            }}
          />
        </Suspense>
      )}
      {coinPayOpen && (
        <Suspense fallback={null}>
          <PayWithCoinSheet
            open={coinPayOpen}
            onOpenChange={setCoinPayOpen}
            costDhb={costDhb}
            walletDhb={walletDhb}
            onFunded={() => { setCoinPayOpen(false); void handlePayAndExecute(true); }}
          />
        </Suspense>
      )}
    </>
  );
}
