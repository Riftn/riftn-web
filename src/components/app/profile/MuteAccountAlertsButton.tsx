import { useTranslation } from 'react-i18next';
import { Bell, BellOff } from 'lucide-react';
import { toast } from 'sonner';
import { setPushAccountMuted, useMutedPushAccounts } from '@/lib/push-device-accounts';
import { personName, personHandle } from '@/lib/person-name';

/**
 * Bell beside an account in the switcher: every signed-in account sends its
 * alerts to this browser, and this keeps one of them quiet here.
 */
export function MuteAccountAlertsButton({ profile, disabled }: {
  profile: { address: string; username?: string | null; name?: string | null };
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const muted = useMutedPushAccounts().includes(profile.address.toLowerCase());
  const name = personHandle(profile, personName(profile));
  const label = muted
    ? t('settings.unmuteAccountAlerts', 'Turn on alerts for {{name}}', { name })
    : t('settings.muteAccountAlerts', 'Mute alerts for {{name}}', { name });

  const toggle = () => {
    setPushAccountMuted(profile.address, !muted);
    toast.success(muted
      ? t('settings.accountAlertsOn', 'Alerts for {{name}} are on', { name })
      : t('settings.accountAlertsOff', 'Alerts for {{name}} are off in this browser', { name }));
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={!muted}
      aria-label={label}
      title={label}
      onClick={toggle}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white disabled:opacity-50"
    >
      {muted ? <BellOff className="size-4" /> : <Bell className="size-4" />}
    </button>
  );
}
