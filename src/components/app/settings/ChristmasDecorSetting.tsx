/**
 * Settings → Appearance: Christmas decorations, off by default, gone after
 * 6 January (lib/christmas-decor, components/app/christmas/XmasDecor).
 */

import { useTranslation } from 'react-i18next';
import { LazyChristmasControls, LazyXmasPillDecor } from '@/components/app/christmas/xmas-decor-lazy';
import Gifts from '@/components/ui/cut-icons/gifts';

import { SettingsRow } from '@/components/app/settings/SettingsRow';
import { Switch } from '@/components/ui/switch';
import { isChristmasDecorSeason, setChristmasDecor, useChristmasDecorSetting } from '@/lib/christmas-decor';

export function ChristmasDecorSetting() {
  const { t } = useTranslation();
  const on = useChristmasDecorSetting();
  if (!isChristmasDecorSeason()) return null;
  return (
    <>
    <SettingsRow
      as="label"
      className="relative cursor-pointer pt-6"
      icon={<Gifts />}
      anchor="christmas-decor"
      title={
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-4 motion-safe:transition-opacity" style={{ opacity: on ? 1 : 0.4 }}>
            <LazyXmasPillDecor />
          </span>
          {t('settings.christmasDecor', 'Christmas decorations')}
        </>
      }
      description={t('settings.christmasDecorDesc', 'Festive icons and lights until 6 January')}
      action={<Switch checked={on} onCheckedChange={setChristmasDecor} />}
    />
    {on && <LazyChristmasControls />}
    </>
  );
}
