import { useState } from 'react';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { TITLE_CLASSES } from '@/components/ui/toast-classes';

const TOAST_ID = 'festive-invite';
const STAY_MS = 15_000;
/** After a flip: long enough to see the new look and flip back. */
const AFTER_FLIP_MS = 10_000;

function FestiveInviteCard({ toastId, onFlip }: { toastId: string | number; onFlip: (on: boolean) => void }) {
  const [on, setOn] = useState(false);
  const { t } = useTranslation();
  const theme = t('settings.winter', { defaultValue: 'Winter Drops' });

  return (
    <div data-festive-invite className="flex w-full flex-col gap-3 p-4 text-start text-white">
      <div className="flex items-start justify-between gap-3">
        <span className={TITLE_CLASSES}>{t('winterDefault.title', { defaultValue: 'Riftn has a new look for Christmas' })}</span>
        <button
          type="button"
          aria-label={t('common.close', { defaultValue: 'Close' })}
          onClick={() => toast.dismiss(toastId)}
          className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-lg text-white/60 before:absolute before:-inset-3 [@media(hover:hover)]:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.06] px-3">
        <span className="text-sm font-semibold">{theme}</span>
        <Switch
          checked={on}
          aria-label={theme}
          onCheckedChange={(next) => {
            setOn(next);
            onFlip(next);
          }}
        />
      </label>
    </div>
  );
}

/** The switch puts Winter Drops on; off again gives back the theme they had. */
export function showFestiveInviteToast(current: string, setTheme: (theme: string) => void) {
  const show = (duration: number) => toast.custom((toastId) => (
    <FestiveInviteCard
      toastId={toastId}
      onFlip={(on) => {
        setTheme(on ? 'winter' : current);
        show(AFTER_FLIP_MS);
      }}
    />
  ), {
    id: TOAST_ID,
    duration,
    unstyled: true,
    classNames: {
      toast: 'w-full rounded-xl border border-white/20 bg-zinc-950/70 text-white shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl',
    },
  });
  return show(STAY_MS);
}
