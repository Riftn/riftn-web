/**
 * Settings → Appearance, December only: the snowy intro on the first load of
 * the day (lib/christmas-intro, components/app/christmas).
 */

import { useTranslation } from 'react-i18next';
import Gifts from '@/components/ui/cut-icons/gifts';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { Switch } from '@/components/ui/switch';
import { isDecember, setChristmasIntro, useChristmasIntro } from '@/lib/christmas-intro';

export function ChristmasIntroSetting() {
  const { t } = useTranslation();
  const on = useChristmasIntro();
  if (!isDecember()) return null;
  return (
    <SettingsRow
      as="label"
      className="cursor-pointer"
      icon={<Gifts />}
      anchor="christmas-intro"
      title={t('settings.christmasIntro', 'Christmas intro')}
      description={t('settings.christmasIntroDesc', 'A short snowy intro when you open Riftn in December')}
      action={<Switch checked={on} onCheckedChange={setChristmasIntro} />}
    />
  );
}
