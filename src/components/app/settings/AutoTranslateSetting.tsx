import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import Languages from '@/components/ui/cut-icons/language';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { autoTranslateEnabled, setAutoTranslateEnabled, subscribeAutoTranslate } from '@/lib/auto-translate-setting';

/**
 * Auto-translate on or off for this device. On by default. Off leaves posts,
 * comments and chats as written; Translate stays on each one.
 */
export function AutoTranslateSetting() {
  const { t } = useTranslation();
  const on = useSyncExternalStore(subscribeAutoTranslate, autoTranslateEnabled, () => true);

  return (
    <SettingsRow
      icon={<Languages />}
      anchor="auto-translate"
      title={t('autoTranslate.title', 'Auto-translate')}
      description={t('autoTranslate.desc', 'Translate posts, comments and chats into your language by themselves. When off, tap Translate on any one you want.')}
      action={(
        <Switch
          checked={on}
          onCheckedChange={setAutoTranslateEnabled}
          aria-label={t('autoTranslate.title', 'Auto-translate')}
        />
      )}
    />
  );
}
