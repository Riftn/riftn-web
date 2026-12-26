import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * 3D generation paywall.
 * ======================
 * Mirrors VideoPaywallModal: pick the model, confirm the DHB cost, settle on
 * chain, and only then hand the options back so the mesh job can start. The
 * payment sequence here is deliberately identical to the video one — it carries
 * fixes that were paid for in real money (receipt status is checked, the loading
 * toast is always dismissed on an early return, and the drawer cannot be closed
 * mid-transfer).
 */
import { useEffect, useState, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { JobCostRows } from '@/components/app/credits/JobCostRows';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, ChevronDown } from "lucide-react";

import {
  MODEL3D_MODELS,
  MODEL3D_MODEL_OPTIONS,
  FACE_LIMIT_PRESETS,
  getModel3dCostUsd,
  getModel3dCostDhb,
  type Model3dModel,
  type Model3dModelKey,
  type TextureQuality,
} from '@/constants/model3d-models.constants';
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

export interface Model3dGenerationOptions {
  textureQuality?: TextureQuality;
  pbr?: boolean;
  faceLimit?: number;
  quad?: boolean;
  seed?: number;
  exportFormat?: 'glb' | 'usdz' | 'fbx' | 'obj' | 'stl';
}

interface Model3dPaywallModalProps {
  /** What was asked for, shown beside the price when Tokens run short. */
  prompt?: string;
  picture?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: Model3dModel;
  selectedModelKey: Model3dModelKey;
  onModelChange: (key: Model3dModelKey) => void;
  /** Receives the options and the hash of the transfer that paid for this run. */
  onConfirm: (options: Model3dGenerationOptions | undefined, txHash: string) => void;
  isGenerating?: boolean;
  /** True when a reference image is attached, so image-only models stay pickable. */
  hasReference?: boolean;
}

export function Model3dPaywallModal({
  open,
  onOpenChange,
  model,
  selectedModelKey,
  onModelChange,
  onConfirm,
  isGenerating = false,
  hasReference = false,
  prompt,
  picture,
}: Model3dPaywallModalProps) {
  const { t: _copy } = _useCopy();
  const [dhbPrice, setDhbPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const [textureQuality, setTextureQuality] = useState<TextureQuality>('standard');
  const [faceLimit, setFaceLimit] = useState<number>(30_000);
  const [quad, setQuad] = useState(false);
  const [seed, setSeed] = useSurfaceDraft("components/app/model3d/Model3dPaywallModal.tsx:seed", '');
  const [exportFormat, setExportFormat] = useState<'glb' | 'usdz' | 'fbx' | 'obj' | 'stl'>('glb');

  const { walletAddress } = useAuth();
  // What the wallet actually holds on the two chains the treasury accepts —
  // the only balance there is now. The job is paid for by a transfer signed
  // here and verified on chain by generate-3d.
  const { walletDhb, inAppDhb, isLoading: isWalletLoading } = useSpendableDhb();
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Reset the options whenever the model changes; they are not all portable
  // between families and a stale face limit on a model that ignores it is just
  // a confusing control.
  useEffect(() => {
    setTextureQuality('standard');
    setFaceLimit(30_000);
    setQuad(false);
    setSeed.initialize('');
    setExportFormat('glb');
  }, [selectedModelKey, setSeed]);

  useEffect(() => {
    if (open) void fetchDhbPrice();
  }, [open]);

  const fetchDhbPrice = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.functions.invoke('get-dhb-price');
      if (fetchError) throw fetchError;
      const price = data?.prices?.DHB;
      if (!price) throw new Error('Failed to get DHB price');
      setDhbPrice(price);
    } catch (err) {
      console.error('Error fetching DHB price:', err);
      setError(t('tokenPaywall.priceFetchFailed'));
      setDhbPrice(0.001);
    } finally {
      setLoading(false);
    }
  };

  const textured = textureQuality !== 'none';
  // Priced on the exact texture quality, so the Total moves when the toggle
  // does and the charge always matches the number on screen.
  const costUsd = getModel3dCostUsd(model, textureQuality);
  // Priced by the server, not from the constants. The wallet transfers exactly
  // this number and generate-3d checks the transfer against its own quote, so
  // a client price that drifted would fail at the chain rather than look wrong.
  const { priceDhb: costDhb, isLoading: isQuoting, error: quoteError } = useJobQuote(
    { kind: 'model3d', modelId: selectedModelKey, quality: textureQuality },
    open,
  );
  // Offering a payment someone cannot make would only fail at the signature,
  // so a wallet short of the price is sent to buy instead.
  const needsTokens = !isWalletLoading && costDhb > 0 && walletDhb < costDhb;
  const [coinPayOpen, setCoinPayOpen] = useState(false);
  const topUp = useTopUpAndCreate({ open, short: needsTokens, cost: costDhb, held: inAppDhb });

  const formatDhb = (amount: number) => {
    if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2)}M`;
    if (amount >= 1000) return `${(amount / 1000).toFixed(1)}K`;
    return amount.toFixed(0);
  };

  const buildOptions = (): Model3dGenerationOptions => {
    const options: Model3dGenerationOptions = {};
    if (model.supportsTexture) options.textureQuality = textureQuality;
    if (model.supportsPbr) options.pbr = textured;
    if (model.supportsFaceLimit) options.faceLimit = faceLimit;
    if (model.supportsQuad && quad) options.quad = true;
    if (model.supportsSeed && seed.trim()) {
      const parsed = Number.parseInt(seed.trim(), 10);
      if (Number.isFinite(parsed)) options.seed = parsed;
    }
    if (model.exportFormats?.length) options.exportFormat = exportFormat;
    return options;
  };

  const handlePayAndGenerate = async (funded = false) => {
    if (costDhb <= 0) return;
    setIsPaying(true);
    try {
      const options = buildOptions();

      if (needsTokens && !funded) {
        toast.dismiss('model3d-gen-payment');
        setCoinPayOpen(true);
        setIsPaying(false);
        return;
      }

      toast.loading(t('tokenPaywall.paying', { amount: formatDhb(costDhb) }), { id: 'model3d-gen-payment' });
      const txHash = await payForJob(costDhb);

      toast.dismiss('model3d-gen-payment');
      onConfirm(options, txHash);
    } catch (err: unknown) {
      console.error('[Model3dPaywall] Generation setup failed:', err);
      toast.dismiss('model3d-gen-payment');
      toast.error(err instanceof Error ? err.message : _copy("copy.91d7353c7fd3", { defaultValue: "Could not start the generation." }));
    } finally {
      setIsPaying(false);
    }
  };

  return (
    // Locked while paying: dismissing mid-transfer only unmounts the UI, it
    // cannot recall the on-chain transfer, and the generation would be lost with
    // the money already gone.
    <>
    <Drawer
      open={open && !topUp}
      onOpenChange={(next) => {
        if (!next && isPaying) return;
        onOpenChange(next);
      }}
    >
      <DrawerContent column glass hideHandle={false} className="max-h-[85dvh]">
        <DrawerHeader className="text-left pb-2">
          <DrawerTitle className="flex items-center gap-2 text-white">
            {_copy("copy.7163983bca7f", { defaultValue: "Generate 3D model" })}</DrawerTitle>
          <DrawerDescription className="sr-only">{_copy("copy.a16541cb1ea8", { defaultValue: "Select a model and confirm payment" })}</DrawerDescription>
        </DrawerHeader>

        <ScrollArea className="flex-1 overflow-y-auto px-4">
          <div className="space-y-3 pb-4">
            {/* Model selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setModelSelectorOpen(!modelSelectorOpen)}
                className="w-full bg-zinc-800/50 hover:bg-zinc-800 transition-colors rounded-xl p-3 text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="font-medium text-white text-sm">{model.name}</p>
                      <p className="text-xs text-zinc-500">{model.description}</p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-400 transition-transform ${modelSelectorOpen ? 'rotate-180' : ''}`}
                  />
                </div>
              </button>

              {modelSelectorOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-zinc-800 border border-zinc-700 rounded-xl overflow-hidden z-10 max-h-52 overflow-y-auto">
                  {MODEL3D_MODEL_OPTIONS.map((option) => {
                    const optionModel = MODEL3D_MODELS[option.id as Model3dModelKey];
                    const optionCostDhb = dhbPrice ? getModel3dCostDhb(optionModel, dhbPrice) : 0;
                    // An image-only model with nothing attached would fail after
                    // payment, so it is unselectable rather than merely warned about.
                    const needsImage = !optionModel.supports.includes('text-to-3d');
                    const unavailable = needsImage && !hasReference;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={unavailable}
                        onClick={() => {
                          onModelChange(option.id as Model3dModelKey);
                          setModelSelectorOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors ${
                          unavailable
                            ? 'opacity-40 cursor-not-allowed'
                            : 'hover:bg-zinc-700'
                        } ${selectedModelKey === option.id ? 'bg-zinc-700/50' : ''}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div>
                            <p className="font-medium text-white text-xs">{option.name}</p>
                            <p className="text-[10px] text-zinc-500">
                              {unavailable ? _copy("copy.a074b23fd5f3", { defaultValue: "Needs an attached image" }) : option.description}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-medium text-white">
                            ${getModel3dCostUsd(optionModel).toFixed(2)}
                          </p>
                          <p className="text-[10px] text-zinc-500">{formatDhb(optionCostDhb)} <DhbCoin label={t('buyCoins.tokensUnit')} /></p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Texture quality */}
            {model.supportsTexture && (
              <div className="py-1">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm text-zinc-400">{_copy("copy.e28411a3404d", { defaultValue: "Texture" })}</span>
                    {textured && (
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        {_copy("copy.95f9beb1ff4c", { defaultValue: "${{value1}} untextured · ", value1: getModel3dCostUsd(model, 'none').toFixed(2) })}
                        {_copy("copy.8047751a8b35", { defaultValue: "${{value1}} standard · ", value1: getModel3dCostUsd(model, 'standard').toFixed(2) })}
                        {`$${getModel3dCostUsd(model, 'HD').toFixed(2)} HD`}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    {(['none', 'standard', 'HD'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setTextureQuality(q)}
                        aria-pressed={textureQuality === q}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                          textureQuality === q
                            ? 'bg-white/20 text-white border border-white/40'
                            : 'bg-zinc-700/50 text-zinc-400 border border-zinc-600/30 hover:bg-zinc-700'
                        }`}
                      >
                        {q === 'none' ? _copy("copy.dc937b598926", { defaultValue: "None" }) : q === 'standard' ? _copy("copy.ef6691545d2c", { defaultValue: "Standard" }) : 'HD'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Polygon budget */}
            {model.supportsFaceLimit && (
              <div className="space-y-2 py-1">
                <span className="text-sm text-zinc-400">{_copy("copy.fb5f27d5457c", { defaultValue: "Detail" })}</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FACE_LIMIT_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setFaceLimit(preset.value)}
                      aria-pressed={faceLimit === preset.value}
                      className={`rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        faceLimit === preset.value
                          ? 'bg-white/20 border border-white/40'
                          : 'bg-zinc-700/40 border border-zinc-600/30 hover:bg-zinc-700'
                      }`}
                    >
                      <p className="text-xs font-medium text-white">{preset.label}</p>
                      <p className="text-[10px] text-zinc-500">{preset.detail}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quad topology */}
            {model.supportsQuad && (
              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                <div>
                  <p className="text-sm text-zinc-300 font-medium">{_copy("copy.ce8af5da9897", { defaultValue: "Quad topology" })}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">{_copy("copy.866238e68fdd", { defaultValue: "Cleaner edge loops for editing in Blender or Maya" })}</p>
                </div>
                <input
                  type="checkbox"
                  checked={quad}
                  onChange={(e) => setQuad(e.target.checked)}
                  className="h-4 w-4 accent-white"
                />
              </label>
            )}

            {/* Export format */}
            {model.exportFormats && model.exportFormats.length > 0 && (
              <div className="py-1">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm text-zinc-400">{_copy("copy.2f343666aaa8", { defaultValue: "Format" })}</span>
                    {exportFormat !== 'glb' && (
                      <p className="text-[10px] text-amber-400/80 mt-0.5">{_copy("copy.5d20f0147a48", { defaultValue: "Only GLB previews in the browser, others download only" })}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-end">
                    {model.exportFormats.map((format) => (
                      <button
                        key={format}
                        type="button"
                        onClick={() => setExportFormat(format as typeof exportFormat)}
                        aria-pressed={exportFormat === format}
                        className={`px-2 py-1 text-xs font-medium rounded-lg uppercase transition-colors ${
                          exportFormat === format
                            ? 'bg-white/20 text-white border border-white/40'
                            : 'bg-zinc-700/50 text-zinc-400 border border-zinc-600/30 hover:bg-zinc-700'
                        }`}
                      >
                        {format}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Seed */}
            {model.supportsSeed && (
              <div className="py-1">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm text-zinc-300 font-medium">
                      {_copy("copy.0802bcab258d", { defaultValue: "Seed " })}<span className="text-zinc-600 text-xs font-normal">{_copy("copy.0059798b7f70", { defaultValue: "(optional)" })}</span>
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">{_copy("copy.a4b4492eeb15", { defaultValue: "Same seed and prompt, same model" })}</p>
                  </div>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    placeholder={_copy("copy.67bc484430fe", { defaultValue: "Random" })}
                    className="w-24 bg-zinc-900/60 border border-zinc-700/50 rounded-lg px-2 py-1.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>
            )}

            {model.tips && model.tips.length > 0 && (
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {model.tips.map((tip) => (
                  <span key={tip} className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 px-3 py-1.5 text-[11px] leading-snug text-zinc-300">{tip}</span>
                ))}
              </div>
            )}

            <JobCostRows
              cost={formatDhb(costDhb)}
              usd={costUsd.toFixed(2)}
              detail={model.typicalDuration}
              held={formatDhb(walletDhb)}
              missing={needsTokens ? formatDhb(costDhb - walletDhb) : null}
              pricing={loading || isQuoting}
              reading={isWalletLoading}
              error={quoteError || error}
            />
          </div>
        </ScrollArea>

        <div className="flex gap-3 p-4 pt-2 border-t border-white/5">
          <Button
            variant="outline"
            className="flex-1 bg-zinc-800 border-zinc-700 text-white hover:bg-zinc-700 h-10"
            onClick={() => onOpenChange(false)}
            disabled={isGenerating || isPaying}
          >{_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })}</Button>
          <Button
            variant="glass"
            className="flex-1 font-medium h-10"
            onClick={() => handlePayAndGenerate()}
            disabled={loading || isQuoting || isWalletLoading || isGenerating || isPaying}
          >
            {isPaying ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />{_copy("copy.6f1c75a574dc", { defaultValue: "Paying..." })}</>
            ) : isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />{_copy("copy.49286f33b674", { defaultValue: "Generating..." })}</>
            ) : needsTokens ? (
              t('coinPay.open', { defaultValue: 'Pay with another coin' })
            ) : (
              _copy("copy.49e49bb4401e", { defaultValue: "Generate" })
            )}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
      {topUp && (
        <Suspense fallback={null}>
          <TopUpAndCreate
            open={topUp}
            onClose={() => onOpenChange(false)}
            cost={costDhb}
            held={inAppDhb}
            busy={isPaying}
            onFunded={() => void handlePayAndGenerate(true)}
            job={{
              kind: 'image',
              name: model.name,
              prompt,
              picture,
              // An image-only model with nothing attached would fail after payment.
              models: MODEL3D_MODEL_OPTIONS.filter(option => option.id !== selectedModelKey && (hasReference || option.supports.includes('text-to-3d')))
                .map(option => ({ id: option.id, name: option.name, note: option.description, tokens: Math.ceil(getModel3dCostUsd(option, textureQuality) / DHB_USD_PEG) })),
              onModel: id => onModelChange(id as Model3dModelKey),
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
            onFunded={() => { setCoinPayOpen(false); void handlePayAndGenerate(true); }}
          />
        </Suspense>
      )}
    </>
  );
}
