import { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { getAccountInfo, updateProfile } from '@/lib/api/dehub';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from './SettingsRow';

/**
 * Settings > Notifications: reminders an event's host sends. Kept with the
 * account (`customs.eventReminders`), because the server is what sends them.
 */
export function EventRemindersSetting() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const address = auth?.user?.address;
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!address) return;
    let gone = false;
    getAccountInfo(address)
      .then((info) => { if (!gone) setOn((info?.customs as Record<string, unknown> | undefined)?.eventReminders !== 'off'); })
      .catch(() => {});
    return () => { gone = true; };
  }, [address]);

  if (!address) return null;
  const save = async (next: boolean) => {
    setOn(next);
    setSaving(true);
    try {
      const info = await getAccountInfo(address);
      const customs = { ...(info?.customs as Record<string, string> | undefined), eventReminders: next ? 'on' : 'off' };
      await updateProfile({ customs });
      auth?.patchUser?.({ customs } as never);
    } catch {
      setOn(!next);
      toast.error(t('settings.failedUpdateProfile'));
    } finally {
      setSaving(false);
    }
  };
  const title = t('settings.eventReminders', 'Event reminders');
  return (
    <div data-setting-anchor="notify-event-reminders">
      <SettingsRow as="label" className="cursor-pointer" icon={<CalendarDays />} title={title}
        action={<Switch checked={on !== false} disabled={on === null || saving} onCheckedChange={save} aria-label={title} />} />
    </div>
  );
}
