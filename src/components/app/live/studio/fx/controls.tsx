/** The few controls the overlay panels share. */
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FilePick } from '@/components/app/FilePick';
import { Slider } from '@/components/ui/slider';
import { SETTINGS_LABEL_CLASS } from '@/components/app/settings/SettingsRow';
import { RULE_SOUNDS } from '@/lib/live-overlay/rules';
import { isCreatorMedia, isMovingMedia } from '@/lib/live-overlay/fx/config';
import { OverlayUploadError, PICTURE_TYPES, SOUND_TYPES, uploadOverlayMedia } from '@/lib/live-overlay/fx-upload';
import { Field, selectClass } from '../WidgetSettings';

export function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} className={selectClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, name]) => (
            <option key={v} value={v}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** A slider with its value beside its name, so nothing moves as it changes. */
export function Range({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span id={id} className={SETTINGS_LABEL_CLASS}>
          {label}
        </span>
        <span className="text-xs tabular-nums text-zinc-400">{show(value)}</span>
      </div>
      <Slider aria-labelledby={id} aria-valuetext={show(value)} min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} className="min-h-11" />
    </div>
  );
}

export function useOverlayUpload(wallet: string | null | undefined, want: 'picture' | 'sound', onUrl: (url: string) => void) {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (file: File) => uploadOverlayMedia(file, wallet ?? '', want),
    onSuccess: onUrl,
    onError: (err) => toast.error(t(`liveStudio.fx.upload.${err instanceof OverlayUploadError ? err.problem : 'failed'}`)),
  });
}

export function PictureField({ wallet, value, label, onChange }: { wallet?: string | null; value?: string; label: string; onChange: (url: string | undefined) => void }) {
  const { t } = useTranslation();
  const upload = useOverlayUpload(wallet, 'picture', onChange);
  return (
    <div className="space-y-2">
      <span className={SETTINGS_LABEL_CLASS}>{label}</span>
      <FilePick label={upload.isPending ? t('liveStudio.fx.upload.busy') : value ? t('liveStudio.fx.upload.swap') : t('liveStudio.fx.upload.picture')} accept={PICTURE_TYPES} picked={!!value} disabled={!wallet || upload.isPending} onPick={(f) => f && upload.mutate(f)} />
      {value && isMovingMedia(value) && <p className="text-sm text-zinc-300">{t('liveStudio.fx.look.clipNote')}</p>}
      {value && (
        <TextButton onClick={() => onChange(undefined)}>{t('liveStudio.fx.upload.remove')}</TextButton>
      )}
    </div>
  );
}

export function SoundField({ wallet, value, onChange }: { wallet?: string | null; value?: string; onChange: (sound: string | undefined) => void }) {
  const { t } = useTranslation();
  const upload = useOverlayUpload(wallet, 'sound', onChange);
  const own = !!value && isCreatorMedia(value);
  return (
    <div className="space-y-2">
      <Pick
        label={t('liveStudio.rules.sound')}
        value={own ? 'own' : value ?? ''}
        options={[['', t('liveStudio.fx.look.noSound')] as const, ...(own ? [['own', t('liveStudio.fx.upload.ownSound')] as const] : []), ...RULE_SOUNDS.map((s) => [s, t(`liveStudio.rules.sounds.${s}`)] as const)]}
        onChange={(v) => v !== 'own' && onChange(v || undefined)}
      />
      <FilePick label={upload.isPending ? t('liveStudio.fx.upload.busy') : t('liveStudio.fx.upload.sound')} accept={SOUND_TYPES} picked={own} disabled={!wallet || upload.isPending} onPick={(f) => f && upload.mutate(f)} />
    </div>
  );
}

export function TextButton({ children, onClick, disabled, label }: { children: ReactNode; onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="-ms-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-zinc-300 disabled:opacity-45 [@media(hover:hover)]:hover:text-white">
      {children}
    </button>
  );
}

export const newId = () => Math.random().toString(36).slice(2, 10);
export const percent = (v: number) => `${Math.round(v * 100)}%`;
