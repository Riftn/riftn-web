import { useTranslation as _useCopy } from 'react-i18next';
import { useDraftState } from '@/hooks/use-draft-state';
import { tokenLabel } from '@/lib/token-label';
import { useTranslation } from 'react-i18next';
import { Loader2, Star } from "lucide-react";

import Plus from "@/components/ui/cut-icons/add";
import X from "@/components/ui/cut-icons/close";

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useCreatePlan } from '@/hooks/use-subscriptions';
import { BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import {
  DHB_PRELISTING_USD,
  dhbForUsd,
  formatDhbPayment,
  subscriptionPaymentToken,
} from '@/lib/subscription-pricing';
import dehubCoin from '@/assets/dehub-coin.png';

interface CreatePlanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}

/**
 * Durations are whole months, and **lifetime is 0**.
 *
 * The server refuses anything outside 0 to 12.
 * The `tier` alongside is only a label; the API keys plans by duration.
 */
const DURATION_PRESETS = [
  { labelKey: 'subscriptions.preset1Month', months: 1, tier: 1 },
  { labelKey: 'subscriptions.preset3Months', months: 3, tier: 2 },
  { labelKey: 'subscriptions.preset6Months', months: 6, tier: 3 },
  { labelKey: 'subscriptions.preset1Year', months: 12, tier: 4 },
  { labelKey: 'subscriptions.presetLifetime', months: 0, tier: 5 },
];

/** Every plan is stored in dollars under this entry and paid in Tokens. */
const PLAN_TOKEN = subscriptionPaymentToken(BASE_CHAIN_ID);

export function CreatePlanModal({ open, onOpenChange, onCreated }: CreatePlanModalProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [name, setName] = useDraftState(`form:src/components/app/subscriptions/CreatePlanModal.tsx:name:${'new'}`, '');
  const [description, setDescription] = useDraftState(`form:src/components/app/subscriptions/CreatePlanModal.tsx:description:${'new'}`, '');
  const [price, setPrice] = useDraftState(`form:src/components/app/subscriptions/CreatePlanModal.tsx:price:${'new'}`, '');
  const [duration, setDuration] = useDraftState(`form:src/components/app/subscriptions/CreatePlanModal.tsx:duration:${'new'}`, 1);
  const [tier, setTier] = useDraftState(`form:src/components/app/subscriptions/CreatePlanModal.tsx:tier:${'new'}`, 1);
  const [benefits, setBenefits] = useDraftState<string[]>(`form:src/components/app/subscriptions/CreatePlanModal.tsx:benefits:${'new'}`, ['']);

  const createPlanMutation = useCreatePlan();
  const numericPrice = Number(price);
  const dhbEstimate = dhbForUsd(numericPrice, DHB_PRELISTING_USD);

  const handleAddBenefit = () => {
    setBenefits([...benefits, '']);
  };

  const handleRemoveBenefit = (index: number) => {
    setBenefits(benefits.filter((_, i) => i !== index));
  };

  const handleBenefitChange = (index: number, value: string) => {
    const updated = [...benefits];
    updated[index] = value;
    setBenefits(updated);
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;
    if (!price || parseFloat(price) <= 0) return;
    if (!PLAN_TOKEN) return;

    const filteredBenefits = benefits.filter(b => b.trim());

    try {
      await createPlanMutation.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        duration,
        tier,
        benefits: filteredBenefits.length > 0 ? filteredBenefits : undefined,
        chains: [
          {
            chainId: BASE_CHAIN_ID,
            token: PLAN_TOKEN.address,
            price: parseFloat(price),
            currency: PLAN_TOKEN.symbol,
            decimals: PLAN_TOKEN.decimals,
          },
        ],
      });

      // Reset form and clear draft
      setName.clear(); setDescription.clear(); setPrice.clear(); setBenefits.clear(); setDuration.clear(); setTier.clear();
      setName.complete(name, '');
      setDescription.complete(description, '');
      setPrice.complete(price, '');
      setDuration(1);
      setTier(1);
      setBenefits(['']);
      onCreated?.();
      onOpenChange(false);
    } catch (err) {
      console.error('[CreatePlanModal] Plan creation failed:', err);
    }
  };

  const isValid = name.trim() && price && parseFloat(price) > 0;
  const busy = createPlanMutation.isPending;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        glass
        hideHandle
        column
        className="text-white h-[85dvh] max-h-[85dvh] overflow-hidden flex flex-col px-4 pb-6"
      >
        <DrawerHeader className="relative pb-4 border-b border-white/10 shrink-0 px-0 text-left">
          <div className="flex items-center justify-between gap-2">
            <DrawerTitle className="flex items-center gap-2 text-xl text-white">
              <Star className="w-5 h-5 text-white" />
              {t('subscriptions.createPlanTitle')}
            </DrawerTitle>
            {/* Drawer has no built-in close affordance the way Dialog did, and the
                scrim alone is not discoverable enough for a form this long. */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => onOpenChange(false)}
                aria-label={t('subscriptions.close')}
                className="p-2 -mr-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </DrawerHeader>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pt-4">
          {/* Plan Name */}
          <div>
            <label className="text-sm text-zinc-400 mb-1.5 block">{t('subscriptions.planName')}</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('subscriptions.planNamePlaceholder')}
              className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-sm text-zinc-400 mb-1.5 block">{t('subscriptions.descriptionOptional')}</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('subscriptions.descriptionPlaceholder')}
              rows={3}
              className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500 resize-none"
            />
          </div>

          {/* Price */}
          <div>
            <label className="text-sm text-zinc-400 mb-1.5 block">
              {t('subscriptions.price')}{_copy("copy.9c9784982542", { defaultValue: " (USD)" })}</label>
            <div className="relative">
              <Input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                min="0"
                step="0.01"
                className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500 pr-40"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs text-zinc-400 pointer-events-none">
                <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
                <span>{price ? formatDhbPayment(dhbEstimate) : null}</span>
              </div>
            </div>
            <p className="text-xs text-zinc-500 mt-1.5">
              {t('subscriptions.creatorEarnsDirect')}
            </p>
          </div>

          {/* Duration */}
          <div>
            <label className="text-sm text-zinc-400 mb-1.5 block">{t('subscriptions.duration')}</label>
            <div className="grid grid-cols-3 gap-2">
              {DURATION_PRESETS.map((preset) => (
                <button
                  aria-pressed={duration === preset.months}
                  key={preset.months}
                  onClick={() => { setDuration(preset.months); setTier(preset.tier); }}
                  className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                    duration === preset.months
                      ? 'border-white bg-white text-black'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10'
                  } border`}
                >
                  {t(preset.labelKey)}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-500 mt-1.5">
              {t('subscriptions.onePlanPerDuration')}
            </p>
          </div>

          {/* Benefits */}
          <div>
            <label className="text-sm text-zinc-400 mb-1.5 block">{t('subscriptions.benefitsOptional')}</label>
            <div className="space-y-2">
              {benefits.map((benefit, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    value={benefit}
                    onChange={(e) => handleBenefitChange(index, e.target.value)}
                    placeholder={t('subscriptions.benefitN', { number: index + 1 })}
                    className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500 flex-1"
                  />
                  {benefits.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveBenefit(index)}
                      className="text-zinc-400 hover:text-white shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAddBenefit}
                className="text-zinc-400 hover:text-white gap-1"
              >
                <Plus className="w-4 h-4" />
                {t('subscriptions.addBenefit')}
              </Button>
            </div>
          </div>

          {/* Submit */}
          <Button onClick={handleSubmit} disabled={!isValid || busy} className="w-full">
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('subscriptions.creating')}
              </>
            ) : (
              t('subscriptions.createAndPublish')
            )}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
