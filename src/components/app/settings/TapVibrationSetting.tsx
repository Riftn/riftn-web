import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Smartphone } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { setTapVibrationEnabled, subscribeTapVibration, tapVibrationEnabled } from '@/lib/tap-vibration';

/**
 * The short buzz phone browsers give on taps, long presses and drags, on or
 * off for this device. On by default.
 */
export function TapVibrationSetting() {
  const { t } = useTranslation();
  const on = useSyncExternalStore(subscribeTapVibration, tapVibrationEnabled, () => true);

  return (
    <SettingsRow
      icon={<Smartphone />}
      anchor="tap-vibration"
      title={t('settings.tapVibration')}
      description={t('settings.tapVibrationDesc')}
      action={(
        <Switch
          checked={on}
          onCheckedChange={setTapVibrationEnabled}
          aria-label={t('settings.tapVibration')}
        />
      )}
    />
  );
}
