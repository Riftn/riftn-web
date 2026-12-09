/**
 * Options editor for a product: one row per option (e.g. "M / Red") with its
 * own price and stock. Empty price = the product's price, empty stock = unlimited.
 */
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import X from '@/components/ui/cut-icons/close';
import Plus from '@/components/ui/cut-icons/add';
import { MAX_LISTING_VARIANTS, newVariantId, type VariantDraft } from '@/lib/store-variants';

interface Props {
  value: VariantDraft[];
  onChange: (next: VariantDraft[]) => void;
}

export function ListingOptionsEditor({ value, onChange }: Props) {
  const { t } = useTranslation();
  const update = (id: string, patch: Partial<VariantDraft>) =>
    onChange(value.map(v => (v.id === id ? { ...v, ...patch } : v)));
  const field = 'h-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-500';

  return (
    <div>
      <Label className="text-zinc-300">{t('stores.optionsLabel', { defaultValue: 'Options (size, colour…)' })}</Label>
      <p className="mt-0.5 text-xs text-zinc-400">{t('stores.optionsHint', { defaultValue: 'Each option can have its own price and stock. Leave price empty to use the main price.' })}</p>
      {value.length > 0 && (
        <div className="mt-2 space-y-2">
          {value.map(v => (
            <div key={v.id} className="flex items-center gap-2">
              <Input
                value={v.label}
                maxLength={60}
                onChange={e => update(v.id, { label: e.target.value })}
                placeholder={t('stores.optionNamePlaceholder', { defaultValue: 'e.g. M / Red' })}
                aria-label={t('stores.optionName', { defaultValue: 'Option name' })}
                className={`${field} min-w-0 flex-[2]`}
              />
              <Input
                type="number"
                inputMode="decimal"
                value={v.price}
                onChange={e => update(v.id, { price: e.target.value })}
                placeholder={t('stores.optionPricePlaceholder', { defaultValue: 'Price' })}
                aria-label={t('stores.optionPrice', { defaultValue: 'Option price' })}
                className={`${field} min-w-0 flex-1`}
              />
              <Input
                type="number"
                inputMode="numeric"
                value={v.stock}
                onChange={e => update(v.id, { stock: e.target.value })}
                placeholder={t('stores.optionStockPlaceholder', { defaultValue: 'Stock' })}
                aria-label={t('stores.optionStock', { defaultValue: 'Option stock' })}
                className={`${field} min-w-0 flex-1`}
              />
              <button
                type="button"
                onClick={() => onChange(value.filter(x => x.id !== v.id))}
                aria-label={t('stores.removeOption', { defaultValue: 'Remove option' })}
                className="grid size-10 shrink-0 place-items-center rounded-[10px] text-zinc-400 [@media(hover:hover)]:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {value.length < MAX_LISTING_VARIANTS && (
        <button
          type="button"
          onClick={() => onChange([...value, { id: newVariantId(), label: '', price: '', stock: '' }])}
          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-dashed border-white/20 px-3 text-sm text-white [@media(hover:hover)]:hover:border-white/40"
        >
          <Plus className="size-4" />
          {t('stores.addOption', { defaultValue: 'Add option' })}
        </button>
      )}
    </div>
  );
}
