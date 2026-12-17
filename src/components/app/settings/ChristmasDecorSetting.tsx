/**
 * Settings → Appearance: Christmas decorations, off by default, gone after
 * 6 January (lib/christmas-decor, components/app/christmas/XmasDecor).
 */

import { useTranslation } from 'react-i18next';
import Gifts from '@/components/ui/cut-icons/gifts';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { Switch } from '@/components/ui/switch';
import { isChristmasDecorSeason, setChristmasDecor, useChristmasDecorSetting } from '@/lib/christmas-decor';

export function ChristmasDecorSetting() {
  const { t } = useTranslation();
  const on = useChristmasDecorSetting();
  if (!isChristmasDecorSeason()) return null;
  return (
    <SettingsRow
      as="label"
      className="cursor-pointer"
      icon={<Gifts />}
      anchor="christmas-decor"
      title={t('settings.christmasDecor', 'Christmas decorations')}
      description={t('settings.christmasDecorDesc', 'Festive icons and lights until 6 January')}
      action={<Switch checked={on} onCheckedChange={setChristmasDecor} />}
    />
  );
}
