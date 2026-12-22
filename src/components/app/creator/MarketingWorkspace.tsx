import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import type { GenerationDraft } from '@/lib/editor/generationDraft';
import { EMPTY_MARKETING_BRIEF, MARKETING_FIELDS, MARKETING_FORMATS, marketingFieldLimit, marketingGenerationDraft, normalizeMarketingBrief, type MarketingBrief, type MarketingField } from '@/lib/creator/marketingBrief';
import { MarketingProductImport } from './MarketingProductImport';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { CampaignPlanPanel } from './CampaignPlanPanel';

/** Only the product and its facts are needed; the rest folds away. */
const OPTIONAL: MarketingField[] = MARKETING_FIELDS.filter((field) => field !== 'product' && field !== 'description');

export function MarketingWorkspace({ onPrepare }: { onPrepare: (draft: GenerationDraft) => void }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useSurfaceDraft<MarketingBrief>('creator.marketingBrief.v1', EMPTY_MARKETING_BRIEF, 'campaign');
  const [preview, setPreview] = useState(false);
  const brief = normalizeMarketingBrief(saved);
  // Read once: clearing the last optional field must not fold the form mid-typing.
  const [startOpen] = useState(() => OPTIONAL.some((field) => brief[field].trim()));
  const ready = Boolean(brief.product.trim() && brief.description.trim());
  const update = (field: MarketingField, value: string) => { setSaved({ ...brief, [field]: value }); setPreview(false); };
  const input = (field: MarketingField) => <label key={field} className="block">
    <span className="mb-1.5 block text-[13px] font-medium text-white">{t(`creator.marketing.fields.${field}`)}</span>
    <textarea data-cr-field value={brief[field]} rows={OPTIONAL.includes(field) ? 2 : 3} maxLength={marketingFieldLimit(field)} required={field === 'product' || field === 'description'}
      onChange={(event) => update(field, event.target.value)} />
  </label>;
  return (
    <section data-creator-marketing className="scroll-mt-28">
      <h2 data-cr-heading>{t('creator.marketing.title')}</h2>
      <p className="mt-1 text-[13px] text-white/70">{t('creator.marketing.intro')}</p>
      <p className="mt-1 text-[13px] text-white/70">{t('creator.marketing.saved')}</p>
      <MarketingProductImport onUse={(product, sourceUrl) => { setSaved(normalizeMarketingBrief({ ...brief, product: product.name, description: product.description, brand: product.brand || brief.brand, sourceUrl })); setPreview(false); }} />
      {brief.sourceUrl && <p className="mt-3 break-all text-[13px] text-white/70">{t('creator.marketing.import.source')}: {brief.sourceUrl}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{(['product', 'description'] as const).map(input)}</div>
      <details data-cr-more className="mt-4" open={startOpen}>
        <summary>{t('features.promptDetails')}</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{OPTIONAL.map(input)}</div>
      </details>
      <div className="mt-4 flex flex-wrap gap-3">
        <KitButton disabled={!ready} onClick={() => setPreview(true)}>{t('creator.marketing.preview')}</KitButton>
        <KitButton variant="quiet" onClick={() => { setSaved(EMPTY_MARKETING_BRIEF); setSaved.clear(); setPreview(false); }}>{t('creator.marketing.clear')}</KitButton>
      </div>
      {!ready && <p className="mt-3 text-[13px] text-white/70">{t('creator.marketing.required')}</p>}
      {preview && ready && <div className="mt-5" aria-live="polite">
        <h3 className="font-semibold">{t('creator.marketing.variants')}</h3>
        <p className="mt-1 text-[13px] text-white/70">{t('creator.marketing.reviewHint')}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MARKETING_FORMATS.map((format) => <article key={format.id} className="min-w-0 rounded-2xl border border-white/15 p-4">
            <h4 className="font-semibold">{t(`creator.marketing.formats.${format.id}`)}</h4>
            <p className="text-[13px] text-white/70">{format.aspect}</p>
            <p className="mt-3 break-words text-sm font-medium">{brief.headline.trim() || brief.product.trim()}</p>
            {brief.benefit.trim() && <p className="mt-1 break-words text-[13px] text-white/70">{brief.benefit.trim()}</p>}
            {brief.cta.trim() && <p className="mt-2 break-words text-xs font-semibold">{brief.cta.trim()}</p>}
            <div className="mt-4"><KitButton variant="quiet" onClick={() => { const draft = marketingGenerationDraft(brief, format.id); if (draft) onPrepare(draft); }}>{t('creator.marketing.open')}</KitButton></div>
          </article>)}
        </div>
      </div>}
      <CampaignPlanPanel brief={brief} onPrepare={onPrepare} />
    </section>
  );
}
