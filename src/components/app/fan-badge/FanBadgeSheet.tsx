/**
 * Pick a fan badge (Requests c82c50aa): club colours, jersey pattern and the
 * country flag for the chest. Anyone can try the look; only RIFT stakers can
 * save it (the server checks too). Opened from the Money tab of the menu, the
 * Staking page and the owner's Badge Museum.
 *
 * @module components/app/fan-badge/FanBadgeSheet
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { saveFanBadge, useMyFanBadge, type FanBadgeDemo } from '@/hooks/use-fan-badge';
import {
  DEFAULT_FAN_BADGE, FAN_COLOUR_KEYS, FAN_COLOURS, FAN_COUNTRY_KEYS, FAN_PATTERNS, fanCountryName,
  type FanBadge, type FanColour,
} from '@/lib/fan-badge';
import { cn } from '@/lib/utils';
import { FanBadgeArt, FlagArt } from './FanBadgeArt';

interface FanBadgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** State gallery: fixed state, nothing is sent. */
  demo?: FanBadgeDemo;
}

export function FanBadgeSheet({ open, onOpenChange, demo }: FanBadgeSheetProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { address, state } = useMyFanBadge(demo);
  const [draft, setDraft] = useState<FanBadge>(state?.badge ?? DEFAULT_FAN_BADGE);
  const [saving, setSaving] = useState<'save' | 'remove' | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  // Open on what they saved last.
  useEffect(() => {
    if (open) {
      setDraft(state?.badge ?? DEFAULT_FAN_BADGE);
      setDone(false);
      setError(false);
    }
  }, [open, state?.badge]);

  const staker = !!state?.staker;
  const saved = state?.badge ?? null;
  const unchanged = !!saved && JSON.stringify(saved) === JSON.stringify(draft);
  const pick = (patch: Partial<FanBadge>) => { setDraft((d) => ({ ...d, ...patch })); setDone(false); };

  const run = async (kind: 'save' | 'remove') => {
    if (!address || saving) return;
    setSaving(kind);
    setError(false);
    try {
      if (!demo) await saveFanBadge(address, kind === 'save' ? draft : null);
      setDone(kind === 'save');
      if (kind === 'remove') setDraft(DEFAULT_FAN_BADGE);
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  const swatches = (field: 'primary' | 'secondary', label: string) => (
    <section className="mt-5">
      <h3 className="mb-2 text-[13px] font-semibold text-white">{label}</h3>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-7 gap-1">
        {FAN_COLOUR_KEYS.map((key: FanColour) => {
          const on = draft[field] === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={t(`fanBadge.colour.${key}`, key)}
              data-fan-swatch={key}
              onClick={() => pick({ [field]: key })}
              className="grid h-11 place-items-center rounded-lg transition-transform active:scale-[0.97]"
            >
              <span
                className={cn('grid h-8 w-8 place-items-center rounded-full border transition-transform', on ? 'scale-110 border-2 border-white/90' : 'border-white/20')}
                style={{ background: FAN_COLOURS[key] }}
              >
                {on && <Check aria-hidden className="h-4 w-4" strokeWidth={3} style={{ color: key === 'white' || key === 'yellow' || key === 'gold' || key === 'sky' ? '#111114' : '#fff' }} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[92dvh]" data-fan-badge-sheet>
        <DrawerHeader className="mx-auto w-full max-w-lg px-4 pb-0 text-left">
          <DrawerTitle className="text-white">{t('fanBadge.title', 'Fan badge')}</DrawerTitle>
          <DrawerDescription className="text-xs text-white/60">
            {t('fanBadge.about', 'Your club colours and country, only for token stakers. No club names or crests.')}
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-4">
          <div className="mx-auto w-full max-w-lg">
            <div className="flex justify-center py-4">
              <FanBadgeArt badge={draft} size={112} breathe />
            </div>

            {swatches('primary', t('fanBadge.mainColour', 'Main colour'))}
            {swatches('secondary', t('fanBadge.secondColour', 'Second colour'))}

            <section className="mt-5">
              <h3 className="mb-2 text-[13px] font-semibold text-white">{t('fanBadge.pattern', 'Pattern')}</h3>
              <div role="radiogroup" aria-label={t('fanBadge.pattern', 'Pattern')} className="grid grid-cols-5 gap-2">
                {FAN_PATTERNS.map((pattern) => {
                  const on = draft.pattern === pattern;
                  return (
                    <button
                      key={pattern}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-fan-pattern={pattern}
                      onClick={() => pick({ pattern })}
                      className={cn(
                        'flex flex-col items-center gap-1.5 rounded-[10px] border px-1 py-2 transition-transform active:scale-[0.97]',
                        on ? 'border-white/60 bg-white/[0.12]' : 'border-white/10 bg-white/[0.04]',
                      )}
                    >
                      <FanBadgeArt badge={{ ...draft, pattern }} size={40} />
                      <span className="text-[11px] font-semibold leading-tight text-white">{t(`fanBadge.patterns.${pattern}`, pattern)}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="mt-5">
              <h3 className="mb-2 text-[13px] font-semibold text-white">{t('fanBadge.country', 'Country')}</h3>
              <div role="radiogroup" aria-label={t('fanBadge.country', 'Country')} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {FAN_COUNTRY_KEYS.map((country) => {
                  const on = draft.country === country;
                  return (
                    <button
                      key={country}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-fan-country={country}
                      onClick={() => pick({ country })}
                      className={cn(
                        'flex h-11 items-center gap-2.5 rounded-[10px] border px-3 text-left transition-transform active:scale-[0.97]',
                        on ? 'border-white/60 bg-white/[0.12]' : 'border-white/10 bg-white/[0.04]',
                      )}
                    >
                      <FlagArt country={country} width={24} />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-white">{fanCountryName(country, i18n.language)}</span>
                      {on && <Check aria-hidden className="h-4 w-4 flex-none text-white" strokeWidth={2.5} />}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
        <div data-fan-badge-actions className="border-t border-white/10 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto flex w-full max-w-lg flex-col gap-2">
            {error && <p role="alert" className="text-center text-xs text-red-300">{t('fanBadge.error', "Couldn't save. Try again.")}</p>}
            {!state ? (
              <KitButton variant="quiet" disabled className="w-full text-white">{t('fanBadge.checking', 'Checking your stake…')}</KitButton>
            ) : staker ? (
              <div className="flex gap-2">
                {saved && (
                  <KitButton variant="quiet" disabled={!!saving} onClick={() => run('remove')} className="flex-1 text-white">
                    {saving === 'remove' ? t('fanBadge.removing', 'Removing…') : t('fanBadge.remove', 'Remove')}
                  </KitButton>
                )}
                <KitButton disabled={!!saving || unchanged} onClick={() => run('save')} className="flex-[2]">
                  {saving === 'save'
                    ? t('fanBadge.saving', 'Saving…')
                    : done || unchanged
                      ? t('fanBadge.saved', 'Saved')
                      : t('fanBadge.save', 'Save badge')}
                </KitButton>
              </div>
            ) : (
              <>
                <p className="text-center text-xs text-white/60">{t('fanBadge.stakersOnly', 'Only token stakers can pick a fan badge.')}</p>
                <KitButton onClick={() => { onOpenChange(false); navigate('/app/stake'); }} className="w-full">
                  {t('fanBadge.stakeToUnlock', 'Stake tokens to unlock')}
                </KitButton>
              </>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
