import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Languages from '@/components/ui/cut-icons/language';
import { Switch } from '@/components/ui/switch';
import { DESCRIPTION_CLASSES, TITLE_CLASSES } from '@/components/ui/toast-classes';
import { autoTranslateEnabled, setAutoTranslateEnabled, subscribeAutoTranslate } from '@/lib/auto-translate-setting';

const TOAST_ID = 'auto-translate-off';

function AutoTranslateOffCard({ toastId }: { toastId: string | number }) {
  const on = useSyncExternalStore(subscribeAutoTranslate, autoTranslateEnabled, () => true);
  const [touched, setTouched] = useState(false);
  const { t } = useTranslation();

  return (
    <div data-auto-translate-toast className="flex w-full flex-col gap-3 p-4 text-start text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Languages className="mt-0.5 size-5 shrink-0" />
          <div className="flex min-w-0 flex-col gap-1">
            <span className={TITLE_CLASSES}>{t('autoTranslate.title', { defaultValue: 'Auto-translate' })}</span>
            <span className={`text-sm ${DESCRIPTION_CLASSES}`}>
              {touched && !on
                ? t('autoTranslate.offNote', { defaultValue: 'Off. Tap Translate on any post when you want one. Turn it back on in Settings > Appearance.' })
                : t('autoTranslate.nudge', { defaultValue: 'You went back to the original twice. Turn auto-translate off?' })}
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label={t('common.close', { defaultValue: 'Close' })}
          onClick={() => toast.dismiss(toastId)}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg text-white/60 [@media(hover:hover)]:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.06] px-3">
        <span className="text-sm font-semibold">
          {on ? t('autoTranslate.on', { defaultValue: 'On' }) : t('autoTranslate.off', { defaultValue: 'Off' })}
        </span>
        <Switch
          checked={on}
          aria-label={t('autoTranslate.title', { defaultValue: 'Auto-translate' })}
          onCheckedChange={(next) => {
            setTouched(true);
            setAutoTranslateEnabled(next);
          }}
        />
      </label>
    </div>
  );
}

/** Offers the auto-translate switch right where the reader keeps undoing it. */
export function showAutoTranslateOffToast() {
  return toast.custom((toastId) => <AutoTranslateOffCard toastId={toastId} />, {
    id: TOAST_ID,
    duration: 10_000,
    unstyled: true,
    classNames: {
      toast: 'w-full rounded-xl border border-white/20 bg-zinc-950/70 text-white shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl',
    },
  });
}
