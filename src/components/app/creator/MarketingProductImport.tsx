import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { ensureFreshToken } from '@/lib/api/dehub/core';
import { useProductImporter, type ImportedProduct } from '@/lib/creator/marketingProductImport';

export function MarketingProductImport({ onUse }: { onUse: (product: ImportedProduct, sourceUrl: string) => void }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [url, setUrl] = useSurfaceDraft('creator.marketingProductUrl.v1', '', 'campaign');
  const importer = useProductImporter(walletAddress, ensureFreshToken);
  return <div className="mt-5">
    <label className="block text-[13px] font-medium">{t('creator.marketing.import.url')}
      <input type="url" maxLength={4096} value={url} onChange={event => setUrl(event.target.value)} placeholder="https://" data-cr-field className="mt-1.5" />
    </label>
    <div className="mt-3"><KitButton variant="quiet" disabled={!url.trim() || importer.loading} onClick={() => void importer.run(url)}>{t(importer.loading ? 'creator.marketing.import.loading' : 'creator.marketing.import.action')}</KitButton></div>
    <p className="mt-2 text-[13px] text-white/70">{t('creator.marketing.import.hint')}</p>
    {importer.issue && <p role="alert" className="mt-3 text-sm">{t(`creator.marketing.import.errors.${importer.issue}`)}</p>}
    {importer.result && <div className="mt-4" aria-live="polite">
      <p className="break-all text-[13px] text-white/70">{t('creator.marketing.import.source')}: {importer.result.finalUrl}</p>
      <p className="mt-1 text-[13px] text-white/70">{t('creator.marketing.import.review')}</p>
      {importer.result.products.map((product, index) => <article key={index} className="mt-3 rounded-xl border border-white/15 p-3">
        <h3 className="break-words font-semibold">{product.name}</h3>
        <p className="mt-1 break-words text-sm opacity-75">{product.description}</p>
        {product.brand && <p className="mt-1 text-[13px] text-white/70">{product.brand}</p>}
        <div className="mt-3"><KitButton variant="quiet" onClick={() => onUse(product, importer.result!.finalUrl)}>{t('creator.marketing.import.use')}</KitButton></div>
      </article>)}
    </div>}
  </div>;
}
